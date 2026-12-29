from django.conf import settings
from rest_framework import serializers

from .models import User


class PublicUserSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)
    avatar_url = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "display_name", "avatar_url", "bio"]


class UserSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)
    avatar_url = serializers.CharField(read_only=True)
    is_creator = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "name",
            "display_name",
            "bio",
            "avatar",
            "avatar_url",
            "role",
            "is_creator",
            "oauth_provider",
            "date_joined",
        ]
        read_only_fields = ["id", "email", "role", "oauth_provider", "date_joined"]
        extra_kwargs = {"avatar": {"write_only": True, "required": False, "allow_null": True}}


class ProfileUpdateSerializer(UserSerializer):
    """Profile update with avatar size/type validation (uploaded to MinIO/S3)."""

    def validate_avatar(self, value):
        if value is None:
            return value
        max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
        if value.size > max_bytes:
            raise serializers.ValidationError(f"Avatar must be smaller than {settings.MAX_UPLOAD_MB} MB.")
        content_type = getattr(value, "content_type", "")
        if content_type and not content_type.startswith("image/"):
            raise serializers.ValidationError("Only image files are allowed.")
        return value

    def update(self, instance, validated_data):
        new_avatar = validated_data.pop("avatar", serializers.empty)
        # Remove the old avatar file from storage when replaced
        if new_avatar is not serializers.empty and new_avatar is None and instance.avatar:
            instance.avatar.delete(save=False)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        if new_avatar is not serializers.empty:
            instance.avatar = new_avatar
        instance.save()
        return instance
