import uuid
from decimal import Decimal

import pytest

import db as database
from conftest import APPLES_ID, buy, make_product
from services import payments
from services.paypal import BAD_SETUP, TOO_LARGE, PayPalPaymentGateway, refusal_message

ADDRESS = {"street": "200 E Santa Clara St", "city": "San Jose", "state": "CA", "zip_code": "95113"}
CONTACT = {"first_name": "Anna", "last_name": "Tester", "email": "g@example.com", "phone": "408-555-0100"}
GOOD_PHONES = ["(408) 555-0123", "408-555-0123", "408.555.0123", "408 555 0123", "4085550123", "+1 (408) 555-0199", "14085550123"]
BAD_PHONES = ["anythingworks", "555-0100", "408-555-012", "408-555-01234", "000-000-0000", "408-ABC-0123", "40855501234567", "((408)) 555-0123"]


def set_stock(product_id, quantity):
    with database.transaction() as cur:
        cur.execute("UPDATE inventory SET quantity_in_stock = %s WHERE product_id = %s", (quantity, product_id))


@pytest.mark.parametrize("field", ["full_name"])
def test_a_long_name_is_explained_in_plain_words(client, field):
    response = client.post("/api/auth/register", json={"email": "long@example.com", "password": "longenough1", field: "A" * 121})

    assert response.get_json()["error"]["message"] == "Full name must be at most 120 characters"


def test_the_low_stock_level_message_uses_words(manager):
    response = manager.patch(f"/api/admin/inventory/{APPLES_ID}", json={"low_stock_threshold": 99999999999})

    assert response.get_json()["error"]["message"] == "Low-stock level is too large"


@pytest.mark.parametrize("phone", GOOD_PHONES)
def test_real_phone_formats_are_saved(customer, phone):
    assert customer.patch("/api/users/me", json={"phone": phone}).status_code == 200


@pytest.mark.parametrize("phone", BAD_PHONES)
def test_other_phone_text_is_refused_for_accounts_and_guests(customer, app, phone):
    assert customer.patch("/api/users/me", json={"phone": phone}).get_json()["error"]["code"] == "INVALID_PHONE"
    guest = app.test_client()
    guest.post("/api/cart/items", json={"product_id": APPLES_ID, "quantity": 1})
    response = guest.post("/api/checkout/guest", json={"contact": {**CONTACT, "phone": phone}, "address": ADDRESS})
    assert response.status_code == 400


def test_an_account_phone_can_be_left_empty(customer):
    assert customer.patch("/api/users/me", json={"phone": None}).status_code == 200
    assert customer.patch("/api/users/me", json={"phone": ""}).status_code == 200


def test_a_cart_that_is_out_of_date_names_what_changed(customer):
    product_id = make_product(stock=5)
    customer.post("/api/cart/items", json={"product_id": product_id, "quantity": 4})
    set_stock(product_id, 2)
    name = database.query_one("SELECT name FROM products WHERE product_id = %s", (product_id,))["name"]
    address = customer.get("/api/users/me/addresses").get_json()["addresses"][0]["address_id"]

    response = customer.post("/api/checkout/preview", json={"address_id": address})

    assert response.get_json()["error"]["message"] == f"Only 2 of {name} left, and your cart has 4. Please update your cart."


def test_a_guest_is_told_an_item_sold_out_and_keeps_the_cart(client):
    product_id = make_product(stock=1)
    client.post("/api/cart/items", json={"product_id": product_id, "quantity": 1})
    set_stock(product_id, 0)
    users = database.query_one("SELECT COUNT(*) AS n FROM users")["n"]

    response = client.post("/api/checkout/guest", json={"contact": CONTACT, "address": ADDRESS})

    assert response.status_code == 409 and "just sold out." in response.get_json()["error"]["message"]
    assert len(client.get("/api/cart").get_json()["cart"]["items"]) == 1
    assert database.query_one("SELECT COUNT(*) AS n FROM users")["n"] == users


# A PayPal gateway whose HTTP calls are answered by the test.
def paypal(monkeypatch, answers):
    gateway = PayPalPaymentGateway("id", "secret")
    monkeypatch.setattr(gateway, "_send", lambda method, path, **kwargs: answers(path))
    return gateway


def test_paypal_says_the_total_is_too_large(monkeypatch):
    gateway = paypal(monkeypatch, lambda path: (200, {"access_token": "t"}) if "oauth" in path
                     else (422, {"details": [{"issue": "TRANSACTION_LIMIT_EXCEEDED"}]}))

    with pytest.raises(payments.PaymentGatewayError) as error:
        gateway.create_order(Decimal("109375009.99"))

    assert error.value.shopper_message == TOO_LARGE


def test_paypal_says_when_the_keys_are_wrong(monkeypatch):
    gateway = paypal(monkeypatch, lambda path: (401, {"error_description": "Client Authentication failed"}))

    with pytest.raises(payments.PaymentGatewayError) as error:
        gateway.create_order(Decimal("5"))

    assert error.value.shopper_message == BAD_SETUP


def test_paypal_network_failure_is_not_a_server_error(monkeypatch):
    def offline(path):
        raise OSError("no route")

    with pytest.raises(payments.PaymentGatewayError) as error:
        paypal(monkeypatch, offline).create_order(Decimal("5"))

    assert "could not reach PayPal" in error.value.shopper_message


def test_another_paypal_refusal_gives_its_reason():
    assert "currency not supported" in refusal_message(["CURRENCY_NOT_SUPPORTED"])
