"""Input validators and sensitive data masking utilities."""

import re
from datetime import date, datetime
from typing import Optional

MOBILE_PATTERN = re.compile(r"^(?:\+91|91)?([6-9]\d{9})$")
E164_FALLBACK_PATTERN = re.compile(r"^\+[1-9]\d{7,14}$")
AADHAAR_PATTERN = re.compile(r"^\d{12}$")
PAN_PATTERN = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
PIN_PATTERN = re.compile(r"^\d{6}$")
IFSC_PATTERN = re.compile(r"^[A-Z]{4}0[A-Z0-9]{6}$")
BANK_ACC_PATTERN = re.compile(r"^\d{9,18}$")
UPI_PATTERN = re.compile(r"^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$")
LICENCE_PATTERN = re.compile(r"^[A-Z0-9\- ]{6,25}$")
VEHICLE_REG_PATTERN = re.compile(r"^[A-Z0-9\- ]{5,15}$")


def normalize_mobile(mobile: str) -> str:
    """Normalize Indian 10-digit numbers to +91XXXXXXXXXX or validate E.164 format."""
    cleaned = re.sub(r"[\s\-()]", "", mobile.strip())
    match = MOBILE_PATTERN.match(cleaned)
    if match:
        return f"+91{match.group(1)}"
    if E164_FALLBACK_PATTERN.match(cleaned):
        return cleaned
    raise ValueError("Invalid mobile number. Provide a valid 10-digit Indian mobile or E.164 number.")


def validate_aadhaar(aadhaar: str) -> str:
    """Validate 12-digit Aadhaar number."""
    cleaned = re.sub(r"[\s\-]", "", aadhaar.strip())
    if not AADHAAR_PATTERN.match(cleaned):
        raise ValueError("Aadhaar number must be exactly 12 digits.")
    return cleaned


def validate_pan(pan: str) -> str:
    """Validate 10-character PAN number (AAAAA9999A)."""
    cleaned = pan.strip().upper()
    if not PAN_PATTERN.match(cleaned):
        raise ValueError("Invalid PAN number format. Expected format: ABCDE1234F.")
    return cleaned


def validate_pin_code(pin_code: str) -> str:
    """Validate 6-digit Indian PIN code."""
    cleaned = pin_code.strip()
    if not PIN_PATTERN.match(cleaned):
        raise ValueError("PIN code must be exactly 6 digits.")
    return cleaned


def validate_ifsc(ifsc: str) -> str:
    """Validate 11-character Indian IFSC code."""
    cleaned = ifsc.strip().upper()
    if not IFSC_PATTERN.match(cleaned):
        raise ValueError("Invalid IFSC code format. Expected 11 characters like HDFC0001234.")
    return cleaned


def validate_bank_account_number(account_number: str) -> str:
    """Validate bank account number (9 to 18 digits)."""
    cleaned = re.sub(r"\s+", "", account_number.strip())
    if not BANK_ACC_PATTERN.match(cleaned):
        raise ValueError("Bank account number must contain 9 to 18 digits.")
    return cleaned


def validate_upi_id(upi_id: str) -> str:
    """Validate UPI ID format."""
    cleaned = upi_id.strip().lower()
    if not UPI_PATTERN.match(cleaned):
        raise ValueError("Invalid UPI ID format (example: name@bank).")
    return cleaned


def validate_licence_number(licence_number: str) -> str:
    """Normalize and validate driving licence number."""
    cleaned = re.sub(r"\s+", "", licence_number.strip().upper())
    if not LICENCE_PATTERN.match(cleaned):
        raise ValueError("Invalid driving licence number format.")
    return cleaned


def validate_vehicle_registration(reg_number: str) -> str:
    """Normalize and validate vehicle registration number."""
    cleaned = re.sub(r"[\s\-]", "", reg_number.strip().upper())
    if not VEHICLE_REG_PATTERN.match(cleaned):
        raise ValueError("Invalid vehicle registration number format.")
    return cleaned


def parse_iso_date(value: str, field_name: str = "date") -> date:
    """Parse YYYY-MM-DD date string."""
    try:
        return datetime.strptime(value.strip(), "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValueError(f"Invalid {field_name} format. Expected YYYY-MM-DD.") from exc


def mask_aadhaar(aadhaar: Optional[str]) -> Optional[str]:
    """Return masked Aadhaar like XXXX-XXXX-1234."""
    if not aadhaar:
        return None
    digits = re.sub(r"\D", "", aadhaar)
    if len(digits) < 4:
        return "XXXX"
    return f"XXXX-XXXX-{digits[-4:]}"


def mask_pan(pan: Optional[str]) -> Optional[str]:
    """Return masked PAN like XXXXX1234F."""
    if not pan:
        return None
    cleaned = pan.strip().upper()
    if len(cleaned) != 10:
        return "XXXXXXXXXX"
    return f"XXXXX{cleaned[5:]}"


def mask_account_number(account_number: Optional[str]) -> Optional[str]:
    """Return masked bank account number like XXXXXX1234."""
    if not account_number:
        return None
    cleaned = account_number.strip()
    if len(cleaned) <= 4:
        return "X" * len(cleaned)
    return f"{'X' * (len(cleaned) - 4)}{cleaned[-4:]}"
