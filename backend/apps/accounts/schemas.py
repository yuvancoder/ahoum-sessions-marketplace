"""Lightweight serializers used only to document plain APIView endpoints in Swagger."""
from rest_framework import serializers

from .serializers import UserSerializer


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField()
    database = serializers.BooleanField()


class ConfigSerializer(serializers.Serializer):
    google_client_id = serializers.CharField()
    google_enabled = serializers.BooleanField()
    github_enabled = serializers.BooleanField()
    stripe_enabled = serializers.BooleanField()
    stripe_publishable_key = serializers.CharField()
    currency = serializers.CharField()
    payment_provider = serializers.CharField(allow_null=True, help_text='"razorpay", "stripe" or null when unconfigured')


class GoogleLoginSerializer(serializers.Serializer):
    credential = serializers.CharField()


class TokenPairSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()


class GitHubAuthorizeSerializer(serializers.Serializer):
    authorize_url = serializers.URLField()


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class CategorySerializer(serializers.Serializer):
    value = serializers.CharField()
    label = serializers.CharField()
    count = serializers.IntegerField()


class CreatorStatsSerializer(serializers.Serializer):
    total_sessions = serializers.IntegerField()
    upcoming_sessions = serializers.IntegerField()
    total_bookings = serializers.IntegerField()
    upcoming_bookings = serializers.IntegerField()
    unique_attendees = serializers.IntegerField()
    revenue = serializers.DecimalField(max_digits=12, decimal_places=2)
