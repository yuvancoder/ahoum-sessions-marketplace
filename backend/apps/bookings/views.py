import logging

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from django_ratelimit.decorators import ratelimit
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from config.payments import active_payment_provider

from apps.marketplace.models import Session
from apps.marketplace.views import ends_at_expression

from . import razorpay_service, stripe_service
from .models import Booking
from .serializers import (
    BookingCreateSerializer,
    BookingSerializer,
    CreatorBookingSerializer,
    RazorpayVerifySerializer,
)

logger = logging.getLogger("apps.bookings")


def bad_request(message: str, code: str | None = None) -> Response:
    return Response({"detail": message, "code": code, "errors": {}}, status=status.HTTP_400_BAD_REQUEST)


def booking_rate(group: str, request) -> str:
    """django-ratelimit callable: reads the rate from DRF settings."""
    return settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]["booking"]


class BookingViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """
    The current user's bookings + booking flow.

    list ?scope=active|past|all  (active = confirmed & session not finished)
    """

    permission_classes = [IsAuthenticated]
    serializer_class = BookingSerializer
    lookup_field = "id"

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False) or not self.request.user.is_authenticated:
            return Booking.objects.none()
        qs = (
            Booking.objects.filter(user=self.request.user)
            .select_related("session", "session__creator")
            .annotate(session_ends_at=ends_at_expression(prefix="session__"))
        )
        # Detail actions (cancel / confirm-payment / abandon) must find the booking in any state
        if self.action not in {"list", "retrieve"}:
            return qs
        scope = self.request.query_params.get("scope", "active")
        if scope == "active":
            qs = qs.filter(status=Booking.Status.CONFIRMED, session_ends_at__gte=timezone.now())
        elif scope == "past":
            qs = qs.filter(
                Q(session_ends_at__lt=timezone.now())
                | Q(status__in=[Booking.Status.CANCELLED, Booking.Status.PENDING])
            )
        return qs.order_by("session_ends_at") if scope == "active" else qs.order_by("-session_ends_at")

    @extend_schema(summary="List my bookings", request=None)
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(
        summary="Book a session",
        request=BookingCreateSerializer,
        responses={200: OpenApiResponse(description="Free session: booking confirmed"),
                   201: OpenApiResponse(description="Paid session: booking pending, checkout_url returned")},
    )
    @method_decorator(ratelimit(key="user", rate=booking_rate, method="POST", block=True))
    def create(self, request):
        self.throttle_scope = "booking"
        serializer = BookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            # Lock the session row so concurrent bookings cannot oversell capacity
            session = get_object_or_404(
                Session.objects.select_for_update(), id=serializer.validated_data["session"]
            )
            if session.status != Session.Status.PUBLISHED:
                raise ValidationError({"detail": "This session is not open for booking."})
            if session.creator_id == request.user.id:
                raise ValidationError({"detail": "Creators cannot book their own sessions."})
            if session.is_past:
                raise ValidationError({"detail": "This session has already ended."})
            if session.bookings.filter(user=request.user, status__in=[Booking.Status.CONFIRMED, Booking.Status.PENDING]).exists():
                raise ValidationError({"detail": "You have already booked this session."})
            if session.seats_taken >= session.capacity:
                raise ValidationError({"detail": "This session is sold out."})

            needs_payment = session.price > 0
            provider = active_payment_provider() if needs_payment else None
            if needs_payment and not provider:
                return bad_request("Online payments are not configured. Please contact support.", code="payments_unavailable")
            booking = Booking.objects.create(
                user=request.user,
                session=session,
                status=Booking.Status.PENDING if needs_payment else Booking.Status.CONFIRMED,
                amount_paid=0 if needs_payment else session.price,
                payment_provider=provider or "",
            )

        data = BookingSerializer(booking, context={"request": request}).data

        if booking.status == Booking.Status.PENDING and booking.payment_provider == "razorpay":
            try:
                order = razorpay_service.create_order(booking)
            except razorpay_service.RazorpayNotConfigured:
                booking.delete()
                return bad_request("Online payments are not configured. Please contact support.", code="payments_unavailable")
            except razorpay_service.RazorpayError:
                booking.cancel()
                return Response(
                    {"detail": "Could not start the payment. Please try again.", "code": "payment_failed", "errors": {}},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            booking.razorpay_order_id = order["id"]
            booking.save(update_fields=["razorpay_order_id", "updated_at"])
            return Response(
                {
                    "booking": data,
                    "requires_payment": True,
                    "payment": {
                        "provider": "razorpay",
                        "key_id": settings.RAZORPAY_KEY_ID,
                        "order_id": order["id"],
                        "amount": order["amount"],
                        "currency": order["currency"],
                    },
                },
                status=201,
            )

        if booking.status == Booking.Status.PENDING:
            try:
                checkout_url = stripe_service.create_checkout_session(booking)
            except stripe_service.StripeNotConfigured:
                booking.delete()
                return bad_request("Online payments are not configured. Please contact support.", code="payments_unavailable")
            except Exception:
                logger.exception("Stripe checkout creation failed for booking %s", booking.id)
                booking.cancel()
                return Response(
                    {"detail": "Could not start the payment. Please try again.", "code": "payment_failed", "errors": {}},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            return Response({"booking": data, "requires_payment": True, "checkout_url": checkout_url}, status=201)

        return Response({"booking": data, "requires_payment": False}, status=201)

    @extend_schema(summary="Cancel my booking")
    @action(detail=True, methods=["post"])
    def cancel(self, request, id=None):
        booking = self.get_object()
        if booking.status == Booking.Status.CANCELLED:
            return bad_request("This booking is already cancelled.")
        if booking.is_past:
            return bad_request("Past bookings cannot be cancelled.")
        booking.cancel()
        return Response(BookingSerializer(booking, context={"request": request}).data)

    @extend_schema(summary="Confirm a Stripe booking after checkout (fallback for webhooks)")
    @action(detail=True, methods=["post"], url_path="confirm-payment")
    def confirm_payment(self, request, id=None):
        booking = self.get_object()
        if booking.status == Booking.Status.CONFIRMED:
            return Response(BookingSerializer(booking, context={"request": request}).data)
        if not booking.stripe_checkout_session_id:
            return bad_request("This booking has no payment attached.")
        try:
            checkout = stripe_service.retrieve_checkout_session(booking.stripe_checkout_session_id)
        except Exception:
            logger.exception("Stripe retrieve failed for %s", booking.stripe_checkout_session_id)
            return Response({"detail": "Could not verify the payment yet. Please retry in a moment.", "errors": {}},
                            status=status.HTTP_502_BAD_GATEWAY)
        if checkout.get("payment_status") == "paid":
            with transaction.atomic():
                booking = Booking.objects.select_for_update().get(pk=booking.pk)
                if booking.status == Booking.Status.PENDING:
                    booking.confirm()
        return Response(BookingSerializer(booking, context={"request": request}).data)

    @extend_schema(
        summary="Verify a Razorpay payment and confirm the booking",
        request=RazorpayVerifySerializer,
    )
    @method_decorator(ratelimit(key="user", rate=booking_rate, method="POST", block=True))
    @action(detail=True, methods=["post"], url_path="verify-payment")
    def verify_payment(self, request, id=None):
        booking = self.get_object()
        if booking.status == Booking.Status.CONFIRMED:
            return Response(BookingSerializer(booking, context={"request": request}).data)
        serializer = RazorpayVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.validated_data
        if not booking.razorpay_order_id or payload["razorpay_order_id"] != booking.razorpay_order_id:
            return bad_request("This payment does not belong to this booking.", code="payment_mismatch")
        if not razorpay_service.verify_signature(
            payload["razorpay_order_id"], payload["razorpay_payment_id"], payload["razorpay_signature"]
        ):
            logger.warning("Invalid Razorpay signature for booking %s", booking.id)
            return bad_request("Payment verification failed.", code="payment_invalid")
        with transaction.atomic():
            booking = Booking.objects.select_for_update().get(pk=booking.pk)
            if booking.status == Booking.Status.PENDING:
                booking.razorpay_payment_id = payload["razorpay_payment_id"]
                booking.confirm()
        return Response(BookingSerializer(booking, context={"request": request}).data)

    @extend_schema(summary="Mark a cancelled checkout as cancelled")
    @action(detail=True, methods=["post"], url_path="abandon")
    def abandon(self, request, id=None):
        booking = self.get_object()
        if booking.status == Booking.Status.PENDING:
            booking.cancel()
        return Response(BookingSerializer(booking, context={"request": request}).data)


@extend_schema(exclude=True)
class StripeWebhookView(APIView):
    """Stripe webhook endpoint. Configure with `stripe listen --forward-to <host>/api/webhooks/stripe/`."""

    permission_classes = []
    authentication_classes = []

    @method_decorator(csrf_exempt)
    def dispatch(self, *args, **kwargs):
        return super().dispatch(*args, **kwargs)

    def post(self, request):
        payload = request.body
        signature = request.META.get("HTTP_STRIPE_SIGNATURE", "")
        try:
            event = stripe_service.verify_webhook(payload, signature)
        except stripe_service.StripeNotConfigured:
            return Response({"detail": "Webhook secret not configured."}, status=503)
        except Exception:
            logger.warning("Invalid Stripe webhook signature")
            return Response({"detail": "Invalid signature."}, status=400)

        event_type = event["type"]
        obj = event["data"]["object"]
        logger.info("Stripe webhook: %s", event_type)

        if event_type in {"checkout.session.completed", "checkout.session.async_payment_succeeded"}:
            booking_id = (obj.get("metadata") or {}).get("booking_id")
            if booking_id and obj.get("payment_status") == "paid":
                booking = Booking.objects.filter(pk=booking_id).first()
                if booking and booking.status == Booking.Status.PENDING:
                    booking.confirm()
        elif event_type in {"checkout.session.expired", "checkout.session.async_payment_failed"}:
            booking_id = (obj.get("metadata") or {}).get("booking_id")
            booking = Booking.objects.filter(pk=booking_id).first()
            if booking and booking.status == Booking.Status.PENDING:
                booking.cancel()

        return Response({"received": True})


class SessionBookingsView(APIView):
    """Bookings for one of my sessions (creator view)."""

    permission_classes = [IsAuthenticated]
    serializer_class = CreatorBookingSerializer

    @extend_schema(summary="List bookings for one of my sessions")
    def get(self, request, session_id):
        session = get_object_or_404(Session, id=session_id)
        if session.creator_id != request.user.id:
            return Response({"detail": "You can only view bookings for your own sessions.", "errors": {}},
                            status=status.HTTP_403_FORBIDDEN)
        bookings = session.bookings.select_related("user").order_by("-created_at")
        return Response(
            {
                "session": {"id": str(session.id), "title": session.title, "capacity": session.capacity,
                            "seats_taken": session.seats_taken},
                "results": CreatorBookingSerializer(bookings, many=True).data,
            }
        )
