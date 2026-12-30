"""Payment provider selection for paid bookings."""
from django.conf import settings


def active_payment_provider() -> str | None:
    """
    Return the provider that serves paid bookings, or None when payments are not configured.

    PAYMENT_PROVIDER can be "razorpay", "stripe" or "auto" (default):
    Razorpay when its keys are present, otherwise Stripe.
    """
    choice = settings.PAYMENT_PROVIDER
    razorpay_ready = bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET)
    stripe_ready = bool(settings.STRIPE_SECRET_KEY)
    if choice == "razorpay":
        return "razorpay" if razorpay_ready else None
    if choice == "stripe":
        return "stripe" if stripe_ready else None
    return "razorpay" if razorpay_ready else ("stripe" if stripe_ready else None)
