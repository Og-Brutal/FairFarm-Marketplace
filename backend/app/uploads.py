"""Safe image upload handling: extension + size + real-image check, metadata stripping, random names."""

import io
import os
import secrets
import warnings
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

# UPLOAD_DIR can point at a persistent volume on the host (e.g. /data/uploads on Railway)
UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR") or Path(__file__).resolve().parents[1] / "uploads")
MAX_BYTES = 2 * 1024 * 1024  # 2 MB
MAX_PIXELS = 25_000_000  # refuse "decompression bomb" images (tiny file, enormous canvas)
ALLOWED = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG", ".webp": "WEBP"}


def _reject(msg: str):
    raise HTTPException(422, msg)


def _clean_copy(data: bytes, fmt: str) -> bytes:
    """Re-encode the image from its pixels only.

    Phone photos carry EXIF metadata — GPS coordinates of the farm, device model,
    time taken. Writing a fresh file from the pixel data drops all of it, and also
    discards anything hidden after the image data (polyglot files)."""
    with Image.open(io.BytesIO(data)) as img:
        img = ImageOps.exif_transpose(img)  # keep the visible orientation before dropping EXIF
        if fmt == "JPEG" and img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        out = io.BytesIO()
        save_kwargs = {"JPEG": {"quality": 88, "optimize": True}, "PNG": {"optimize": True}, "WEBP": {"quality": 88}}[fmt]
        img.save(out, fmt, **save_kwargs)  # no exif=/icc_profile= passed, so no metadata is written
        return out.getvalue()


async def save_image(file: UploadFile, subdir: str) -> str:
    """Validate, clean and store an uploaded image. Returns the stored file name (never the user's name)."""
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
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as img:
                fmt = img.format
                if img.width * img.height > MAX_PIXELS:
                    _reject("Image dimensions are too large.")
                img.verify()
            cleaned = _clean_copy(data, fmt) if fmt in ALLOWED.values() else None
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        _reject("The file is not a valid image.")
    if fmt != ALLOWED[ext]:
        _reject("The file content does not match its extension.")

    folder = UPLOAD_DIR / subdir
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(16)}{'.jpg' if ext == '.jpeg' else ext}"
    (folder / name).write_bytes(cleaned)
    return name


def path_for(subdir: str, name: str) -> Path | None:
    """Resolve a stored file safely (no path traversal)."""
    if not name or "/" in name or "\\" in name or name.startswith("."):
        return None
    p = (UPLOAD_DIR / subdir / name).resolve()
    if p.parent != (UPLOAD_DIR / subdir).resolve() or not p.is_file():
        return None
    return p
