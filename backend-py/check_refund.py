"""Check a refund against Midtrans, and optionally clear its marker.

Put this file in backend-py, then run:
    python check_refund.py 2            (check only)
    python check_refund.py 2 --clear    (clear the marker if it is safe)
"""
import sys

# Change "run" to the file that contains `app = Flask(__name__)`.
from run import app

from app.extensions import db
from app.models.payment import Payment
from app.models.refund import Refund
from app.services.payment_service import get_transaction_status


def main(refund_id, clear):
    with app.app_context():
        refund = db.session.get(Refund, refund_id)
        if refund is None or refund.payment_id is None:
            print("Refund or linked payment not found")
            return

        payment = db.session.get(Payment, refund.payment_id)
        status = get_transaction_status(payment.transaction_id)
        transaction_status = status.get("transaction_status")

        print("Local refund status :", refund.status)
        print("Midtrans status     :", transaction_status)
        print("Acquirer / issuer   :", status.get("acquirer"), "/", status.get("issuer"))
        print("Midtrans refunds    :", status.get("refunds"))

        if not clear:
            return

        if transaction_status != "settlement" or status.get("refunds"):
            print("Marker NOT cleared: reconcile this refund manually")
            return

        raw = dict(payment.raw_response or {})
        markers = dict(raw.get("refund_reconciliation") or {})
        if markers.pop(str(refund_id), None) is None:
            print("No marker to clear")
            return

        payment.raw_response = {**raw, "refund_reconciliation": markers}
        db.session.commit()
        print("Marker cleared. You can approve the refund once more.")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
    else:
        main(int(sys.argv[1]), "--clear" in sys.argv)