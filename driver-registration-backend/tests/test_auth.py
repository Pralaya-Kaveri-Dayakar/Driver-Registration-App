"""Tests for OTP generation, cooldown, rate limiting, max attempts, JWT refresh, and logout."""

import time


def test_otp_flow_and_jwt_lifecycle(client):
    # 1. Send OTP
    resp = client.post("/api/auth/send-otp", json={"mobile_number": "9876543210"})
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["mobile_number"] == "+919876543210"
    otp = data["dev_otp"]
    assert len(otp) == 6

    # 2. Immediate resend hits cooldown (429)
    cooldown_resp = client.post("/api/auth/send-otp", json={"mobile_number": "9876543210"})
    assert cooldown_resp.status_code == 429

    # 3. Wrong OTP fails and decrements attempts
    wrong_resp = client.post("/api/auth/verify-otp", json={"mobile_number": "9876543210", "otp": "000000"})
    assert wrong_resp.status_code == 400

    # 4. Correct OTP succeeds and issues JWT tokens
    verify_resp = client.post("/api/auth/verify-otp", json={"mobile_number": "9876543210", "otp": otp})
    assert verify_resp.status_code == 200
    tokens = verify_resp.json()["data"]
    access_token = tokens["access_token"]
    refresh_token = tokens["refresh_token"]
    assert tokens["user"]["mobile_number"] == "+919876543210"
    assert tokens["user"]["role"] == "driver"

    # 5. Refresh token rotates token pair
    refresh_resp = client.post("/api/auth/refresh-token", json={"refresh_token": refresh_token})
    assert refresh_resp.status_code == 200
    new_tokens = refresh_resp.json()["data"]
    assert new_tokens["access_token"] != access_token

    # Old refresh token can no longer be reused
    reused_resp = client.post("/api/auth/refresh-token", json={"refresh_token": refresh_token})
    assert reused_resp.status_code == 401

    # 6. Logout revokes active access token
    logout_resp = client.post(
        "/api/auth/logout",
        json={"refresh_token": new_tokens["refresh_token"]},
        headers={"Authorization": f"Bearer {new_tokens['access_token']}"},
    )
    assert logout_resp.status_code == 200

    # Revoked access token is rejected
    status_resp = client.get(
        "/api/drivers/registration-status",
        headers={"Authorization": f"Bearer {new_tokens['access_token']}"},
    )
    assert status_resp.status_code == 401


def test_otp_max_attempts_lockout(client):
    resp = client.post("/api/auth/send-otp", json={"mobile_number": "9876500001"})
    assert resp.status_code == 200
    otp = resp.json()["data"]["dev_otp"]
    wrong_otp = "111111" if otp != "111111" else "222222"

    # Max attempts configured to 3 in conftest
    for _ in range(3):
        r = client.post("/api/auth/verify-otp", json={"mobile_number": "9876500001", "otp": wrong_otp})
        assert r.status_code == 400

    # 4th attempt should fail with 429 or 400 (OTP invalidated)
    r4 = client.post("/api/auth/verify-otp", json={"mobile_number": "9876500001", "otp": otp})
    assert r4.status_code in (400, 429)


def test_otp_rate_limiting(client):
    # OTP_RATE_LIMIT_MAX_REQUESTS is 5 in conftest, cooldown is 2s
    mobile = "9876500002"
    for i in range(5):
        if i > 0:
            time.sleep(2.05)
        r = client.post("/api/auth/send-otp", json={"mobile_number": mobile})
        assert r.status_code == 200, r.text

    time.sleep(2.05)
    r_limited = client.post("/api/auth/send-otp", json={"mobile_number": mobile})
    assert r_limited.status_code == 429


def test_fast2sms_provider_dispatch(monkeypatch):
    from app.config.settings import get_settings
    from app.utils import sms

    monkeypatch.setenv("SMS_PROVIDER", "fast2sms")
    monkeypatch.setenv("SMS_API_KEY", "test-fast2sms-key")
    monkeypatch.setenv("SMS_API_URL", "https://www.fast2sms.com/dev/bulkV2")
    get_settings.cache_clear()

    captured = {}

    class DummyResponse:
        status_code = 200
        text = '{"return": true}'

        def json(self):
            return {"return": True, "request_id": "req123"}

    class DummyClient:
        def __init__(self, timeout=10.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def post(self, url, headers=None, json=None):
            captured["url"] = url
            captured["headers"] = headers
            captured["json"] = json
            return DummyResponse()

    monkeypatch.setattr(sms.httpx, "Client", DummyClient)
    result = sms.send_otp_sms("+919876543210", "654321", 300)

    assert result == {"provider": "fast2sms", "status": "sent"}
    assert captured["url"] == "https://www.fast2sms.com/dev/bulkV2"
    assert captured["headers"]["authorization"] == "test-fast2sms-key"
    assert captured["json"] == {
        "variables_values": "654321",
        "route": "otp",
        "numbers": "9876543210",
    }

    monkeypatch.setenv("SMS_PROVIDER", "console")
    get_settings.cache_clear()


def test_firebase_otp_config_and_verify(client, monkeypatch):
    from app.config.settings import get_settings
    from app.services import auth_service

    # Verify otp-config endpoint
    cfg_resp = client.get("/api/auth/otp-config")
    assert cfg_resp.status_code == 200
    assert "firebase_enabled" in cfg_resp.json()["data"]

    # Mock Firebase Admin SDK verification to return verified phone claims
    monkeypatch.setattr(
        auth_service,
        "verify_firebase_id_token",
        lambda token: {"uid": "fb-uid-123", "phone_number": "+919876509876"},
    )
    monkeypatch.setenv("FIREBASE_ENABLED", "true")
    monkeypatch.setenv("SMS_PROVIDER", "firebase")
    get_settings.cache_clear()

    fb_cfg = client.get("/api/auth/otp-config")
    assert fb_cfg.status_code == 200
    assert fb_cfg.json()["data"]["firebase_enabled"] is True

    fb_resp = client.post(
        "/api/auth/firebase-verify",
        json={"id_token": "dummy.firebase.id.token.value.123456"},
    )
    assert fb_resp.status_code == 200, fb_resp.text
    data = fb_resp.json()["data"]
    assert data["user"]["mobile_number"] == "+919876509876"
    assert data["user"]["role"] == "driver"
    assert data["access_token"]

    monkeypatch.setenv("FIREBASE_ENABLED", "false")
    monkeypatch.setenv("SMS_PROVIDER", "console")
    get_settings.cache_clear()
