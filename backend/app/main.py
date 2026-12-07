from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.responses import JSONResponse

from app.api_security import ApiSecurityMiddleware
from fastapi.middleware.cors import CORSMiddleware

from app.settings import settings


app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
    docs_url=f"{settings.API_V1_PREFIX}/docs",
    redoc_url=f"{settings.API_V1_PREFIX}/redoc",
)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    errors = [
        {"loc": error["loc"], "msg": "Invalid or missing value", "type": error["type"]}
        for error in exc.errors()
    ]
    return JSONResponse({"detail": errors}, status_code=422)


app.add_middleware(ApiSecurityMiddleware)


# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type", "X-Report-Access", "Idempotency-Key"],
    expose_headers=["Retry-After"],
)


@app.get("/")
async def root():
    return {"message": "VoiceED API", "version": "0.1.0", "status": "running"}


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


# Import and include API routes
from app.routes import api_router

app.include_router(api_router, prefix=settings.API_V1_PREFIX)
