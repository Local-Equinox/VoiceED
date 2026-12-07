"""Shared API request budgets and security event logging."""

import hashlib
import hmac
import logging
import time
import uuid
from datetime import datetime, timezone

from anyio import fail_after
from fastapi import Request
from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from starlette.responses import JSONResponse

from app.database import async_session_maker
from app.models import TrackingRateLimit
from app.services import auth_service
from app.settings import settings

logger = logging.getLogger("voiceed.security")


def request_group(path, method):
    if path.startswith("/auth/") and path.rsplit("/", 1)[-1] in {
        "login", "register", "forgot-password", "reset-password", "callback",
        "complete-profile", "refresh",
    }:
        return "auth"
    if path.startswith(("/tracking/track/", "/reports/track/")):
        return "tracking"
    if method == "POST" and (
        path == "/share/materials"
        or path == "/inspire/attachments"
        or (path.startswith("/reports/") and path.endswith("/attachments"))
        or path.startswith("/reports/submit")
    ):
        return "upload"
    if method == "POST" and path in {"/messages/contact", "/super/users/invite"}:
        return "delivery"
    if path.startswith("/share/materials/") and path.endswith(("/file", "/download")):
        return "download"
    return "read" if method in {"HEAD", "GET"} else "write"


def rate_subject(request, group):
    token = request.headers.get("authorization", "").split()
    if group != "auth" and len(token) == 2 and token[0].lower() == "bearer":
        try:
            payload = auth_service.decode_token(token[1])
            if payload.get("type") == "access":
                return f"user:{uuid.UUID(payload['sub'])}"
        except (ValueError, TypeError, AttributeError, KeyError):
            pass
    # The ASGI server must only accept forwarded client addresses from trusted proxies.
    return f"ip:{request.client.host if request.client else 'unknown'}"


async def consume_rate(group, subject):
    limit = getattr(settings, f"API_RATE_{group.upper()}_PER_MINUTE")
    minute = int(time.time()) // 60
    bucket = hmac.new(
        settings.SECRET_KEY.encode(),
        f"api:{minute}:{group}:{subject}".encode(),
        hashlib.sha256,
    ).hexdigest()
    expires = datetime.fromtimestamp((minute + 2) * 60, timezone.utc)
    async with async_session_maker() as db:
        insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
        query = insert(TrackingRateLimit).values(bucket=bucket, hits=1, expires_at=expires)
        query = query.on_conflict_do_update(
            index_elements=["bucket"], set_={"hits": TrackingRateLimit.hits + 1}
        ).returning(TrackingRateLimit.hits)
        # Each process performs periodic cleanup. The shared table enforces the quotas.
        hits = (await db.execute(query)).scalar_one()
        await db.commit()
    return minute, hits > limit


class ApiSecurityMiddleware:
    def __init__(self, app):
        self.app = app
        self.in_flight = 0
        self.last_cleanup = -1
        self.uploads_in_flight = 0

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        prefix = settings.API_V1_PREFIX + "/"
        if (
            scope["type"] != "http"
            or not path.startswith(prefix)
            or scope["method"] == "OPTIONS"
        ):
            await self.app(scope, receive, send)
            return

        path = path[len(settings.API_V1_PREFIX):].rstrip("/")
        method = scope["method"]
        group = request_group(path, method)
        request = Request(scope)
        response_started = False

        async def send_response(message):
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
                code = message["status"]
                route = getattr(scope.get("route"), "path", "unmatched")
                if code in {401, 403, 408, 413, 429} or code >= 500:
                    logger.warning("request_status=%s method=%s route=%s group=%s", code, method, route, group)
                elif code < 400 and method not in {"GET", "HEAD"} and (
                    path.startswith(("/admin/", "/super/", "/tracking/admin/", "/reports/admin/", "/users/admin/"))
                ):
                    logger.info("administrative_action status=%s method=%s route=%s", code, method, route)
                message["headers"].extend([
                    (b"x-content-type-options", b"nosniff"),
                    (b"referrer-policy", b"no-referrer"),
                ])
                if request.headers.get("authorization") or path.startswith("/auth/"):
                    message["headers"] = [
                        (key, value) for key, value in message["headers"] if key.lower() != b"cache-control"
                    ]
                    message["headers"].append((b"cache-control", b"private, no-store"))
            await send(message)

        async def reject(code, detail, headers=None):
            await JSONResponse({"detail": detail}, code, headers)(scope, receive, send_response)

        is_upload = group == "upload"
        if self.in_flight >= settings.API_MAX_CONCURRENT_REQUESTS or (
            is_upload and self.uploads_in_flight >= settings.API_MAX_CONCURRENT_UPLOADS
        ):
            await reject(429, "Server request capacity reached.", {"Retry-After": "1"})
            return

        self.in_flight += 1
        self.uploads_in_flight += is_upload
        try:
            body_limit = settings.API_MAX_UPLOAD_BYTES if group == "upload" else settings.API_MAX_BODY_BYTES
            length = request.headers.get("content-length")
            if length is not None:
                if not length.isascii() or not length.isdecimal() or len(length) > 19:
                    await reject(400, "Invalid Content-Length.")
                    return
                if int(length) > body_limit:
                    await reject(413, "Request body is too large.")
                    return

            if path == "/auth/refresh" and method == "POST":
                origin = request.headers.get("origin")
                if (origin and origin not in settings.BACKEND_CORS_ORIGINS) or (
                    not origin and request.headers.get("sec-fetch-site") == "cross-site"
                ):
                    await reject(403, "Request origin is not permitted.")
                    return

            try:
                with fail_after(settings.API_RATE_DB_TIMEOUT_SECONDS):
                    minute, exceeded = await consume_rate(group, rate_subject(request, group))
                    if self.last_cleanup != minute:
                        self.last_cleanup = minute
                        async with async_session_maker.begin() as db:
                            await db.execute(
                                delete(TrackingRateLimit).where(
                                    TrackingRateLimit.expires_at < datetime.fromtimestamp(minute * 60, timezone.utc)
                                )
                            )
            except Exception as exc:
                logger.error("rate_store_failure type=%s", type(exc).__name__)
                await reject(503, "Request protection is temporarily unavailable.", {"Retry-After": "5"})
                return
            if exceeded:
                retry_after = max(1, (minute + 1) * 60 - int(time.time()))
                await reject(429, "Too many requests. Try again shortly.", {"Retry-After": str(retry_after)})
                return

            chunks = []
            size = 0
            try:
                with fail_after(settings.API_BODY_TIMEOUT_SECONDS):
                    while True:
                        message = await receive()
                        if message["type"] == "http.disconnect":
                            return
                        body = message.get("body", b"")
                        size += len(body)
                        if size > body_limit:
                            await reject(413, "Request body is too large.")
                            return
                        more_body = message.get("more_body", False)
                        if body or not more_body:
                            chunks.append(message)
                        if not more_body:
                            break
            except TimeoutError:
                await reject(408, "Request body took too long to arrive.")
                return

            buffered = iter(chunks)

            async def replay():
                message = next(buffered, None)
                return message if message is not None else await receive()

            await self.app(scope, replay, send_response)
        except Exception as exc:
            route = getattr(scope.get("route"), "path", "unmatched")
            logger.error("unexpected_request_failure method=%s route=%s type=%s", method, route, type(exc).__name__)
            if response_started:
                raise
            await reject(500, "An unexpected error occurred.")
        finally:
            self.in_flight -= 1
            self.uploads_in_flight -= is_upload
