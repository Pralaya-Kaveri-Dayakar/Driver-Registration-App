"""Tests for Admin RBAC, document verification, rejection reasons, and final driver approval."""

from tests.conftest import (
    authenticate_admin,
    authenticate_driver,
    make_dummy_jpeg,
    make_dummy_pdf,
    make_dummy_png,
)


def _create_complete_driver(client, mobile="9855555555", email="complete@example.com"):
    auth = authenticate_driver(client, mobile)
    headers = auth["headers"]

    reg = client.post(
        "/api/drivers/register",
        data={
            "full_name": "Arjun Mehta",
            "email": email,
            "date_of_birth": "1991-03-22",
            "residential_address": "99 Residency Road",
            "city": "Bengaluru",
            "state": "Karnataka",
            "pin_code": "560025",
        },
        files={"profile_photo": make_dummy_jpeg()},
        headers=headers,
    )
    assert reg.status_code == 201
    driver_id = reg.json()["data"]["driver_id"]

    assert (
        client.post(
            "/api/kyc/upload",
            data={
                "id_proof_type": "aadhaar",
                "aadhaar_number": "999988887777",
                "emergency_contact_name": "Meera Mehta",
                "emergency_contact_number": "9866666666",
            },
            files={
                "aadhaar_document": make_dummy_pdf(),
                "address_proof": make_dummy_pdf(),
                "selfie_verification": make_dummy_jpeg(),
            },
            headers=headers,
        ).status_code
        == 201
    )

    assert (
        client.post(
            "/api/license/add",
            data={
                "licence_number": "KA0320210099999",
                "issuing_state": "Karnataka",
                "issue_date": "2021-04-01",
                "expiry_date": "2036-04-01",
                "licence_category": "LMV",
            },
            files={"front_image": make_dummy_jpeg(), "back_image": make_dummy_png()},
            headers=headers,
        ).status_code
        == 201
    )

    assert (
        client.post(
            "/api/vehicles/add",
            data={
                "vehicle_ownership": "own",
                "vehicle_type": "car",
                "registration_number": "KA03XY9876",
                "vehicle_brand": "Hyundai",
                "vehicle_model": "Aura",
                "manufacturing_year": "2024",
                "vehicle_colour": "Silver",
                "fuel_type": "petrol",
            },
            files=[
                ("rc_document", make_dummy_pdf()),
                ("insurance_document", make_dummy_pdf()),
                ("vehicle_photos", make_dummy_jpeg()),
            ],
            headers=headers,
        ).status_code
        == 201
    )

    assert (
        client.post(
            "/api/bank/add",
            data={
                "account_holder_name": "Arjun Mehta",
                "bank_name": "ICICI Bank",
                "account_number": "555566667777",
                "confirm_account_number": "555566667777",
                "ifsc_code": "ICIC0000456",
            },
            files={"cancelled_cheque": make_dummy_pdf()},
            headers=headers,
        ).status_code
        == 201
    )

    return driver_id, headers


def test_unauthorized_admin_access_blocked(client):
    # Unauthenticated request -> 401
    assert client.get("/api/admin/dashboard").status_code == 401

    # Driver token cannot access admin endpoints -> 403
    driver_auth = authenticate_driver(client, "9877777777")
    assert client.get("/api/admin/dashboard", headers=driver_auth["headers"]).status_code == 403
    assert client.get("/api/admin/drivers", headers=driver_auth["headers"]).status_code == 403


def test_admin_verification_rejection_and_approval_flow(client):
    driver_id, driver_headers = _create_complete_driver(client)
    admin_auth = authenticate_admin(client)
    admin_headers = admin_auth["headers"]

    # Dashboard & driver search
    dash = client.get("/api/admin/dashboard", headers=admin_headers)
    assert dash.status_code == 200
    assert dash.json()["data"]["drivers"]["total"] == 1
    assert dash.json()["data"]["pending_verifications"]["kyc"] == 1

    listing = client.get("/api/admin/drivers?search=Arjun&city=Bengaluru", headers=admin_headers)
    assert listing.status_code == 200
    assert len(listing.json()["data"]["items"]) == 1

    # Cannot approve before all sections are verified
    premature_approve = client.put(f"/api/admin/drivers/{driver_id}/approve", headers=admin_headers)
    assert premature_approve.status_code == 400

    # Rejecting KYC without rejection_reason fails validation (422)
    bad_reject = client.put(
        f"/api/admin/kyc/{driver_id}/verify",
        json={"status": "rejected"},
        headers=admin_headers,
    )
    assert bad_reject.status_code == 422

    # Reject KYC with reason
    kyc_reject = client.put(
        f"/api/admin/kyc/{driver_id}/verify",
        json={"status": "rejected", "rejection_reason": "Selfie is blurry"},
        headers=admin_headers,
    )
    assert kyc_reject.status_code == 200

    # Driver sees rejection reason in registration status
    st_after_reject = client.get("/api/drivers/registration-status", headers=driver_headers).json()["data"]
    assert st_after_reject["kyc_status"] == "rejected"
    assert st_after_reject["rejection_reasons"]["kyc"] == "Selfie is blurry"
    assert st_after_reject["overall_registration_status"] == "rejected"

    # Driver re-uploads selfie -> resets KYC status to pending
    kyc_reupload = client.put(
        "/api/kyc/update",
        files={"selfie_verification": make_dummy_jpeg()},
        headers=driver_headers,
    )
    assert kyc_reupload.status_code == 200
    assert kyc_reupload.json()["data"]["verification_status"] == "pending"

    # Admin verifies all 4 sections
    for section in ("kyc", "license", "vehicle", "bank"):
        r = client.put(
            f"/api/admin/{section}/{driver_id}/verify",
            json={"status": "verified", "notes": f"{section} verified"},
            headers=admin_headers,
        )
        assert r.status_code == 200, r.text

    # Bank verification enables payouts
    bank_after = client.get("/api/bank/details", headers=driver_headers).json()["data"]
    assert bank_after["payout_enabled"] is True

    # Final approval activates account
    approve_resp = client.put(
        f"/api/admin/drivers/{driver_id}/approve",
        json={"notes": "Ready to drive"},
        headers=admin_headers,
    )
    assert approve_resp.status_code == 200, approve_resp.text
    approved_data = approve_resp.json()["data"]
    assert approved_data["driver"]["registration_status"] == "approved"
    assert approved_data["driver"]["account_status"] == "active"

    final_status = client.get("/api/drivers/registration-status", headers=driver_headers).json()["data"]
    assert final_status["overall_registration_status"] == "approved"
    assert final_status["account_activation_status"] == "active"
    assert final_status["payout_enabled"] is True


def test_admin_final_reject_driver(client):
    driver_id, driver_headers = _create_complete_driver(
        client, mobile="9899999999", email="reject@example.com"
    )
    admin_headers = authenticate_admin(client)["headers"]

    rej_resp = client.put(
        f"/api/admin/drivers/{driver_id}/reject",
        json={"rejection_reason": "Background verification failed."},
        headers=admin_headers,
    )
    assert rej_resp.status_code == 200
    assert rej_resp.json()["data"]["driver"]["registration_status"] == "rejected"
    assert rej_resp.json()["data"]["driver"]["account_status"] == "inactive"

    st = client.get("/api/drivers/registration-status", headers=driver_headers).json()["data"]
    assert st["rejection_reasons"]["overall"] == "Background verification failed."
    assert st["account_activation_status"] == "inactive"
