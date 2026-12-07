import uuid

import pytest

import db as database

GOOD = ["Anna Rivera", "John Smith Jr.", "Henry Ford III", "John Doe II", "Smith, John", "Sinead O'Brien",
        "Mary-Jane Watson", "José Núñez", "Nguyễn Thị Minh", "李小龙"]
BAD = ["123123 123123", "Anna2", "John 3rd", "@@##", "...", "Anna_Rivera"]
ADDRESS = {"street": "200 E Santa Clara St", "city": "San Jose", "state": "CA", "zip_code": "95113"}


def register(client, name):
    return client.post("/api/auth/register", json={"email": f"{uuid.uuid4().hex}@example.com", "password": "longenough1", "full_name": name})


@pytest.mark.parametrize("name", GOOD)
def test_real_names_can_sign_up(client, name):
    assert register(client, name).status_code == 201


@pytest.mark.parametrize("name", BAD)
def test_digits_and_symbols_cannot_sign_up(client, name):
    response = register(client, name)

    assert response.status_code == 400 and response.get_json()["error"]["code"] == "INVALID_NAME"


@pytest.mark.parametrize("name", BAD)
def test_an_account_name_cannot_be_changed_to_digits_or_symbols(customer, name):
    before = customer.get("/api/auth/me").get_json()["user"]["full_name"]

    assert customer.patch("/api/users/me", json={"full_name": name}).status_code == 400
    assert customer.get("/api/auth/me").get_json()["user"]["full_name"] == before


@pytest.mark.parametrize("field", ["first_name", "last_name"])
def test_guest_checkout_refuses_digits_and_creates_nothing(client, field):
    client.post("/api/cart/items", json={"product_id": 1, "quantity": 1})
    before = database.query_one("SELECT COUNT(*) AS n FROM users")["n"]
    contact = {"first_name": "Anna", "last_name": "Tester", "email": "g@example.com", "phone": "408-555-0100", field: "1234"}

    response = client.post("/api/checkout/guest", json={"contact": contact, "address": ADDRESS})

    assert response.status_code == 400 and response.get_json()["error"]["code"] == "INVALID_NAME"
    assert database.query_one("SELECT COUNT(*) AS n FROM users")["n"] == before
