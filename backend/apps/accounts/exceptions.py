"""Consistent API error shape: {"detail": "...", "errors": {...}}."""
from django_ratelimit.exceptions import Ratelimited
from rest_framework.response import Response
from rest_framework import status
from rest_framework.views import exception_handler as drf_exception_handler
from django.http import JsonResponse


def api_exception_handler(exc, context):
    # django-ratelimit raises Ratelimited (a PermissionDenied subclass) -> report as 429
    if isinstance(exc, Ratelimited):
        return Response(
            {"detail": "Too many requests. Please slow down and try again shortly.", "errors": {}},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )

    response = drf_exception_handler(exc, context)
    if response is None:
        return None

    data = response.data
    if isinstance(data, dict) and "detail" not in data:
        # Field validation errors
        detail = "Please correct the highlighted fields."
    elif isinstance(data, list):
        detail = data[0] if data else "Request failed."
        data = {"detail": detail}
    else:
        detail = data.get("detail", "Request failed.")

    if isinstance(detail, dict):
        detail = "Request failed."

    response.data = {
        "detail": str(detail),
        "errors": data if isinstance(data, dict) and "detail" not in data else {},
    }
    return response


def ratelimited_view(request, *args, **kwargs):
    """Response used by django-ratelimit when a client is throttled."""
    return JsonResponse(
        {"detail": "Too many requests. Please slow down and try again shortly.", "errors": {}},
        status=429,
    )
