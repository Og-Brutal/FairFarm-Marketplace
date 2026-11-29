from tests.conftest import login, register


def test_farmer_profile_is_masked(farmer):
    p = farmer.get("/users/me").json()
    assert p["email_masked"] == "fa•••@fairfarm.pk"
    assert p["cnic_masked"] == "35202-•••••••-1"
    assert "email" not in p and "cnic" not in p


def test_farmer_cannot_use_officer_routes(farmer):
    assert farmer.get("/officer/users?role=farmer&status=PENDING_VERIFICATION").status_code == 403
    assert farmer.post("/officer/users/3/verify").status_code == 403


def test_anonymous_cannot_use_officer_routes(client):
    assert client.get("/officer/users?role=farmer&status=PENDING_VERIFICATION").status_code == 401


def test_officer_lists_pending_farmers_with_full_details(officer):
    rows = officer.get("/officer/users?role=farmer&status=PENDING_VERIFICATION").json()
    assert {r["name"] for r in rows} == {"Mohammad Rashid", "Bilal Ahmed"}
    assert rows[0]["cnic"].count("•") == 0  # officers see the unmasked record


def test_officer_verifies_and_rejects(officer):
    rows = officer.get("/officer/users?role=farmer&status=PENDING_VERIFICATION").json()
    ids = {r["name"]: r["id"] for r in rows}
    assert officer.post(f"/officer/users/{ids['Mohammad Rashid']}/verify").json()["status"] == "VERIFIED"
    assert officer.post(f"/officer/users/{ids['Bilal Ahmed']}/reject").json()["status"] == "REJECTED"
    assert officer.get("/officer/users?role=farmer&status=PENDING_VERIFICATION").json() == []
    # cannot be reviewed twice
    assert officer.post(f"/officer/users/{ids['Bilal Ahmed']}/verify").status_code == 409


def test_rejected_farmer_cannot_log_in(officer, client):
    rows = officer.get("/officer/users?role=farmer&status=PENDING_VERIFICATION").json()
    bilal = next(r for r in rows if r["name"] == "Bilal Ahmed")
    officer.post(f"/officer/users/{bilal['id']}/reject")
    officer.post("/auth/logout")
    client.cookies.clear()
    r = client.post("/auth/login", json={"identifier": "bilal@fairfarm.pk", "password": "Farmer@2026"})
    assert r.status_code == 401


def test_status_filter_is_validated(officer):
    assert officer.get("/officer/users?status=DROP TABLE users").status_code == 422
    assert len(officer.get("/officer/users?role=farmer&status=all").json()) == 3


def test_cnic_photo_only_for_officer(client):
    data = register(client).json()
    client.post("/auth/verify-otp", json={"challenge_id": data["challenge_id"], "code": data["dev_otp"]})
    login(client, "farmer@fairfarm.pk", "Farmer@2026")
    farmer_view = client.get("/officer/users/5/cnic-photo")
    assert farmer_view.status_code == 403
    client.post("/auth/logout")
    client.cookies.clear()
    login(client, "officer@fairfarm.pk", "Officer@2026")
    row = next(r for r in client.get("/officer/users?role=farmer&status=PENDING_VERIFICATION").json() if r["name"] == "Zahid Iqbal")
    assert row["has_cnic_photo"] is True
    r = client.get(f"/officer/users/{row['id']}/cnic-photo")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
