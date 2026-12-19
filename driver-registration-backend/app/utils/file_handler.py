"""Secure file upload validation, storage, and safe access path resolution."""

from pathlib import Path
from typing import Iterable, Set
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status

from app.config.settings import get_settings

IMAGE_EXTENSIONS: Set[str] = {".jpg", ".jpeg", ".png", ".webp"}
DOCUMENT_EXTENSIONS: Set[str] = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}

ALLOWED_IMAGE_MIMES: Set[str] = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_DOCUMENT_MIMES: Set[str] = {"image/jpeg", "image/png", "image/webp", "application/pdf"}


def _matches_magic_bytes(content: bytes, ext: str) -> bool:
    """Verify file header signature matches declared extension."""
    if ext in {".jpg", ".jpeg"}:
        return content.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == ".webp":
        return len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    if ext == ".pdf":
        return content.lstrip().startswith(b"%PDF-")
    return False


async def save_upload_file(
    upload: UploadFile,
    driver_id: str,
    category: str,
    allowed_extensions: Iterable[str] = DOCUMENT_EXTENSIONS,
    allowed_mimes: Iterable[str] = ALLOWED_DOCUMENT_MIMES,
) -> str:
    """Validate and save an uploaded file securely, returning its relative path under uploads/."""
    settings = get_settings()
    if not upload or not upload.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is missing a filename.",
        )

    ext = Path(upload.filename).suffix.lower()
    allowed_ext_set = {e.lower() for e in allowed_extensions}
    allowed_mime_set = {m.lower() for m in allowed_mimes}

    if ext not in allowed_ext_set:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(allowed_ext_set))}",
        )

    if upload.content_type and upload.content_type.lower() not in allowed_mime_set:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported MIME type '{upload.content_type}'.",
        )

    content = await upload.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(content) > settings.max_file_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_FILE_SIZE_MB} MB.",
        )

    if not _matches_magic_bytes(content, ext):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content does not match the declared file type.",
        )

    safe_category = "".join(ch for ch in category if ch.isalnum() or ch in {"_", "-"})
    safe_driver = "".join(ch for ch in driver_id if ch.isalnum() or ch in {"_", "-"})
    target_dir = settings.upload_path / safe_driver / safe_category
    target_dir.mkdir(parents=True, exist_ok=True)

    filename = f"{uuid4().hex}{ext}"
    file_path = target_dir / filename
    file_path.write_bytes(content)

    # Return POSIX-style relative path stored in MongoDB
    return f"{safe_driver}/{safe_category}/{filename}"


def resolve_upload_path(relative_path: str) -> Path:
    """Safely resolve a stored relative upload path preventing directory traversal."""
    settings = get_settings()
    base = settings.upload_path.resolve()
    candidate = (base / relative_path).resolve()
    if base not in candidate.parents and candidate != base:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid document path.",
        )
    if not candidate.exists() or not candidate.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document file not found.",
        )
    return candidate


def build_document_url(relative_path: Optional[str]) -> Optional[str]:
    """Convert stored relative path into the authenticated document API URL."""
    if not relative_path:
        return None
    return f"/api/documents/{relative_path}"
