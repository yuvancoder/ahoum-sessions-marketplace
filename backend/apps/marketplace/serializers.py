from datetime import datetime

from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer
from apps.bookings.models import Booking

from .models import Category, Session


class SessionListSerializer(serializers.ModelSerializer):
    creator = PublicUserSerializer(read_only=True)
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    cover_url = serializers.CharField(read_only=True)
    seats_remaining = serializers.IntegerField(read_only=True)
    seats_taken = serializers.IntegerField(read_only=True)
    is_past = serializers.BooleanField(read_only=True)
    is_sold_out = serializers.BooleanField(read_only=True)

    class Meta:
        model = Session
        fields = [
            "id",
            "title",
            "category",
            "category_display",
            "price",
            "duration_minutes",
            "capacity",
            "seats_remaining",
            "seats_taken",
            "starts_at",
            "is_online",
            "location",
            "cover_url",
            "status",
            "is_past",
            "is_sold_out",
            "creator",
        ]


class SessionDetailSerializer(SessionListSerializer):
    ends_at = serializers.SerializerMethodField()
    my_booking = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()
    booking_count = serializers.IntegerField(source="total_bookings", read_only=True, default=0)
    revenue = serializers.DecimalField(source="total_revenue", max_digits=12, decimal_places=2, read_only=True, default=0)

    class Meta(SessionListSerializer.Meta):
        fields = SessionListSerializer.Meta.fields + [
            "description",
            "ends_at",
            "created_at",
            "updated_at",
            "my_booking",
            "can_manage",
            "booking_count",
            "revenue",
        ]

    def get_ends_at(self, obj) -> datetime:
        return obj.ends_at

    def get_my_booking(self, obj) -> dict | None:
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return None
        booking = obj.bookings.filter(user=request.user).exclude(status=Booking.Status.CANCELLED).first()
        return {"id": str(booking.id), "status": booking.status} if booking else None

    def get_can_manage(self, obj) -> bool:
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.creator_id == request.user.id)


class SessionWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Session
        fields = [
            "id",
            "title",
            "description",
            "category",
            "price",
            "duration_minutes",
            "capacity",
            "starts_at",
            "is_online",
            "location",
            "cover_image",
            "status",
        ]
        read_only_fields = ["id"]
        extra_kwargs = {"cover_image": {"write_only": True, "required": False, "allow_null": True}}

    def validate_cover_image(self, value):
        if value is None:
            return value
        if value.size > settings.MAX_UPLOAD_MB * 1024 * 1024:
            raise serializers.ValidationError(f"Cover image must be smaller than {settings.MAX_UPLOAD_MB} MB.")
        return value

    def validate_category(self, value):
        if value not in Category.values:
            raise serializers.ValidationError("Unknown category.")
        return value

    def validate_starts_at(self, value):
        if self.instance is None and value < timezone.now():
            raise serializers.ValidationError("The session start time must be in the future.")
        if self.instance and value != self.instance.starts_at and value < timezone.now():
            raise serializers.ValidationError("The session start time must be in the future.")
        return value

    def validate(self, attrs):
        capacity = attrs.get("capacity", getattr(self.instance, "capacity", None))
        if self.instance and capacity is not None and capacity < self.instance.seats_taken:
            raise serializers.ValidationError(
                {"capacity": f"Capacity cannot be lower than the {self.instance.seats_taken} confirmed bookings."}
            )
        return attrs

    def to_representation(self, instance):
        return SessionDetailSerializer(instance, context=self.context).data
