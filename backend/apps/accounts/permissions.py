from rest_framework import permissions


class IsCreator(permissions.BasePermission):
    """Only authenticated users with the 'creator' role."""

    message = "Only creators can perform this action. Upgrade to a creator account from your dashboard."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_creator)


class IsCreatorOrReadOnly(permissions.BasePermission):
    """Anyone can read; only creators can write."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_authenticated and request.user.is_creator)


class IsSessionOwnerOrReadOnly(permissions.BasePermission):
    """Object-level: only the creator who owns a session can modify it."""

    message = "You can only manage sessions that you created."

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        owner = getattr(obj, "creator", None) or getattr(obj, "user", None)
        return owner == request.user
