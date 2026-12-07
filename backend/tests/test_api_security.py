from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock
import uuid

import httpx
import pytest
from fastapi import HTTPException
from gotrue.errors import AuthApiError, AuthRetryableError
from jose import jwt
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session

from app import api_security
from app.database import get_db
from app.main import app
from app.models import Profile, ReportStatus, SharedMaterial, TrackingRateLimit, UserRole
from app.routes.share import material_response
from app.services import accounts, auth_service, profile_service, report_service
from app.services.share_search import query_materials
from app.services import report_submission


def test_report_identity_requires_only_name_and_contact():
    assert report_submission.parse_reporter(
        {"full_name": "Student", "other_contact": "Campus extension 123"}
    ) == {"full_name": "Student", "other_contact": "Campus extension 123"}

    with pytest.raises(HTTPException) as error:
        report_submission.parse_reporter({"full_name": "Student"})
    assert error.value.status_code == 422

    old_request = {
        "full_name": "Student",
        "display_name": "Student",
        "birthday": "2002-01-01",
        "school_id": "A-123",
        "email": "student@example.com",
    }
    assert report_submission.parse_reporter(old_request) == old_request


def test_report_referral_requires_ordered_updates():
    status = ReportStatus
    report_service.validate_transition(status.SUBMITTED, status.UNDER_REVIEW, True)
    report_service.validate_transition(status.UNDER_REVIEW, status.REFERRED, True)
    report_service.validate_transition(status.REFERRED, status.REFERRAL_ACKNOWLEDGED, True)
    report_service.validate_transition(
        status.REFERRAL_ACKNOWLEDGED, status.REFERRAL_COMPLETED, True
    )
    for initial, target in (
        (status.SUBMITTED, status.REFERRED),
        (status.REFERRED, status.REFERRAL_COMPLETED),
        (status.RESOLVED, status.REFERRAL_COMPLETED),
    ):
        with pytest.raises(HTTPException) as error:
            report_service.validate_transition(initial, target, True)
        assert error.value.status_code == 409


@pytest.mark.asyncio
async def test_bare_tracking_code_never_exposes_referral_notes(monkeypatch):
    monkeypatch.setattr(report_submission, "throttle_tracking", AsyncMock())
    report = SimpleNamespace(
        status=ReportStatus.REFERRAL_ACKNOWLEDGED,
        created_at=datetime.now(timezone.utc),
        updated_at=None,
        description="private description",
        timeline=[{"remarks": "private referral note"}],
        reporter_details={"other_contact": "private contact"},
    )
    monkeypatch.setattr(
        report_service, "get_by_tracking_code", AsyncMock(return_value=report)
    )
    tracking = await report_submission.public_tracking(None, "VED-TEST-CODE", None, None, None)
    assert tracking.access_required
    assert tracking.status == "referral_acknowledged"
    assert tracking.timeline == []
    assert "private" not in tracking.model_dump_json()


@pytest.fixture
def rate_store(monkeypatch):
    engine = create_engine("sqlite://")
    TrackingRateLimit.__table__.create(engine)

    class RateSession:
        def get_bind(self):
            return engine

        async def execute(self, statement):
            return self.session.execute(statement)

        async def commit(self):
            self.session.commit()

        @asynccontextmanager
        async def connect(self):
            with Session(engine) as session:
                self.session = session
                yield self

    class RateStore:
        def __call__(self):
            return RateSession().connect()

        @asynccontextmanager
        async def begin(self):
            async with self() as session:
                yield session
                await session.commit()

    monkeypatch.setattr(api_security, "async_session_maker", RateStore())
    monkeypatch.setattr(app, "middleware_stack", None)
    yield
    engine.dispose()


@pytest.fixture
def identities(monkeypatch):
    users = {
        role: Profile(id=uuid.uuid4(), role=role, is_active=True)
        for role in UserRole
    }
    users_by_id = {user.id: user for user in users.values()}
    monkeypatch.setattr(
        profile_service, "get_by_id", AsyncMock(side_effect=lambda db, identity: users_by_id.get(identity))
    )

    async def validate_session(db, claims):
        if claims.get("sid") != "test-session":
            raise HTTPException(401, "Invalid session")

    monkeypatch.setattr(auth_service, "active_api_session", validate_session)
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: None)

    def headers(role, expires=None, session="test-session"):
        token = auth_service.create_access_token(
            {"sub": str(users[role].id), "sid": session}, expires
        )
        return {"Authorization": f"Bearer {token}"}

    return users, headers


