"""Thin wrapper around Stripe Checkout (test mode friendly)."""
import logging
from decimal import Decimal

import stripe
from django.conf import settings

logger = logging.getLogger("apps.bookings.stripe")


class StripeNotConfigured(Exception):
    pass


def _client():
    if not settings.STRIPE_SECRET_KEY:
        raise StripeNotConfigured("Payments are not configured on the server (missing STRIPE_SECRET_KEY).")
    stripe.api_key = settings.STRIPE_SECRET_KEY
    return stripe


def to_minor_units(amount: Decimal) -> int:
    """INR/USD etc. are expressed in the smallest currency unit (paise/cents)."""
    return int((Decimal(amount) * 100).to_integral_value())


def create_checkout_session(booking) -> str:
    """Create a Stripe Checkout Session for a pending booking and return its URL."""
    client = _client()
    session_obj = booking.session

    checkout = client.checkout.Session.create(
        mode="payment",
        customer_email=booking.user.email,
        line_items=[
            {
                "quantity": 1,
                "price_data": {
                    "currency": settings.STRIPE_CURRENCY,
                    "unit_amount": to_minor_units(session_obj.price),
                    "product_data": {
                        "name": session_obj.title,
                        "description": f"{session_obj.get_category_display()} · {session_obj.duration_minutes} min",
                    },
                },
            }
        ],
        metadata={"booking_id": str(booking.id), "session_id": str(session_obj.id)},
        success_url=f"{settings.FRONTEND_URL}/booking/success?checkout_session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{settings.FRONTEND_URL}/booking/cancel?session_id={session_obj.id}",
    )
    booking.stripe_checkout_session_id = checkout.id
    booking.save(update_fields=["stripe_checkout_session_id", "updated_at"])
    return checkout.url


def retrieve_checkout_session(checkout_session_id: str):
    return _client().checkout.Session.retrieve(checkout_session_id)


def verify_webhook(payload: bytes, signature: str) -> dict:
    """Verify and parse a Stripe webhook event."""
    if not settings.STRIPE_WEBHOOK_SECRET:
        raise StripeNotConfigured("STRIPE_WEBHOOK_SECRET is not set.")
    return stripe.Webhook.construct_event(payload, signature, settings.STRIPE_WEBHOOK_SECRET)
