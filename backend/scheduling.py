"""Queries shared by the delivery queue and the manager's Problems list."""

# Trip creation locks only waiting orders. Display queries also compare each
# order with the current fleet, without locking vehicles or writing to orders.
WAITING_SQL = """
SELECT o.order_id, o.order_number, o.total_weight_lb, o.placed_at, o.unscheduled_reason,
       TIMESTAMPDIFF(MINUTE, o.placed_at, NOW()) AS waited_minutes
FROM orders o LEFT JOIN trip_orders t ON t.order_id = o.order_id
WHERE o.status = 'awaiting_delivery' AND t.order_id IS NULL
"""

# Auto-fill can record a weight warning about a particular robot. Recompute
# that warning against the fleet so switching vehicles can resolve it.
SCHEDULING_SQL = f"""
SELECT w.order_id, w.order_number, w.total_weight_lb, w.placed_at, w.waited_minutes,
       CASE
         WHEN NULLIF(w.unscheduled_reason, '') IS NOT NULL
              AND LOCATE('Too heavy for the vehicle:', w.unscheduled_reason) <> 1
           THEN w.unscheduled_reason
         WHEN w.total_weight_lb > fleet.max_lb
           THEN CONCAT('Too heavy for any vehicle: ', w.total_weight_lb,
                       ' lb; fleet limit ', fleet.max_lb, ' lb')
         WHEN fleet.free_lb IS NULL THEN 'No vehicle is free right now'
         WHEN w.total_weight_lb > fleet.free_lb
           THEN CONCAT('No free vehicle can carry ', w.total_weight_lb,
                       ' lb; largest free vehicle carries ', fleet.free_lb, ' lb')
       END AS unscheduled_reason
FROM ({WAITING_SQL}) w
CROSS JOIN (
    SELECT MAX(v.max_weight_lb) AS max_lb,
           MAX(CASE WHEN v.status = 'available' AND d.trip_id IS NULL
                    THEN v.max_weight_lb END) AS free_lb
    FROM vehicles v LEFT JOIN delivery_trips d ON d.vehicle_id = v.vehicle_id
                    AND d.status IN ('planned', 'out_for_delivery')
) fleet
"""
