import re

from flask import Blueprint

import db
from common import CUSTOMER, ApiError, body, current_user, ok, require_role, require_text
import rules
from services import mapping

addresses_bp = Blueprint("addresses", __name__)

FIELDS = ("street", "city", "state", "zip_code")


def address_json(row):
    return {
        "address_id": row["address_id"],
        "street": row["street"],
        "city": row["city"],
        "state": row["state"],
        "zip_code": row["zip_code"],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
    }


# The customer's own, not-deleted address, or None.
def owned_address(user_id, address_id):
    return db.query_one(
        "SELECT * FROM addresses WHERE address_id = %s AND user_id = %s AND is_deleted = FALSE",
        (address_id, user_id),
    )


def _validated(data):
    values = {
        "street": require_text(data, "street", 200),
        "city": require_text(data, "city", 100),
        "state": require_text(data, "state", 50),
        "zip_code": require_text(data, "zip_code", 10),
    }
    if not re.fullmatch(r"\d{5}(-\d{4})?", values["zip_code"]):
        raise ApiError("ZIP code must be five digits, like 95192", code="INVALID_ZIP")
    # Everywhere within the delivery radius of the San Jose store is in California.
    if values["state"].replace(".", "").casefold() not in ("ca", "california"):
        raise ApiError("We only deliver in California. Enter CA as the state.", code="INVALID_STATE")
    values["state"] = "CA"
    return values


# What makes two addresses the same place: capitals, spacing, periods, commas and ZIP+4 are ignored.
def _place_key(address):
    clean = lambda text: " ".join(re.sub(r"[.,]", " ", text).casefold().split())
    return clean(address["street"]), clean(address["city"]), address["zip_code"][:5]


# Refuses an address already saved; locking the customer's row stops two quick saves from both getting through.
def _refuse_duplicate(cur, user_id, values, editing_id=None):
    cur.execute("SELECT user_id FROM users WHERE user_id = %s FOR UPDATE", (user_id,))
    cur.execute("SELECT address_id, street, city, zip_code FROM addresses WHERE user_id = %s AND is_deleted = FALSE",
                (user_id,))
    for row in cur.fetchall():
        if row["address_id"] != editing_id and _place_key(row) == _place_key(values):
            raise ApiError("You have already saved that address.", 409, "ADDRESS_EXISTS", address_id=row["address_id"])


def _geocode(values):
    try:
        point = mapping.provider().geocode(**values)
    except mapping.MappingError:
        raise ApiError("The mapping service is unavailable, please try again shortly",
                       503, "MAPPING_UNAVAILABLE") from None
    if point is None:
        raise ApiError("We could not find that address on the map. Please check it.",
                       422, "ADDRESS_NOT_FOUND")
    miles = mapping.miles_from_store(point)
    if not rules.is_in_service_area(miles):
        raise ApiError(f"Sorry, we only deliver within {rules.SERVICE_RADIUS_MILES:g} miles of our San Jose store, "
                       f"and that address is about {miles:.0f} miles away.", 422, "OUTSIDE_DELIVERY_AREA")
    return point


def _insert(cur, user_id, values, point):
    cur.execute(
        "INSERT INTO addresses (user_id, street, city, state, zip_code, latitude, longitude) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s)",
        (user_id, *(values[f] for f in FIELDS), point.latitude, point.longitude),
    )
    return cur.lastrowid


def _load(address_id):
    return db.query_one("SELECT * FROM addresses WHERE address_id = %s", (address_id,))


# GET /api/users/me/addresses: Lists the customer's saved addresses.
@addresses_bp.get("/api/users/me/addresses")
@require_role(*CUSTOMER)
def list_addresses():
    rows = db.query_all(
        "SELECT * FROM addresses WHERE user_id = %s AND is_deleted = FALSE ORDER BY address_id",
        (current_user()["user_id"],),
    )
    return ok(addresses=[address_json(r) for r in rows])


# POST /api/users/me/addresses: Saves a new delivery address after checking it on the map.
@addresses_bp.post("/api/users/me/addresses")
@require_role(*CUSTOMER)
def add_address():
    values = _validated(body())
    point = _geocode(values)
    with db.transaction() as cur:
        _refuse_duplicate(cur, current_user()["user_id"], values)
        address_id = _insert(cur, current_user()["user_id"], values, point)
    return ok(201, address=address_json(_load(address_id)))


# PATCH /api/users/me/addresses/<int:address_id>
@addresses_bp.patch("/api/users/me/addresses/<int:address_id>")
@require_role(*CUSTOMER)
def edit_address(address_id):
    user_id = current_user()["user_id"]
    existing = owned_address(user_id, address_id)
    if existing is None:
        raise ApiError("No such address", 404, "NOT_FOUND")

    data = {f: existing[f] for f in FIELDS} | {k: v for k, v in body().items() if k in FIELDS}
    values = _validated(data)
    point = _geocode(values)

    used = db.query_one("SELECT 1 AS used FROM orders WHERE address_id = %s LIMIT 1", (address_id,))
    with db.transaction() as cur:
        _refuse_duplicate(cur, user_id, values, editing_id=address_id)
        if used:
            cur.execute("UPDATE addresses SET is_deleted = TRUE WHERE address_id = %s", (address_id,))
            address_id = _insert(cur, user_id, values, point)
        else:
            cur.execute(
                "UPDATE addresses SET street = %s, city = %s, state = %s, zip_code = %s, "
                "latitude = %s, longitude = %s WHERE address_id = %s",
                (*(values[f] for f in FIELDS), point.latitude, point.longitude, address_id),
            )
    return ok(address=address_json(_load(address_id)))


# DELETE /api/users/me/addresses/<int:address_id>
@addresses_bp.delete("/api/users/me/addresses/<int:address_id>")
@require_role(*CUSTOMER)
def delete_address(address_id):
    if owned_address(current_user()["user_id"], address_id) is None:
        raise ApiError("No such address", 404, "NOT_FOUND")
    with db.transaction() as cur:
        cur.execute("UPDATE addresses SET is_deleted = TRUE WHERE address_id = %s", (address_id,))
    return ok(deleted=address_id)
