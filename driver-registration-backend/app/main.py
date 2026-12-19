"""FastAPI application entrypoint, lifespan management, CORS, and router registration."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config.settings import get_settings
from app.database.mongodb import close_mongo_connection, connect_to_mongo, get_database
from app.middleware.error_handler import register_middleware_and_handlers
from app.routes import admin, auth, bank, documents, driver, kyc, license, preferences, vehicle
from app.utils.response import success_response

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize MongoDB connection and upload directory on startup; close cleanly on shutdown."""
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    connect_to_mongo()
    yield
    close_mongo_connection()


def create_app() -> FastAPI:
    """Application factory creating configured FastAPI instance."""
    application = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "Production-oriented REST API backend for Driver Registration, OTP Authentication, "
            "KYC & Licence Verification, Vehicle & Bank Onboarding, Work Preferences, and Admin Approval."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_middleware_and_handlers(application)

    # Register domain routers
    application.include_router(auth.router)
    application.include_router(driver.router)
    application.include_router(kyc.router)
    application.include_router(license.router)
    application.include_router(vehicle.router)
    application.include_router(bank.router)
    application.include_router(preferences.router)
    application.include_router(admin.router)
    application.include_router(documents.router)

    @application.get("/health", tags=["Health"], summary="Health & MongoDB connectivity check")
    def health_check():
        db = get_database()
        db.command("ping")
        return success_response(
            "Service is healthy.",
            data={
                "status": "ok",
                "environment": settings.ENVIRONMENT,
                "database": db.name,
            },
        )

    return application


app = create_app()
