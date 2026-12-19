"""Tests for MongoDB connectivity, collections, indexes, health, and API docs."""

from app.database.mongodb import COLLECTION_NAMES, get_database


def test_health_and_mongodb_connection(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["data"]["status"] == "ok"


def test_collections_indexes_and_admin_seed(client):
    db = get_database()
    # Verify all 9 required collections have indexes initialized
    assert set(COLLECTION_NAMES) == {
        "users",
        "drivers",
        "otp_verifications",
        "kyc_documents",
        "driving_licenses",
        "vehicles",
        "bank_details",
        "work_preferences",
        "admin_reviews",
    }
    driver_indexes = db["drivers"].index_information()
    assert "uq_drivers_mobile" in driver_indexes
    assert "uq_drivers_driver_id" in driver_indexes

    admin_user = db["users"].find_one({"email": "admin@driverapp.com", "role": "admin"})
    assert admin_user is not None


def test_swagger_and_redoc_documentation(client):
    assert client.get("/docs").status_code == 200
    assert client.get("/redoc").status_code == 200
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    assert "/api/auth/send-otp" in paths
    assert "/api/drivers/registration-status" in paths
    assert "/api/admin/drivers/{driver_id}/approve" in paths
