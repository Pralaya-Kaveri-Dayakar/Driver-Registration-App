"""Tests for driver profile, duplicate mobile prevention, KYC, licence, vehicle, bank, preferences, and status."""

from tests.conftest import (
    authenticate_driver,
    make_dummy_jpeg,
    make_dummy_pdf,
    make_dummy_png,
)


def _register_sample_driver(client, headers, email="driver1@example.com"):
    return client.post(
        "/api/drivers/register",
        data={
            "full_name": "Ravi Kumar",
            "email": email,
            "date_of_birth": "1994-05-15",
            "gender": "male",
            "residential_address": "12 MG Road, Indiranagar",
            "city": "Bengaluru",
            "state": "Karnataka",
            "pin_code": "560038",
        },
        files={"profile_photo": make_dummy_jpeg()},
        headers=headers,
    )


def test_driver_registration_validation_and_duplicate_mobile(client):
    auth1 = authenticate_driver(client, "9811111111")
    headers1 = auth1["headers"]

    # Draft registration status before profile creation
    draft = client.get("/api/drivers/registration-status", headers=headers1)
    assert draft.status_code == 200
    assert draft.json()["data"]["personal_info_status"] == "not_started"
    assert draft.json()["data"]["overall_registration_status"] == "draft"

    # Underage validation fails
    underage = client.post(
        "/api/drivers/register",
        data={
            "full_name": "Young Driver",
            "email": "young@example.com",
            "date_of_birth": "2015-01-01",
            "residential_address": "12 MG Road",
            "city": "Bengaluru",
            "state": "Karnataka",
            "pin_code": "560038",
        },
        headers=headers1,
    )
    assert underage.status_code == 422

    # Valid registration succeeds
    reg_resp = _register_sample_driver(client, headers1)
    assert reg_resp.status_code == 201, reg_resp.text
    driver_data = reg_resp.json()["data"]
    driver_id = driver_data["driver_id"]
    assert driver_id.startswith("DRV-")
    assert driver_data["profile_photo_url"].startswith("/api/documents/")

    # Duplicate profile registration for same user fails
    dup_self = _register_sample_driver(client, headers1, email="other@example.com")
    assert dup_self.status_code == 409

    # Another user trying to register with driver1's mobile number fails with 409
    auth2 = authenticate_driver(client, "9822222222")
    dup_mobile = client.post(
        "/api/drivers/register",
        data={
            "full_name": "Another Driver",
            "mobile_number": "9811111111",
            "email": "driver2@example.com",
            "date_of_birth": "1992-08-10",
            "residential_address": "44 Park Street",
            "city": "Bengaluru",
            "state": "Karnataka",
            "pin_code": "560001",
        },
        headers=auth2["headers"],
    )
    assert dup_mobile.status_code == 409

    # Driver2 cannot read Driver1's profile or private photo
    forbidden_profile = client.get(f"/api/drivers/{driver_id}", headers=auth2["headers"])
    assert forbidden_profile.status_code == 403
    forbidden_doc = client.get(driver_data["profile_photo_url"], headers=auth2["headers"])
    assert forbidden_doc.status_code == 403

    # Driver1 can read their own uploaded photo
    own_doc = client.get(driver_data["profile_photo_url"], headers=headers1)
    assert own_doc.status_code == 200


