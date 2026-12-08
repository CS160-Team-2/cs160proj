from datetime import date, timedelta

from flask import Blueprint, request

import db
from common import MANAGER, ApiError, ok, require_role
from manager_queries import page_args, pagination
from routes.admin_orders import _date_arg
from scheduling import SCHEDULING_SQL

admin_problems_bp = Blueprint('admin_problems', __name__)

PROBLEMS_SQL = f"""
SELECT CONCAT('payment-', p.transaction_id) AS problem_id,
       CASE WHEN p.status = 'approved' THEN 'payment_review' ELSE p.status END AS kind,
       p.created_at AS occurred_at, 'Payment recorded' AS time_label,
       p.order_id, o.order_number, p.transaction_id, p.gateway_ref,
       p.amount, p.card_last4,
       COALESCE(NULLIF(p.failure_reason, ''),
           CASE WHEN p.status = 'refunded' THEN 'Refund recorded'
                ELSE 'Payment declined; no reason was recorded' END) AS reason
FROM payments p LEFT JOIN orders o ON o.order_id = p.order_id
WHERE p.status IN ('declined', 'refunded')
   OR (p.status = 'approved' AND p.order_id IS NULL AND NULLIF(p.failure_reason, '') IS NOT NULL)
UNION ALL
SELECT CONCAT('schedule-', o.order_id), 'unscheduled', o.placed_at, 'Order placed',
       o.order_id, o.order_number, NULL, NULL, NULL, NULL,
       o.unscheduled_reason
FROM ({SCHEDULING_SQL}) o
WHERE o.unscheduled_reason IS NOT NULL
"""


# GET /api/admin/problems: Lists declined payments and orders that could not be scheduled.
@admin_problems_bp.get('/api/admin/problems')
@require_role(*MANAGER)
def problems():
    page, size = page_args()
    kind = request.args.get('kind', '')
    if kind not in ('', 'declined', 'refunded', 'payment_review', 'unscheduled'):
        raise ApiError('Problem type must be declined, refunded, payment review or unscheduled')
    start, end = _date_arg('from'), _date_arg('to')
    if start and end and start > end:
        raise ApiError('From date must be on or before To date', code='INVALID_DATE_RANGE')
    where, params = [], []
    if kind:
        where.append('kind = %s')
        params.append(kind)
    if start:
        where.append('occurred_at >= %s')
        params.append(start)
    if end and end != date.max:
        where.append('occurred_at < %s')
        params.append(end + timedelta(days=1))
    source = f"FROM ({PROBLEMS_SQL}) problems "
    source += 'WHERE ' + ' AND '.join(where) if where else ''
    with db.transaction() as cur:
        cur.execute('SELECT COUNT(*) AS total ' + source, tuple(params))
        meta = pagination(cur.fetchone()['total'], page, size)
        cur.execute('SELECT * ' + source +
                    ' ORDER BY occurred_at DESC, problem_id DESC LIMIT %s OFFSET %s',
                    (*params, size, (meta['page'] - 1) * size))
        rows = cur.fetchall()
    return ok(problems=rows, pagination=meta)
