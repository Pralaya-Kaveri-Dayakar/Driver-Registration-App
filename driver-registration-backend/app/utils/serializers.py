"""MongoDB document serialization helpers."""

from datetime import date, datetime
from typing import Any, Dict, List, Optional

from bson import ObjectId


def serialize_value(value: Any) -> Any:
    """Convert MongoDB/Python objects into JSON-serializable values."""
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, list):
        return [serialize_value(item) for item in value]
    if isinstance(value, dict):
        return {key: serialize_value(val) for key, val in value.items()}
    return value


def serialize_doc(doc: Optional[Dict[str, Any]], exclude: Optional[List[str]] = None) -> Optional[Dict[str, Any]]:
    """Serialize a MongoDB document into a clean API dictionary."""
    if doc is None:
        return None
    excluded = set(exclude or [])
    result: Dict[str, Any] = {}
    for key, val in doc.items():
        if key in excluded:
            continue
        if key == "_id":
            result["id"] = str(val)
        else:
            result[key] = serialize_value(val)
    return result
