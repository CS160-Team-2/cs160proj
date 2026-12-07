"""Regression tests for the manager findings in Group 3's Part IV report."""
import pytest

import db
from conftest import EMPLOYEE_ID, ready_order, requires_mysql

pytestmark = [requires_mysql, pytest.mark.usefixtures("fresh_db")]


def reasons(manager):
    board = manager.get("/api/admin/delivery/exceptions")
    problems = manager.get("/api/admin/problems?kind=unscheduled")
    assert board.status_code == problems.status_code == 200
    by_order = lambda rows: {row["order_id"]: row["reason"] for row in rows}
    found = by_order(board.get_json()["orders"])
    assert found == by_order(problems.get_json()["problems"])
    return found


def test_manager_sees_overweight_before_scheduling(customer, manager):
    # Model an already-paid order even if checkout adds a weight guard later.
    heavy = ready_order(customer, manager)
    at_limit = ready_order(customer, manager)
    with db.transaction() as cur:
        cur.execute("UPDATE orders SET total_weight_lb=250 WHERE order_id=%s", (heavy,))
        cur.execute("UPDATE orders SET total_weight_lb=200 WHERE order_id=%s", (at_limit,))
    problems = reasons(manager)
    assert set(problems) == {heavy}
    assert "250" in problems[heavy] and "200" in problems[heavy]
    response = manager.post("/api/admin/delivery/trips", json={"order_ids": [heavy]})
    assert response.status_code == 409 and response.get_json()["error"]["code"] == "CAPACITY_EXCEEDED"
    assert manager.post("/api/admin/delivery/trips", json={"order_ids": [at_limit]}).status_code == 201


def test_manager_sees_current_capacity_after_fleet_changes(customer, manager):
    oid = ready_order(customer, manager, weight="150")
    # A prior auto-fill on the small robot records a vehicle-specific warning.
    assert manager.patch("/api/admin/delivery/vehicles/1", json={"max_weight_lb": 100}).status_code == 200
    assert manager.post("/api/admin/delivery/trips", json={"vehicle_id": 1}).status_code == 409
    assert reasons(manager) == {}  # robot 2 still fits the order
    assert manager.patch("/api/admin/delivery/vehicles/2", json={"status": "maintenance"}).status_code == 200
    assert "100" in reasons(manager)[oid]
    assert manager.patch("/api/admin/delivery/vehicles/2", json={"status": "available"}).status_code == 200
    assert reasons(manager) == {}
    waiting = manager.get("/api/admin/delivery/queue").get_json()["orders"]
    assert waiting[0]["order_id"] == oid and not waiting[0]["unscheduled_reason"]


@pytest.mark.parametrize("field,bad", [("full_name", "1234"), ("phone", "letters only")])
@pytest.mark.parametrize("action", ["create", "edit"])
def test_manager_rejects_bad_contact_before_writing(manager, action, field, bad):
    path = "/api/admin/staff"
    before = manager.get(path).get_json()["staff"]
    if action == "create":
        values = {"email": "staff-part5@ofs.test", "full_name": "New Staff", "phone": None,
                  "password": "staff-pass-1", "role": "manager"}
        response = manager.post(path, json={**values, field: bad})
    else:
        response = manager.patch(f"{path}/{EMPLOYEE_ID}", json={"role": "manager", field: bad})
    assert response.status_code == 400
    assert ("name" if field == "full_name" else "phone") in response.get_json()["error"]["message"].lower()
    assert manager.get(path).get_json()["staff"] == before


def test_manager_accepts_formatted_contact_and_can_clear_optional_phone(manager):
    path = f"/api/admin/staff/{EMPLOYEE_ID}"
    values = {"full_name": "María O’Neill-Sánchez", "phone": "+1 (408) 555-0199"}
    edited = manager.patch(path, json=values)
    assert edited.status_code == 200
    assert all(edited.get_json()["staff"][key] == val for key, val in values.items())
    assert manager.patch(path, json={"phone": None}).get_json()["staff"]["phone"] is None
