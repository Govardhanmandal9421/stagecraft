"""TDD test suite for user registration, login, and JWT token verification."""


def test_register_user_succeeds_and_returns_jwt(client):
    """A new user can register and receives a bearer JWT without password exposure."""
    payload = {
        "name": "Aarav Sharma",
        "email": "aarav@example.com",
        "password": "StrongPassword123!",
    }
    response = client.post("/api/auth/register", json=payload)

    assert response.status_code == 201
    data = response.json()
    assert data["token_type"] == "bearer"
    assert isinstance(data["access_token"], str) and len(data["access_token"]) > 20
    assert data["user"]["name"] == "Aarav Sharma"
    assert data["user"]["email"] == "aarav@example.com"
    assert data["user"]["role"] == "user"
    assert "password" not in data["user"]
    assert "password_hash" not in data["user"]


def test_register_prevents_self_elevation_to_admin(client):
    """Public registration must always assign standard 'user' role."""
    payload = {
        "name": "Sneaky User",
        "email": "sneaky@example.com",
        "password": "StrongPassword123!",
        "role": "admin",
    }
    response = client.post("/api/auth/register", json=payload)

    assert response.status_code == 201
    assert response.json()["user"]["role"] == "user"


def test_register_duplicate_email_is_rejected_case_insensitively(client):
    """Registering an already-taken email (any casing) returns 409 Conflict."""
    first = {
        "name": "Priya Nair",
        "email": "Priya.Nair@example.com",
        "password": "StrongPassword123!",
    }
    assert client.post("/api/auth/register", json=first).status_code == 201

    duplicate = {
        "name": "Priya Clone",
        "email": "priya.nair@example.com",
        "password": "AnotherPassword123!",
    }
    response = client.post("/api/auth/register", json=duplicate)
    assert response.status_code == 409
    assert "already registered" in response.json()["detail"].lower()


def test_register_rejects_invalid_email_or_short_password(client):
    """Invalid emails and weak passwords under 6 chars fail validation."""
    bad_email = client.post(
        "/api/auth/register",
        json={"name": "Bad", "email": "not-an-email", "password": "Password123!"},
    )
    assert bad_email.status_code == 422

    short_pw = client.post(
        "/api/auth/register",
        json={"name": "Short", "email": "short@example.com", "password": "123"},
    )
    assert short_pw.status_code == 422


def test_login_with_valid_credentials_returns_token(client):
    """Registered users can authenticate with email and password to receive a JWT."""
    client.post(
        "/api/auth/register",
        json={
            "name": "Rohan Kulkarni",
            "email": "rohan@example.com",
            "password": "MySecretPassword9",
        },
    )

    response = client.post(
        "/api/auth/login",
        json={"email": "ROHAN@example.com", "password": "MySecretPassword9"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "rohan@example.com"


def test_login_invalid_credentials_returns_401(client):
    """Wrong password or unknown email returns HTTP 401 Unauthorized."""
    client.post(
        "/api/auth/register",
        json={
            "name": "Meera Joshi",
            "email": "meera@example.com",
            "password": "CorrectPassword1",
        },
    )

    wrong_pw = client.post(
        "/api/auth/login",
        json={"email": "meera@example.com", "password": "WrongPassword1"},
    )
    assert wrong_pw.status_code == 401

    unknown = client.post(
        "/api/auth/login",
        json={"email": "ghost@example.com", "password": "CorrectPassword1"},
    )
    assert unknown.status_code == 401


def test_auth_me_requires_valid_bearer_token(client):
    """The /api/auth/me endpoint rejects missing/malformed tokens and returns user info."""
    assert client.get("/api/auth/me").status_code == 401
    bad_headers = {"Authorization": "Bearer invalid.jwt.token"}
    assert client.get("/api/auth/me", headers=bad_headers).status_code == 401

    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Kavya Iyer",
            "email": "kavya@example.com",
            "password": "SecurePass2026",
        },
    )
    token = reg.json()["access_token"]
    me_resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "kavya@example.com"
    assert me_resp.json()["role"] == "user"


def test_expired_jwt_token_is_rejected():
    """Tokens past their expiration timestamp raise UnauthorizedError."""
    import pytest

    from app.core.exceptions import UnauthorizedError
    from app.core.security import JWTTokenService

    expired_service = JWTTokenService(
        secret_key="unit-test-secret",
        algorithm="HS256",
        expire_minutes=-1,
    )
    token = expired_service.create_access_token(subject=1, role="user", email="exp@example.com")
    with pytest.raises(UnauthorizedError):
        expired_service.decode_token(token)
