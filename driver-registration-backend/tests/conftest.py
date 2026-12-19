"""Pytest fixtures: real MongoDB setup (with ephemeral mongod fallback) and FastAPI TestClient."""

import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Generator, Optional

import pymongo
import pytest
from fastapi.testclient import TestClient

from app.config.settings import get_settings


def _find_mongod_executable() -> Optional[str]:
    which_path = shutil.which("mongod")
    if which_path:
        return which_path
    candidates = sorted(Path(r"C:\Program Files\MongoDB\Server").glob("*/bin/mongod.exe"), reverse=True)
    if candidates:
        return str(candidates[0])
    return None


@pytest.fixture(scope="session")
def test_environment() -> Generator[dict, None, None]:
    """Provide a running MongoDB URI and isolated temporary upload directory for the test session."""
    tmp_root = tempfile.mkdtemp(prefix="drv_reg_test_")
    upload_dir = os.path.join(tmp_root, "uploads")
    os.makedirs(upload_dir, exist_ok=True)

    mongod_proc = None
    mongo_uri = os.environ.get("TEST_MONGODB_URI", "mongodb://127.0.0.1:27017")
    db_name = "driver_registration_pytest_db"

    # Try existing MongoDB first; otherwise start ephemeral mongod on port 27018
    reachable = False
    try:
        probe = pymongo.MongoClient(mongo_uri, serverSelectionTimeoutMS=1000)
        probe.admin.command("ping")
        probe.close()
        reachable = True
    except Exception:
        reachable = False

    if not reachable:
        mongod_bin = _find_mongod_executable()
        if not mongod_bin:
            pytest.fail("MongoDB server is not running and mongod executable was not found.")
        db_path = os.path.join(tmp_root, "mongodata")
        os.makedirs(db_path, exist_ok=True)
        mongod_proc = subprocess.Popen(
            [mongod_bin, "--dbpath", db_path, "--port", "27018", "--bind_ip", "127.0.0.1"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        mongo_uri = "mongodb://127.0.0.1:27018"
        for _ in range(30):
            try:
                probe = pymongo.MongoClient(mongo_uri, serverSelectionTimeoutMS=500)
                probe.admin.command("ping")
                probe.close()
                reachable = True
                break
            except Exception:
                time.sleep(0.25)
        if not reachable:
            mongod_proc.terminate()
            pytest.fail("Failed to start ephemeral mongod for tests.")

    os.environ["ENVIRONMENT"] = "test"
    os.environ["MONGODB_URI"] = mongo_uri
    os.environ["MONGODB_DB_NAME"] = db_name
    os.environ["UPLOAD_DIR"] = upload_dir
    os.environ["OTP_DEV_MODE"] = "true"
    os.environ["OTP_DEV_TEST_CODE"] = ""
    os.environ["SMS_PROVIDER"] = "console"
    os.environ["FIREBASE_ENABLED"] = "false"
    os.environ["OTP_RESEND_COOLDOWN_SECONDS"] = "2"
    os.environ["OTP_RATE_LIMIT_MAX_REQUESTS"] = "5"
    os.environ["OTP_MAX_ATTEMPTS"] = "3"
    os.environ["DEFAULT_ADMIN_EMAIL"] = "admin@driverapp.com"
    os.environ["DEFAULT_ADMIN_PASSWORD"] = "TestAdmin@123"
    get_settings.cache_clear()

    yield {"mongo_uri": mongo_uri, "db_name": db_name, "upload_dir": upload_dir}

    # Cleanup test database and ephemeral mongod
    try:
        cleanup_client = pymongo.MongoClient(mongo_uri, serverSelectionTimeoutMS=2000)
        cleanup_client.drop_database(db_name)
        cleanup_client.close()
    except Exception:
        pass

    if mongod_proc is not None:
        mongod_proc.terminate()
        try:
            mongod_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            mongod_proc.kill()

    shutil.rmtree(tmp_root, ignore_errors=True)


@pytest.fixture(scope="session")
def client(test_environment) -> Generator[TestClient, None, None]:
    """FastAPI TestClient initialized with application lifespan."""
    from app.main import create_app

    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def clean_collections_between_tests(client, request):
    """Keep tests independent by clearing non-admin data before each test unless marked stateful."""
    if "no_db_reset" in request.keywords:
        return
    from app.database.mongodb import get_database

    db = get_database()
    for name in (
        "drivers",
        "otp_verifications",
        "kyc_documents",
        "driving_licenses",
        "vehicles",
        "bank_details",
        "work_preferences",
        "admin_reviews",
    ):
        db[name].delete_many({})
    db["users"].delete_many({"role": {"$ne": "admin"}})


def make_dummy_jpeg() -> tuple[str, bytes, str]:
    """Create minimal valid JPEG header bytes for upload tests."""
    return ("photo.jpg", b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9", "image/jpeg")


def make_dummy_png() -> tuple[str, bytes, str]:
    """Create minimal valid PNG header bytes for upload tests."""
    return ("image.png", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01", "image/png")


def make_dummy_pdf() -> tuple[str, bytes, str]:
    """Create minimal valid PDF header bytes for document upload tests."""
    return ("doc.pdf", b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n", "application/pdf")


def authenticate_driver(client: TestClient, mobile: str) -> dict:
    """Helper to send OTP, verify OTP, and return auth payload + headers."""
    send_resp = client.post("/api/auth/send-otp", json={"mobile_number": mobile})
    assert send_resp.status_code == 200, send_resp.text
    otp = send_resp.json()["data"]["dev_otp"]

    verify_resp = client.post("/api/auth/verify-otp", json={"mobile_number": mobile, "otp": otp})
    assert verify_resp.status_code == 200, verify_resp.text
    data = verify_resp.json()["data"]
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    return {"tokens": data, "headers": headers}


def authenticate_admin(client: TestClient) -> dict:
    """Helper to login as seeded admin and return headers."""
    resp = client.post(
        "/api/admin/login",
        json={"email": "admin@driverapp.com", "password": "TestAdmin@123"},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()["data"]
    return {"admin": data["admin"], "headers": {"Authorization": f"Bearer {data['access_token']}"}}
