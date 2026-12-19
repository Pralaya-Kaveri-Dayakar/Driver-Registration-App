"""Document builders and unique ID generators for MongoDB collections."""

import secrets
from datetime import datetime, timezone
from typing import Any, Dict


def generate_driver_id() -> str:
    """Generate a unique human-readable Driver ID such as DRV-20261217-A1B2C3."""
    date_part = datetime.now(timezone.utc).strftime("%Y%m%d")
    random_part = secrets.token_hex(3).upper()
    return f"DRV-{date_part}-{random_part}"


def with_timestamps(data: Dict[str, Any], is_new: bool = True) -> Dict[str, Any]:
    """Attach UTC created_at/updated_at timestamps to a document dictionary."""
    now = datetime.now(timezone.utc)
    payload = dict(data)
    if is_new and "created_at" not in payload:
        payload["created_at"] = now
    payload["updated_at"] = now
    return payload
