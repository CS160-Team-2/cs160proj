# Tests for the fake address bug: a made-up street like "123 Fake Street" should be refused.
# These tests use a pretend OpenStreetMap, so they never go on the internet.

import urllib.parse

import pytest

import db as database
from conftest import APPLES_ID, CUSTOMER_ADDRESS_ID, error_code, requires_mysql
from services import mapping

FAKE = {"street": "123 Fake Street", "city": "San Jose", "state": "CA", "zip_code": "95112"}
REAL = {"street": "1 Washington Sq", "city": "San Jose", "state": "CA", "zip_code": "95192"}
CONTACT = {"first_name": "Anna", "last_name": "Tester", "email": "anna@example.com", "phone": "408-555-0123"}


# Pretend OpenStreetMap: it only knows Washington Square and Santa Clara Street in San Jose.
def osm_answer(url, **_):
    street = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)["street"][0]
    if "washington" in street:
        return [{"name": "Washington Square", "address": {"road": "Washington Square", "city": "San Jose"}}]
    if "santa clara" in street:
        return [{"address": {"road": "East Santa Clara Street", "city": "San Jose"}}]
    return []


# Turns the street check on and uses the pretend OpenStreetMap.
# Returns a list of every question the app asked OpenStreetMap.
@pytest.fixture
def osm(monkeypatch):
    monkeypatch.setenv("ADDRESS_CHECK", "osm")
    monkeypatch.setattr(mapping, "_osm_answers", {})
    questions = []

    def pretend_openstreetmap(url, **kwargs):
        questions.append(url)
        return osm_answer(url, **kwargs)

    monkeypatch.setattr(mapping, "_request_json", pretend_openstreetmap)
    mapping.use_provider(mapping.FakeMapProvider())
    return questions


def address_count():
    return database.query_one("SELECT COUNT(*) AS n FROM addresses")["n"]


def test_a_made_up_street_is_not_found(osm):
    assert mapping.FakeMapProvider().geocode(**FAKE) is None


def test_a_real_street_is_found(osm):
    assert mapping.FakeMapProvider().geocode(**REAL) is not None


def test_a_street_in_the_wrong_city_is_not_found(osm, monkeypatch):
    # OpenStreetMap only finds this street in Oakland, not San Jose.
    monkeypatch.setattr(mapping, "_request_json",
                        lambda url, **_: [{"address": {"road": "Washington Square", "city": "Oakland"}}])
    assert mapping.osm_street_exists("1 Washington Sq", "San Jose", "CA") is False


# Short forms (E, St), long forms (East, Street) and apartment numbers should all still work.
@pytest.mark.parametrize("street", ["5 E Santa Clara St", "5 East Santa Clara Street", "10 Washington Square Apt 4"])
def test_abbreviations_and_apartment_numbers_still_match(osm, street):
    assert mapping.osm_street_exists(street, "San Jose", "CA") is True


def test_the_house_number_is_not_sent_and_the_answer_is_remembered(osm):
    mapping.osm_street_exists("1 Washington Sq", "San Jose", "CA")
    mapping.osm_street_exists("99 Washington Sq", "San Jose", "CA")

    # Same street, so OpenStreetMap is asked only once, and only about the street name.
    assert len(osm) == 1
    sent = urllib.parse.parse_qs(urllib.parse.urlparse(osm[0]).query)["street"][0]
    assert sent == "washington sq"


def test_if_openstreetmap_cannot_be_reached_the_address_is_still_accepted(osm, monkeypatch):
    def no_internet(url, **_):
        raise mapping.MappingError("offline")

    monkeypatch.setattr(mapping, "_request_json", no_internet)

    # With no internet, we can't check, so the address is accepted and the site keeps working.
    assert mapping.osm_street_exists("123 Fake Street", "San Jose", "CA") is None
    assert mapping.FakeMapProvider().geocode(**FAKE) is not None


def test_the_check_can_be_turned_off(osm, monkeypatch):
    monkeypatch.setenv("ADDRESS_CHECK", "off")
    assert mapping.FakeMapProvider().geocode(**FAKE) is not None
    assert osm == []


# The same checks, but through the website. These need the test database.
@requires_mysql
@pytest.mark.usefixtures("fresh_db")
class TestThroughTheSite:

    def test_a_customer_cannot_save_a_made_up_street(self, customer, osm):
        before = address_count()
        response = customer.post("/api/users/me/addresses", json=FAKE)

        assert response.status_code == 422 and error_code(response) == "ADDRESS_NOT_FOUND"
        assert address_count() == before

    def test_a_customer_can_still_save_a_real_street(self, customer, osm):
        # The demo customer already has this address, so remove it first (the same address can't be saved twice).
        customer.delete(f"/api/users/me/addresses/{CUSTOMER_ADDRESS_ID}")
        assert customer.post("/api/users/me/addresses", json=REAL).status_code == 201

    def test_a_guest_cannot_check_out_to_a_made_up_street(self, client, osm):
        client.post("/api/cart/items", json={"product_id": APPLES_ID, "quantity": 1})
        response = client.post("/api/checkout/guest", json={"contact": CONTACT, "address": FAKE})

        assert response.status_code == 422 and error_code(response) == "ADDRESS_NOT_FOUND"

    def test_a_guest_can_still_check_out_to_a_real_street(self, client, osm):
        client.post("/api/cart/items", json={"product_id": APPLES_ID, "quantity": 1})
        response = client.post("/api/checkout/guest", json={"contact": CONTACT, "address": REAL})

        assert response.status_code == 201