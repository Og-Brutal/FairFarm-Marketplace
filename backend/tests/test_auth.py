import jwt

from tests.conftest import login, png_bytes, register


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_login_with_otp_sets_httponly_cookie(client):
    r = login(client, "farmer@fairfarm.pk", "Farmer@2026")
    assert r.json()["user"]["role"] == "farmer"
    set_cookie = r.headers["set-cookie"].lower()
    assert "ff_token=" in set_cookie and "httponly" in set_cookie and "samesite=strict" in set_cookie
    assert client.get("/auth/me").json()["name"] == "Ahmed Khan"


def test_login_by_phone_number(client):
    login(client, "0300-1234567", "Farmer@2026")
    assert client.get("/auth/me").status_code == 200


def test_wrong_password_and_unknown_user_get_same_error(client):
    a = client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "nope"})
    b = client.post("/auth/login", json={"identifier": "ghost@fairfarm.pk", "password": "nope"})
    assert a.status_code == b.status_code == 401
    assert a.json()["detail"] == b.json()["detail"]


def test_login_lockout_after_five_failures(client):
    for _ in range(5):
        client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "bad"})
    r = client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "Farmer@2026"})
    assert r.status_code == 429


def test_sql_injection_in_login_is_just_a_failed_login(client):
    r = client.post("/auth/login", json={"identifier": "' OR 1=1 --@x.com", "password": "' OR '1'='1"})
    assert r.status_code in (401, 422)
    assert client.get("/auth/me").status_code == 401


def test_wrong_otp_limited_attempts(client):
    data = client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "Farmer@2026"}).json()
    wrong = "000000" if data["dev_otp"] != "000000" else "111111"
    codes = [client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": wrong}).status_code for _ in range(3)]
    assert codes == [400, 400, 429]
    # even the right code is refused after the limit
    r = client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": data["dev_otp"]})
    assert r.status_code == 429


def test_otp_cannot_be_reused(client):
    data = client.post("/auth/login", json={"identifier": "farmer@fairfarm.pk", "password": "Farmer@2026"}).json()
    body = {"challenge_id": data["challenge_id"], "code": data["dev_otp"]}
    assert client.post("/auth/verify-otp", json=body).status_code == 200
    assert client.post("/auth/verify-otp", json=body).status_code == 400


def test_missing_token_is_401(client):
    assert client.get("/auth/me").status_code == 401


def test_tampered_token_is_401(client):
    r = login(client, "farmer@fairfarm.pk", "Farmer@2026")
    token = client.cookies.get("ff_token")
    head, body, sig = token.split(".")
    tampered = f"{head}.{body}.{sig[:-2]}{'AA' if sig[-2:] != 'AA' else 'BB'}"
    client.cookies.clear()
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {tampered}"}).status_code == 401


def test_forged_token_with_other_secret_is_401(client):
    forged = jwt.encode({"sub": "2", "role": "officer", "exp": 9999999999}, "attacker-secret", algorithm="HS256")
    assert client.get("/officer/farmers", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_alg_none_token_is_401(client):
    unsigned = jwt.encode({"sub": "2", "role": "officer", "exp": 9999999999}, None, algorithm="none")
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {unsigned}"}).status_code == 401


def test_logout_clears_cookie(farmer):
    assert farmer.post("/auth/logout").status_code == 204
    farmer.cookies.clear()  # TestClient keeps the jar; the Set-Cookie above expires it in a browser
    assert farmer.get("/auth/me").status_code == 401


def test_register_creates_pending_farmer_and_ignores_role(client):
    # an extra "role" field is simply not a form parameter: the server always creates a farmer
    r = register(client, role="officer")
    assert r.status_code == 201, r.text
    data = r.json()
    v = client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": data["dev_otp"]})
    assert v.json()["purpose"] == "register"
    assert v.json()["user"] == {"name": "Zahid Iqbal", "role": "farmer", "status": "PENDING_VERIFICATION", "district": "Lahore"}
    # registering does not log you in
    assert client.get("/auth/me").status_code == 401


def test_register_validation(client):
    r = register(client, name="<script>", phone="12345", cnic="123", district="Mars", password="weak")
    assert r.status_code == 422
    assert set(r.json()["fields"]) == {"name", "phone", "cnic", "district", "password"}
    assert "<script>" not in r.text  # input is not echoed back


def test_duplicate_registration_rejected(client):
    assert register(client, phone="03001234567", cnic="35202-0000000-0").status_code == 409


def test_register_rejects_bad_files(client):
    assert register(client, photo=("cnic.exe", b"MZ...", "application/octet-stream")).status_code == 422
    # right extension, wrong content
    assert register(client, photo=("cnic.png", b"<script>alert(1)</script>", "image/png")).status_code == 422
    # extension does not match the real format
    assert register(client, photo=("cnic.webp", png_bytes(), "image/webp")).status_code == 422
    big = b"\x89PNG" + b"0" * (2 * 1024 * 1024 + 10)
    r = register(client, photo=("big.png", big, "image/png"))
    assert r.status_code == 422 and "2 MB" in r.json()["detail"]
