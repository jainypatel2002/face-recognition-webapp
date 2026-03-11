from __future__ import annotations


def test_login_sets_session_and_csrf_cookies(client, admin_user):
    response = client.post(
        "/api/auth/login",
        json={"email": admin_user.email, "password": "password123"},
    )

    assert response.status_code == 200
    assert response.json()["user"]["email"] == "admin@example.com"
    assert client.cookies.get("fr_session")
    assert client.cookies.get("fr_csrf")


def test_login_rejects_invalid_password(client, admin_user):
    response = client.post(
        "/api/auth/login",
        json={"email": admin_user.email, "password": "wrong-password"},
    )

    assert response.status_code == 401
    assert response.json()["error"] == "Invalid email or password"