@pytest.mark.asyncio
async def test_access_policy(rate_store, identities, monkeypatch):
    users, headers = identities
    report = SimpleNamespace(user_id=uuid.uuid4())
    monkeypatch.setattr(report_service, "get_by_id", AsyncMock(return_value=report))
    monkeypatch.setattr(accounts, "update_account", AsyncMock(return_value={"ok": True}))
    url = "/api/v1"
    report_id = f"{url}/reports/1"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.get(report_id)).status_code == 401
        assert (await client.get(report_id, headers={"Authorization": "Bearer invalid"})).status_code == 401
        assert (await client.get(report_id, headers=headers(UserRole.STUDENT, timedelta(seconds=-10)))).status_code == 401
        assert (await client.get(report_id, headers=headers(UserRole.STUDENT, session="revoked"))).status_code == 401
        assert (await client.get(report_id, headers=headers(UserRole.STUDENT))).status_code == 403

        # Reading an admin route with a student session must fail before any data access.
        assert (await client.get(f"{url}/admin/workload", headers=headers(UserRole.STUDENT))).status_code == 403
        account_path = f"{url}/tracking/admin/users/{users[UserRole.STUDENT].id}"
        for role, code in [(UserRole.STUDENT, 403), (UserRole.ADMIN, 403), (UserRole.SUPER_ADMIN, 409)]:
            assert (await client.delete(account_path, headers=headers(role))).status_code == code
        assert (await client.patch(account_path, headers=headers(UserRole.SUPER_ADMIN), json={"role": "admin"})).status_code == 422
        accounts.update_account.assert_not_called()
        assert (await client.get(f"{url}/tracking/admin/reports?status=invalid", headers=headers(UserRole.ADMIN))).status_code == 422


@pytest.mark.asyncio
async def test_body_validation_and_rate_recovery(rate_store, monkeypatch):
    monkeypatch.setattr(api_security.settings, "API_RATE_AUTH_PER_MINUTE", 2)
    monkeypatch.setattr(api_security.settings, "API_MAX_BODY_BYTES", 128)
    clock = SimpleNamespace(now=600)
    monkeypatch.setattr(api_security, "time", SimpleNamespace(time=lambda: clock.now))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        auth = "/api/v1/auth"
        assert (await client.post(f"{auth}/login", content=b"x" * 129)).status_code == 413
        assert (await client.post(f"{auth}/refresh", headers={"Origin": "https://other.invalid"})).status_code == 403

        async def oversized_stream():
            yield b"x" * 80
            yield b"x" * 80

        assert (await client.post(f"{auth}/login", content=oversized_stream())).status_code == 413
        bad = await client.post(f"{auth}/login", json={"email": "test-sensitive-fixture", "password": "fixture"})
        assert bad.status_code == 422 and "test-sensitive-fixture" not in bad.text
        assert (await client.post(f"{auth}/login", json={}, headers={"X-Forwarded-For": "192.0.2.1"})).status_code == 429
        limited = await client.post(f"{auth}/refresh")
        assert limited.status_code == 429 and limited.headers["retry-after"] == "60"
        clock.now = 660
        assert (await client.post(f"{auth}/refresh")).status_code == 401


def test_report_evidence_requires_file_signature():
    storage = report_service.file_storage
    storage.validate_evidence("example.png", "image/png", b"\x89PNG\r\n\x1a\n")
    with pytest.raises(ValueError, match="Evidence content"):
        storage.validate_evidence("example.png", "image/png", b"invalid fixture")


def test_share_list_eagerly_loads_filenames_for_serialization(monkeypatch):
    engine = create_engine("sqlite://")
    monkeypatch.setattr(
        engine.dialect.type_compiler_instance,
        "visit_UUID",
        lambda *_args, **_kwargs: "CHAR(32)",
        raising=False,
    )
    try:
        Profile.__table__.create(engine)
        SharedMaterial.__table__.create(engine)
        with Session(engine) as db:
            owner = Profile(id=uuid.uuid4(), username="fixture", email="fixture@example.com")
            db.add(owner)
            for title, filename, anonymous in [
                ("Named material", "notes.pdf", False),
                ("Legacy anonymous material", None, True),
            ]:
                db.add(SharedMaterial(
                    title=title,
                    subject="History",
                    file_url="https://example.com/materials/notes.pdf",
                    file_type="application/pdf",
                    filename=filename,
                    user=owner,
                    is_anonymous=anonymous,
                ))
            db.commit()
            db.expunge_all()

            materials = db.scalars(query_materials()).all()
            assert all("filename" not in inspect(material).unloaded for material in materials)
            db.expunge_all()
            responses = {material.title: material_response(material) for material in materials}
            assert responses["Named material"].filename == "notes.pdf"
            assert responses["Named material"].uploader_name == "fixture"
            assert responses["Legacy anonymous material"].filename is None
            assert responses["Legacy anonymous material"].uploader_name is None
    finally:
        engine.dispose()


