"""Final Activity 8 — Part B security probe.

Runs the course's security checks against a RUNNING local FairFarm API and prints
a PASS/FAIL table. Only safe, non-destructive inputs are used.

    cd backend && .venv/bin/python scripts/security_probe.py [http://127.0.0.1:8000]

Expects the development seed users (farmer/officer/pending farmer).
"""

import io
import sys
import time

import httpx
from PIL import Image

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
FARMER = ("farmer@fairfarm.pk", "Farmer@2026")
OFFICER = ("officer@fairfarm.pk", "Officer@2026")
PENDING = ("rashid@fairfarm.pk", "Farmer@2026")  # Mohammad Rashid (seeded as pending)

results = []


def record(area, test, expected, actual, ok):
    results.append((area, test, expected, actual, "PASS" if ok else "FAIL"))


def login(identifier, password):
    c = httpx.Client(base_url=BASE, timeout=20)
    r = c.post("/auth/login", json={"identifier": identifier, "password": password})
    r.raise_for_status()
    data = r.json()
    if data["otp_required"]:  # only accounts whose email is not yet verified
        v = c.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": data["dev_otp"]})
        v.raise_for_status()
    return c


def jpeg_with_gps() -> bytes:
    img = Image.new("RGB", (32, 32), (200, 180, 60))
    exif = Image.Exif()
    exif[0x010F] = "PhoneMaker"  # Make
    gps = exif.get_ifd(0x8825)
    gps[1], gps[2] = "N", (31.0, 25.0, 12.0)  # GPSLatitudeRef / GPSLatitude
    gps[3], gps[4] = "E", (73.0, 5.0, 30.0)   # GPSLongitudeRef / GPSLongitude
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif)
    return buf.getvalue()


def has_gps(data: bytes) -> bool:
    with Image.open(io.BytesIO(data)) as im:
        return bool(im.getexif().get_ifd(0x8825))


