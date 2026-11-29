"""Safe image upload handling: extension + size + real-image check, random file names."""

import io
import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError

UPLOAD_DIR = Path(__file__).resolve().parents[1] / "uploads"
MAX_BYTES = 2 * 1024 * 1024  # 2 MB
ALLOWED = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG", ".webp": "WEBP"}


def _reject(msg: str):
    raise HTTPException(422, msg)


async def save_image(file: UploadFile, subdir: str) -> str:
    """Validate and store an uploaded image. Returns the stored file name (never the user's name)."""
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED:
        _reject("Only JPG, PNG or WebP images are allowed.")

    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        _reject("Image must be 2 MB or smaller.")
    if not data:
        _reject("The selected file is empty.")

    # The extension can be faked, so check the bytes really are that image type.
    try:
        with Image.open(io.BytesIO(data)) as img:
            fmt = img.format
            img.verify()
    except (UnidentifiedImageError, OSError, SyntaxError):
        _reject("The file is not a valid image.")
    if fmt != ALLOWED[ext]:
        _reject("The file content does not match its extension.")

    folder = UPLOAD_DIR / subdir
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(16)}{'.jpg' if ext == '.jpeg' else ext}"
    (folder / name).write_bytes(data)
    return name


def path_for(subdir: str, name: str) -> Path | None:
    """Resolve a stored file safely (no path traversal)."""
    if not name or "/" in name or "\\" in name or name.startswith("."):
        return None
    p = (UPLOAD_DIR / subdir / name).resolve()
    if p.parent != (UPLOAD_DIR / subdir).resolve() or not p.is_file():
        return None
    return p
