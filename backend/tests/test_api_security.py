from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock
import uuid

import httpx
import pytest
from fastapi import HTTPException
from jose import jwt
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import api_security
from app.database import get_db
from app.main import app
from app.models import Profile, TrackingRateLimit, UserRole
from app.services import accounts, auth_service, profile_service, report_service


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
