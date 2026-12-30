"""
Thin wrapper around the Razorpay Orders API (test mode friendly).

Flow:
  1. Backend creates an Order for the booking amount and returns the public key id to the SPA.
  2. The SPA opens Razorpay Checkout with that order id.
  3. Razorpay calls the SPA handler with razorpay_payment_id / razorpay_order_id / razorpay_signature.
  4. The SPA posts them back; we verify the HMAC-SHA256 signature server-side before confirming.
"""
import hashlib
import hmac
import logging
from decimal import Decimal

import requests
from django.conf import settings

logger = logging.getLogger("apps.bookings.razorpay")

ORDERS_URL = "https://api.razorpay.com/v1/orders"


class RazorpayNotConfigured(Exception):
    pass


class RazorpayError(Exception):
    pass


def _require_keys():
    if not (settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET):
        raise RazorpayNotConfigured("Razorpay is not configured (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).")


def to_minor_units(amount: Decimal) -> int:
    """Razorpay expects the amount in the smallest currency unit (paise)."""
    return int((Decimal(amount) * 100).to_integral_value())


def create_order(booking, timeout: float = 10.0) -> dict:
    """Create a Razorpay Order for a pending booking and return the API payload."""
    _require_keys()
    session_obj = booking.session
    payload = {
        "amount": to_minor_units(session_obj.price),
        "currency": settings.PAYMENT_CURRENCY.upper(),
        "receipt": f"bk_{booking.id.hex[:20]}",
        "notes": {
            "booking_id": str(booking.id),
            "session_id": str(session_obj.id),
            "session_title": session_obj.title[:200],
            "user_email": booking.user.email,
        },
    }
    try:
        resp = requests.post(
            ORDERS_URL,
            json=payload,
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
            timeout=timeout,
        )
        resp.raise_for_status()
    except requests.RequestException as exc:
        logger.exception("Razorpay order creation failed for booking %s", booking.id)
        raise RazorpayError("Razorpay order creation failed") from exc
    return resp.json()


def verify_signature(order_id: str, payment_id: str, signature: str) -> bool:
    """Constant-time check of Razorpay's checkout signature: HMAC_SHA256(order_id|payment_id, key_secret)."""
    _require_keys()
    if not (order_id and payment_id and signature):
        return False
    expected = hmac.new(
        settings.RAZORPAY_KEY_SECRET.encode(),
        f"{order_id}|{payment_id}".encode(),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, signature)