@pytest.mark.asyncio
async def test_supabase_claims_and_provider_confirmation(monkeypatch):
    issuer = "https://test-project.invalid/auth/v1"
    monkeypatch.setattr(api_security.settings, "SUPABASE_URL", "https://test-project.invalid")
    identity = uuid.uuid4()
    provider = AsyncMock(return_value=SimpleNamespace(user=SimpleNamespace(id=identity)))
    monkeypatch.setattr(auth_service.supabase, "_auth_client", SimpleNamespace(get_user=provider))
    claims = {
        "iss": issuer,
        "aud": "authenticated",
        "sub": str(identity),
        "exp": int((datetime.now(timezone.utc) + timedelta(minutes=1)).timestamp()),
    }

    def token(**updates):
        return jwt.encode({**claims, **updates}, "fixture-key", algorithm="HS256")

    assert (await auth_service.get_user(token())).id == identity
    assert await auth_service.get_user(token(iss="https://other.invalid/auth/v1")) is None
    assert await auth_service.get_user(token(aud="anon")) is None
    assert await auth_service.get_user(token(exp=0)) is None
    provider.assert_awaited_once()
    provider.side_effect = ValueError("Provider rejected signature")
    assert await auth_service.get_user(token()) is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("operation", "provider_error", "expected"),
    [
        ("register", AuthApiError("fixture provider detail", 500, "unexpected_failure"), 503),
        ("login", AuthRetryableError("fixture provider detail", 503), 503),
        ("login", AuthApiError("fixture provider detail", 400, "email_not_confirmed"), 401),
        ("register", AuthApiError("fixture provider detail", 429, "over_email_send_rate_limit"), 429),
    ],
)
async def test_password_provider_failures(rate_store, monkeypatch, operation, provider_error, expected):
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: None)
    monkeypatch.setattr(profile_service, "get_by_email", AsyncMock(return_value=None))
    auth_method = "sign_up" if operation == "register" else "sign_in"
    monkeypatch.setattr(auth_service, auth_method, AsyncMock(side_effect=provider_error))

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.post(
            f"/api/v1/auth/{operation}",
            json={"email": "fixture@example.com", "password": "FixturePass1!"},
        )

    assert response.status_code == expected
    assert "fixture provider detail" not in response.text
    if expected == 429:
        assert response.headers["Retry-After"] == "60"


@pytest.mark.asyncio
async def test_password_auth_uses_a_public_key(monkeypatch):
    settings = api_security.settings
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://test-project.invalid")
    monkeypatch.setattr(settings, "SUPABASE_PUBLISHABLE_KEY", None)
    monkeypatch.setattr(settings, "SUPABASE_ANON_KEY", None)

    with pytest.raises(HTTPException) as unavailable:
        auth_service.new_auth_client()
    assert unavailable.value.status_code == 503

    monkeypatch.setattr(settings, "SUPABASE_ANON_KEY", "legacy-fixture-key")
    async with auth_service.new_auth_client() as client:
        assert client._headers["apikey"] == "legacy-fixture-key"

    monkeypatch.setattr(settings, "SUPABASE_PUBLISHABLE_KEY", "sb_publishable_fixture")
    async with auth_service.new_auth_client() as client:
        assert client._headers["apikey"] == "sb_publishable_fixture"
        assert "Authorization" not in client._headers


@pytest.mark.asyncio
async def test_password_registration_and_login(rate_store, monkeypatch):
    now = datetime.now(timezone.utc)
    user = SimpleNamespace(
        id=str(uuid.uuid4()),
        identities=[object()],
        email_confirmed_at=None,
        user_metadata={},
    )
    profile = Profile(
        id=uuid.UUID(user.id),
        email="fixture@example.com",
        username="fixture",
        role=UserRole.STUDENT,
        is_active=True,
        theme="blue",
        created_at=now,
    )
    db = SimpleNamespace(commit=AsyncMock(), refresh=AsyncMock())
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: db)
    monkeypatch.setattr(profile_service, "get_by_email", AsyncMock(return_value=None))
    monkeypatch.setattr(profile_service, "ensure_profile_exists", AsyncMock(return_value=profile))
    monkeypatch.setattr(auth_service, "sign_up", AsyncMock(return_value=user))
    monkeypatch.setattr(auth_service, "sign_in", AsyncMock(return_value=user))
    issue_session = AsyncMock(return_value=("fixture-access", "fixture-refresh"))
    monkeypatch.setattr(auth_service, "issue_api_session", issue_session)

    credentials = {"email": profile.email, "password": "FixturePass1!"}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        registration = await client.post("/api/v1/auth/register", json=credentials)
        assert registration.status_code == 201
        assert not registration.json()["user"]["email_verified"]
        assert "set-cookie" not in registration.headers

        user.email_confirmed_at = now
        login = await client.post("/api/v1/auth/login", json=credentials)
        assert login.status_code == 200
        assert login.json()["user"]["email_verified"]
        assert login.json()["access_token"] == "fixture-access"
        assert "HttpOnly" in login.headers["set-cookie"]

    issue_session.assert_awaited_once_with(db, profile, True)