def test_full_onboarding_sections_and_validations(client):
    auth = authenticate_driver(client, "9833333333")
    headers = auth["headers"]
    reg_resp = _register_sample_driver(client, headers, email="fullflow@example.com")
    assert reg_resp.status_code == 201

    # 1. Invalid file magic bytes rejected in KYC
    bad_kyc = client.post(
        "/api/kyc/upload",
        data={
            "id_proof_type": "aadhaar",
            "aadhaar_number": "123456789012",
            "pan_number": "ABCDE1234F",
            "emergency_contact_name": "Suresh Kumar",
            "emergency_contact_number": "9844444444",
        },
        files={
            "aadhaar_document": ("fake.pdf", b"not-a-real-pdf", "application/pdf"),
            "address_proof": make_dummy_pdf(),
            "selfie_verification": make_dummy_jpeg(),
        },
        headers=headers,
    )
    assert bad_kyc.status_code == 400

    # Valid KYC upload
    kyc_resp = client.post(
        "/api/kyc/upload",
        data={
            "id_proof_type": "aadhaar",
            "aadhaar_number": "123456789012",
            "pan_number": "ABCDE1234F",
            "emergency_contact_name": "Suresh Kumar",
            "emergency_contact_number": "9844444444",
        },
        files={
            "aadhaar_document": make_dummy_pdf(),
            "pan_document": make_dummy_pdf(),
            "address_proof": make_dummy_pdf(),
            "selfie_verification": make_dummy_jpeg(),
        },
        headers=headers,
    )
    assert kyc_resp.status_code == 201, kyc_resp.text
    kyc_data = kyc_resp.json()["data"]
    assert kyc_data["aadhaar_masked"] == "XXXX-XXXX-9012"
    assert kyc_data["pan_masked"] == "XXXXX1234F"
    assert "123456789012" not in str(kyc_data)
    assert kyc_data["verification_status"] == "pending"

    # 2. Expired driving licence rejected
    expired_lic = client.post(
        "/api/license/add",
        data={
            "licence_number": "KA0120180012345",
            "issuing_state": "Karnataka",
            "issue_date": "2018-01-10",
            "expiry_date": "2022-01-10",
            "licence_category": "LMV",
        },
        files={"front_image": make_dummy_jpeg(), "back_image": make_dummy_png()},
        headers=headers,
    )
    assert expired_lic.status_code == 400

    # Valid licence
    lic_resp = client.post(
        "/api/license/add",
        data={
            "licence_number": "KA0120200012345",
            "issuing_state": "Karnataka",
            "issue_date": "2020-01-10",
            "expiry_date": "2035-01-10",
            "licence_category": "LMV",
        },
        files={"front_image": make_dummy_jpeg(), "back_image": make_dummy_png()},
        headers=headers,
    )
    assert lic_resp.status_code == 201, lic_resp.text
    assert lic_resp.json()["data"]["verification_status"] == "pending"

    # 3. Vehicle registration
    veh_resp = client.post(
        "/api/vehicles/add",
        data={
            "vehicle_ownership": "own",
            "vehicle_type": "car",
            "registration_number": "KA01AB1234",
            "vehicle_brand": "Maruti Suzuki",
            "vehicle_model": "Dzire",
            "manufacturing_year": "2023",
            "vehicle_colour": "White",
            "fuel_type": "cng",
            "permit_details": "All India Tourist Permit",
        },
        files=[
            ("rc_document", make_dummy_pdf()),
            ("insurance_document", make_dummy_pdf()),
            ("vehicle_photos", make_dummy_jpeg()),
            ("vehicle_photos", make_dummy_png()),
        ],
        headers=headers,
    )
    assert veh_resp.status_code == 201, veh_resp.text
    assert len(veh_resp.json()["data"]["vehicle_photo_urls"]) == 2

    # 4. Bank details validation (mismatch & IFSC)
    bad_bank = client.post(
        "/api/bank/add",
        data={
            "account_holder_name": "Ravi Kumar",
            "bank_name": "HDFC Bank",
            "account_number": "123456789012",
            "confirm_account_number": "999999999999",
            "ifsc_code": "HDFC0001234",
        },
        files={"cancelled_cheque": make_dummy_pdf()},
        headers=headers,
    )
    assert bad_bank.status_code == 400

    bank_resp = client.post(
        "/api/bank/add",
        data={
            "account_holder_name": "Ravi Kumar",
            "bank_name": "HDFC Bank",
            "account_number": "123456789012",
            "confirm_account_number": "123456789012",
            "ifsc_code": "HDFC0001234",
            "upi_id": "ravi@okhdfcbank",
        },
        files={"cancelled_cheque": make_dummy_pdf()},
        headers=headers,
    )
    assert bank_resp.status_code == 201, bank_resp.text
    bank_data = bank_resp.json()["data"]
    assert bank_data["masked_account_number"] == "XXXXXXXX9012"
    assert "123456789012" not in str(bank_data)
    assert bank_data["payout_enabled"] is False

    # 5. Work preferences
    prefs_resp = client.post(
        "/api/preferences/add",
        json={
            "preferred_city": "Bengaluru",
            "preferred_working_areas": ["Indiranagar", "Koramangala"],
            "working_type": "full_time",
            "preferred_shift": "flexible",
            "available_days": ["monday", "tuesday", "wednesday", "thursday", "friday"],
            "preferred_service": "passenger",
            "maximum_working_hours": 10,
            "languages_known": ["English", "Kannada", "Hindi"],
        },
        headers=headers,
    )
    assert prefs_resp.status_code == 201, prefs_resp.text

    # 6. Overall registration status check
    status_resp = client.get("/api/drivers/registration-status", headers=headers)
    assert status_resp.status_code == 200
    st = status_resp.json()["data"]
    assert st["personal_info_status"] == "completed"
    assert st["kyc_status"] == "pending"
    assert st["license_status"] == "pending"
    assert st["vehicle_status"] == "pending"
    assert st["bank_status"] == "pending"
    assert st["preferences_status"] == "completed"
    assert st["overall_registration_status"] == "pending_verification"
    assert st["completion_percentage"] == 100
    assert st["account_activation_status"] == "not_activated"
    assert st["payout_enabled"] is False
