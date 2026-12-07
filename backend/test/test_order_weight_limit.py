"""An undeliverable cart must never reach a payment gateway."""
from decimal import Decimal
from unittest.mock import Mock

import pytest

import db
from conftest import (CUSTOMER_ADDRESS_ID, error_code, make_product,
                      new_key, requires_mysql, stock_of)
from services import payments
from services.paypal import FakePayPalGateway
from test_guest_checkout import ADDRESS, CONTACT

pytestmark = [requires_mysql, pytest.mark.usefixtures("fresh_db")]


def shopper(request, actor):
    client = request.getfixturevalue("client" if actor == "guest" else "customer")
    address_id = CUSTOMER_ADDRESS_ID
    if actor == "guest":
        started = client.post("/api/checkout/guest", json={"contact": CONTACT, "address": ADDRESS})
        assert started.status_code == 201
        address_id = started.get_json()["address"]["address_id"]
    return client, address_id


@pytest.fixture
def gateways():
    card, paypal = payments.gateway(), FakePayPalGateway()
    card.charge = Mock(wraps=card.charge)
    paypal.charge = Mock(wraps=paypal.charge)
    payments.use_paypal_gateway(paypal)
    yield card, paypal
    payments.use_paypal_gateway(None)


@pytest.mark.parametrize("actor", ["customer", "guest"])
@pytest.mark.parametrize("method", ["card", "paypal"])
@pytest.mark.parametrize("weight", ["199.99", "200.00", "200.01", "250.00"])
def test_direct_checkout_checks_weight_before_any_charge(request, actor, method, weight, gateways):
    client, address_id = shopper(request, actor)
    product_id = make_product(weight=weight, stock=10)
    response = client.post("/api/cart/items", json={"product_id": product_id, "quantity": 1})
    assert response.status_code == 201
    before = client.get("/api/cart").get_json()["cart"]
    card, paypal = gateways
    # A PayPal authorization could have been issued before the product weight
    # changed. Capturing it must still be blocked using today's locked rows.
    if method == "paypal":
        import rules
        from routes.cart import cart_lines
        paypal.create_order(rules.price_lines(cart_lines({product_id: 1}))["grand_total"])
    token = "tok_visa" if method == "card" else "paypal:FAKEORDER0001"
    result = client.post("/api/orders", json={
        "address_id": address_id, "payment_token": token, "idempotency_key": new_key(),
    })
    too_heavy = Decimal(weight) > 200
    if too_heavy:
        assert result.status_code == 409 and error_code(result) == "ORDER_TOO_HEAVY"
        assert "200" in result.get_json()["error"]["message"]
        card.charge.assert_not_called()
        paypal.charge.assert_not_called()
        assert stock_of(product_id) == 10
        assert client.get("/api/cart").get_json()["cart"] == before
        for table in ("orders", "payments", "inventory_log"):
            assert db.query_one(f"SELECT COUNT(*) n FROM {table}")["n"] == 0
    else:
        assert result.status_code == 201, result.get_json()
        assert stock_of(product_id) == 9
        assert (card if method == "card" else paypal).charge.call_count == 1


@pytest.mark.parametrize("actor", ["client", "customer"])
def test_multiple_products_over_limit_block_preview_and_paypal_before_authorization(request, actor, gateways):
    client = request.getfixturevalue(actor)
    first = make_product(weight="8.60", stock=30)
    second = make_product(weight="1.00", stock=30)
    assert client.post("/api/cart/items", json={"product_id": first, "quantity": 23}).status_code == 201
    added = client.post("/api/cart/items", json={"product_id": second, "quantity": 9})
    cart = added.get_json()["cart"]
    assert cart["total_weight_lb"] == "206.80"
    assert cart["can_check_out"] is False
    assert "200" in cart["checkout_problem"]
    assert client.get("/api/checkout/estimate").status_code == 409
    paypal_response = client.post("/api/payments/paypal/order")
    assert paypal_response.status_code == 409 and error_code(paypal_response) == "ORDER_TOO_HEAVY"
    assert gateways[1].created == []
    if actor == "customer":
        assert error_code(client.post("/api/checkout/preview", json={"address_id": 1})) == "ORDER_TOO_HEAVY"
    # Reducing quantities recovers normally and PayPal creation becomes possible.
    fixed = client.patch(f"/api/cart/items/{second}", json={"quantity": 2}).get_json()["cart"]
    assert fixed["total_weight_lb"] == "199.80"
    assert fixed["can_check_out"] and fixed["checkout_problem"] is None
    assert client.post("/api/payments/paypal/order").status_code == 201


def test_weight_change_after_paypal_authorization_cannot_be_captured(customer, gateways):
    product_id = make_product(weight="100", stock=10)
    customer.post("/api/cart/items", json={"product_id": product_id, "quantity": 1})
    approved = customer.post("/api/payments/paypal/order")
    assert approved.status_code == 201
    with db.transaction() as cur:
        cur.execute("UPDATE products SET unit_weight_lb=250 WHERE product_id=%s", (product_id,))
    response = customer.post("/api/orders", json={
        "address_id": 1, "payment_token": "paypal:" + approved.get_json()["id"],
        "idempotency_key": new_key(), "total_weight_lb": "1.00",
    })
    assert error_code(response) == "ORDER_TOO_HEAVY"
    gateways[1].charge.assert_not_called()
    assert stock_of(product_id) == 10


def test_overweight_guest_cannot_create_a_guest_profile(client, gateways):
    product_id = make_product(weight="250", stock=10)
    client.post("/api/cart/items", json={"product_id": product_id, "quantity": 1})
    before = db.query_one("SELECT COUNT(*) n FROM users")["n"]
    response = client.post("/api/checkout/guest", json={"contact": CONTACT, "address": ADDRESS})
    assert response.status_code == 409 and error_code(response) == "ORDER_TOO_HEAVY"
    assert db.query_one("SELECT COUNT(*) n FROM users")["n"] == before
    assert client.get("/api/cart").get_json()["cart"]["item_count"] == 1


def test_checkout_uses_current_weight_and_accepts_recovery_with_same_key(customer, gateways):
    product_id = make_product(weight="8.60", stock=30)
    customer.post("/api/cart/items", json={"product_id": product_id, "quantity": 24})
    key = new_key()
    body = {"address_id": 1, "payment_token": "tok_visa", "idempotency_key": key,
            "total_weight_lb": "1.00"}
    assert error_code(customer.post("/api/orders", json=body)) == "ORDER_TOO_HEAVY"
    customer.patch(f"/api/cart/items/{product_id}", json={"quantity": 23})
    assert customer.post("/api/orders", json=body).status_code == 201
    assert customer.post("/api/orders", json=body).status_code == 200
    assert gateways[0].charge.call_count == 1
