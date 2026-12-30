from rest_framework import serializers

from apps.marketplace.serializers import SessionListSerializer

from .models import Booking


class BookingSerializer(serializers.ModelSerializer):
    session = SessionListSerializer(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    is_past = serializers.BooleanField(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id",
            "session",
            "status",
            "status_display",
            "amount_paid",
            "is_active",
            "is_past",
            "created_at",
            "cancelled_at",
        ]


class BookingCreateSerializer(serializers.Serializer):
    session = serializers.UUIDField()


class RazorpayVerifySerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(max_length=255)
    razorpay_payment_id = serializers.CharField(max_length=255)
    razorpay_signature = serializers.CharField(max_length=512)


class AttendeeSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    display_name = serializers.CharField()
    email = serializers.EmailField()
    avatar_url = serializers.CharField()


class CreatorBookingSerializer(serializers.ModelSerializer):
    """Booking as seen by the creator who owns the session."""

    user = AttendeeSerializer(read_only=True)
    session_id = serializers.UUIDField(source="session.id", read_only=True)
    session_title = serializers.CharField(source="session.title", read_only=True)
    session_starts_at = serializers.DateTimeField(source="session.starts_at", read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id",
            "session_id",
            "session_title",
            "session_starts_at",
            "user",
            "status",
            "amount_paid",
            "created_at",
        ]
