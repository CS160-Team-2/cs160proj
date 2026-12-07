import pytest

import db as database
from conftest import CUSTOMER_ADDRESS_ID

NEW = {"street": "200 E Santa Clara St", "city": "San Jose", "state": "CA", "zip_code": "95113"}
GUEST = {"first_name": "Anna", "last_name": "Tester", "email": "g@example.com", "phone": "408-555-0100"}
URL = "/api/users/me/addresses"


def count(customer):
    return len(customer.get(URL).get_json()["addresses"])


@pytest.mark.parametrize("change", [{}, {"street": "  200  e. santa clara ST "}, {"city": "SAN JOSE"}, {"zip_code": "95113-1234"}, {"state": "california"}])
def test_the_same_address_is_saved_only_once(customer, change):
    first = customer.post(URL, json=NEW)
    before = count(customer)

    again = customer.post(URL, json={**NEW, **change})

    assert again.status_code == 409 and again.get_json()["error"]["code"] == "ADDRESS_EXISTS"
    assert again.get_json()["error"]["address_id"] == first.get_json()["address"]["address_id"]
    assert count(customer) == before


def test_another_unit_or_a_deleted_address_can_be_saved(customer):
    first = customer.post(URL, json=NEW).get_json()["address"]["address_id"]
    assert customer.post(URL, json={**NEW, "street": "200 E Santa Clara St Apt 2"}).status_code == 201

    customer.delete(f"{URL}/{first}")
    assert customer.post(URL, json=NEW).status_code == 201


def test_editing_cannot_create_a_duplicate_but_re_saving_itself_is_fine(customer):
    mine = customer.post(URL, json=NEW).get_json()["address"]["address_id"]
    existing = next(a for a in customer.get(URL).get_json()["addresses"] if a["address_id"] == CUSTOMER_ADDRESS_ID)

    assert customer.patch(f"{URL}/{mine}", json=NEW).status_code == 200
    copy = {k: existing[k] for k in ("street", "city", "state", "zip_code")}
    assert customer.patch(f"{URL}/{mine}", json=copy).status_code == 409


@pytest.mark.parametrize("state", ["CA", "ca", "C.A.", "California"])
def test_california_is_accepted_and_stored_as_ca(customer, state):
    response = customer.post(URL, json={**NEW, "state": state})

    assert response.status_code == 201 and response.get_json()["address"]["state"] == "CA"


@pytest.mark.parametrize("state", ["ZZ", "QQ", "NY", "TX", "Nevada"])
def test_other_states_are_refused_for_accounts_and_guests(customer, app, state):
    assert customer.post(URL, json={**NEW, "state": state}).get_json()["error"]["code"] == "INVALID_STATE"

    guest = app.test_client()
    guest.post("/api/cart/items", json={"product_id": 1, "quantity": 1})
    users = database.query_one("SELECT COUNT(*) AS n FROM users")["n"]
    response = guest.post("/api/checkout/guest", json={"contact": GUEST, "address": {**NEW, "state": state}})

    assert response.status_code == 400
    assert database.query_one("SELECT COUNT(*) AS n FROM users")["n"] == users
