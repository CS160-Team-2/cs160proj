import uuid

import pytest

BAD = ["", "short77", " " * 8, " " * 20, " leading-space", "trailing-space ", "\t\t\t\t\t\t\t\t", "p" * 129]
GOOD = ["abcdefgh", "correct horse battery", "p@ss w0rd!", "p" * 128]


def register(client, password):
    return client.post("/api/auth/register", json={"email": f"{uuid.uuid4().hex}@example.com", "full_name": "Anna", "password": password})


@pytest.mark.parametrize("password", BAD)
def test_bad_passwords_cannot_sign_up(client, password):
    response = register(client, password)

    assert response.status_code == 400 and response.get_json()["error"]["code"] == "WEAK_PASSWORD"


@pytest.mark.parametrize("password", GOOD)
def test_good_passwords_work_exactly_as_typed(app, password):
    visitor = app.test_client()
    created = register(visitor, password)
    assert created.status_code == 201

    email = created.get_json()["user"]["email"]
    assert app.test_client().post("/api/auth/login", json={"email": email, "password": password}).status_code == 200


@pytest.mark.parametrize("password", [" " * 8, " padded-pass "])
def test_a_password_cannot_be_changed_to_a_bad_one(customer, password):
    response = customer.patch("/api/users/me", json={"current_password": "customer-pass-1", "new_password": password})

    assert response.status_code == 400


def test_staff_accounts_follow_the_same_rule(manager):
    response = manager.post("/api/admin/staff", json={"email": "new@ofs.test", "password": " " * 8, "full_name": "New Person", "role": "employee"})

    assert response.status_code == 400