def main():
    anon = httpx.Client(base_url=BASE, timeout=20)

    # ---------------- Authentication & authorization ----------------
    r = anon.get("/listings/mine")
    record("AuthN", "Protected API without login", "401", r.status_code, r.status_code == 401)

    farmer = login(*FARMER)
    token = farmer.cookies.get("ff_token")
    h, b, s = token.split(".")
    bad = f"{h}.{b}.{s[:-3]}xyz"
    r = anon.get("/listings/mine", headers={"Authorization": f"Bearer {bad}"})
    record("AuthN", "Modified JWT signature", "401", r.status_code, r.status_code == 401)

    r = farmer.get("/officer/users")
    record("AuthZ", "Farmer calls officer-only route", "403", r.status_code, r.status_code == 403)

    r = farmer.post("/prices", json={"crop": "Wheat", "district": "Lahore", "price": 4000})
    record("AuthZ", "Farmer publishes official price", "403", r.status_code, r.status_code == 403)

    other = login(*PENDING)
    mine = farmer.get("/listings/mine").json()
    target = mine[0]["id"]
    r = other.get(f"/listings/{target}")
    record("AuthZ", f"Other farmer opens listing id {target} (IDOR)", "404", r.status_code, r.status_code == 404)
    r = other.post(f"/listings/{target}/cancel")
    record("AuthZ", f"Other farmer cancels listing id {target} (IDOR)", "404", r.status_code, r.status_code == 404)

    # logout must end the session, even for a copy of the token
    stolen = httpx.Client(base_url=BASE, timeout=20)
    stolen.cookies.set("ff_token", token)
    farmer.post("/auth/logout")
    r = stolen.get("/auth/me")
    record("Session", "Old token reused after logout", "401", r.status_code, r.status_code == 401)

    # ---------------- Input & application security ----------------
    farmer = login(*FARMER)
    r = farmer.post("/listings", data={"crop": "", "quantity": "", "unit": "", "grade": "", "min_price": "", "district": "", "duration_hours": ""})
    record("Input", "Empty listing form", "422", r.status_code, r.status_code == 422)

    good = {"crop": "Wheat", "quantity": "10", "unit": "40kg (maund)", "grade": "A", "min_price": "3800", "district": "Lahore", "duration_hours": "24"}
    r = farmer.post("/listings", data={**good, "description": "A" * 5000})
    record("Input", "5000-character description", "422", r.status_code, r.status_code == 422)

    payload = '<script>alert(1)</script><img src=x onerror=alert(2)>'
    r = farmer.post("/listings", data={**good, "description": payload})
    ok = r.status_code == 201 and r.json()["description"] == payload and r.headers["content-type"].startswith("application/json")
    record("XSS", "Script/HTML in description", "stored as plain text (JSON)", r.status_code, ok)
    created_id = r.json().get("id") if r.status_code == 201 else None

    r = anon.post("/auth/login", json={"identifier": "admin' OR '1'='1' --@x.pk", "password": "' OR 1=1 --"})
    record("SQLi", "SQL injection in login", "401/422, no login", r.status_code, r.status_code in (401, 422))
    r = anon.get("/prices/history", params={"crop": "Wheat' OR '1'='1"})
    record("SQLi", "SQL injection in price filter", "200 []", f"{r.status_code} {len(r.json())} rows", r.status_code == 200 and r.json() == [])

    r = farmer.post("/listings", data=good, files={"photo": ("evil.php", b"<?php echo 1; ?>", "application/x-php")})
    record("Upload", "Unsupported file type (.php)", "422", r.status_code, r.status_code == 422)
    r = farmer.post("/listings", data=good, files={"photo": ("fake.jpg", b"not an image", "image/jpeg")})
    record("Upload", "Fake .jpg (not an image)", "422", r.status_code, r.status_code == 422)
    r = farmer.post("/listings", data=good, files={"photo": ("big.jpg", b"\xff\xd8" + b"0" * (2 * 1024 * 1024 + 10), "image/jpeg")})
    record("Upload", "Oversized file (>2 MB)", "422/413", r.status_code, r.status_code in (413, 422))

    r = farmer.post("/listings", data=good, files={"photo": ("farm.jpg", jpeg_with_gps(), "image/jpeg")})
    if r.status_code == 201:
        photo = farmer.get(f"/listings/{r.json()['id']}/photo").content
        gps = has_gps(photo)
        record("Privacy", "GPS location in uploaded photo", "stripped", "GPS present" if gps else "stripped", not gps)
        farmer.post(f"/listings/{r.json()['id']}/cancel")
    if created_id:
        farmer.post(f"/listings/{created_id}/cancel")

    me = farmer.get("/users/me").json()
    leaked = [k for k in ("email", "cnic", "password_hash", "cnic_photo") if k in me]
    record("Exposure", "Own profile response", "only masked email/CNIC", leaked or "masked only", not leaked)
    r = anon.post("/auth/login", json={"identifier": FARMER[0], "password": FARMER[1]})
    body = r.json()
    leaked = [k for k in body if k not in ("otp_required", "user", "challenge_id", "sent_to", "dev_otp")]
    leaked += [k for k in (body.get("user") or {}) if k not in ("name", "role", "status", "district")]
    record("Exposure", "Login response fields", "no account data", leaked or "none", not leaked)

    # brute force: changing the email's letter case must not reset the counter
    probe = ("officer@fairfarm.pk", "OFFICER@FairFarm.pk")
    for _ in range(5):
        anon.post("/auth/login", json={"identifier": probe[0], "password": "wrong-pass"})
    r = anon.post("/auth/login", json={"identifier": probe[1], "password": "wrong-pass"})
    record("Brute force", "6th wrong password, email in other case", "429 locked", r.status_code, r.status_code == 429)

    # ---------------- report ----------------
    w = [8, 46, 26, 22, 4]
    line = "+".join("-" * (x + 2) for x in w)
    print(f"FairFarm security probe against {BASE} — {time.strftime('%Y-%m-%d %H:%M')}\n")
    print(" | ".join(t.ljust(x) for t, x in zip(("Area", "Test", "Expected", "Actual", "Res"), w)))
    print(line)
    for row in results:
        print(" | ".join(str(v)[:x].ljust(x) for v, x in zip(row, w)))
    fails = sum(1 for r in results if r[-1] == "FAIL")
    print(f"\n{len(results) - fails} passed, {fails} failed")
    print("\nNote: the brute-force probe locks the officer account for 60 seconds.")


if __name__ == "__main__":
    main()
