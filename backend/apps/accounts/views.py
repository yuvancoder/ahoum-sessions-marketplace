import logging
from urllib.parse import urlencode

from django.conf import settings
from django.db import connection
from django.http import HttpResponseRedirect
from django.shortcuts import redirect
from django.utils import timezone
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import parsers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from config.payments import active_payment_provider

from . import oauth, schemas
from .models import User
from .serializers import ProfileUpdateSerializer, UserSerializer

logger = logging.getLogger("apps.accounts")


def issue_tokens(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def oauth_throttle(group: str):
    """DRF throttle scope + django-ratelimit (by IP) for OAuth endpoints."""
    return ratelimit(key="ip", rate=settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"][group], method=["POST", "GET"], block=True)


@extend_schema(summary="Sign in with Google", request=schemas.GoogleLoginSerializer, responses=schemas.TokenPairSerializer)
class GoogleLoginView(APIView):
    """Exchanges a Google ID token (credential from Google Identity Services) for JWTs."""
    serializer_class = schemas.GoogleLoginSerializer

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "oauth"

    @method_decorator(oauth_throttle("oauth"))
    def post(self, request):
        credential = (request.data.get("credential") or "").strip()
        if not credential:
            return Response({"detail": "Missing Google credential.", "errors": {}}, status=status.HTTP_400_BAD_REQUEST)
        try:
            info = oauth.verify_google_credential(credential)
        except oauth.OAuthError as exc:
            return Response({"detail": str(exc), "errors": {}}, status=status.HTTP_401_UNAUTHORIZED)

        user = oauth.get_or_create_google_user(info)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        logger.info("Google login: %s", user.email)
        return Response({**issue_tokens(user), "user": UserSerializer(user, context={"request": request}).data})


@extend_schema(summary="Get GitHub OAuth authorize URL")
class GitHubAuthorizeView(APIView):
    """Returns the GitHub authorize URL. The SPA redirects the browser to it."""
    serializer_class = schemas.GitHubAuthorizeSerializer

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "oauth"

    @method_decorator(oauth_throttle("oauth"))
    def get(self, request):
        next_url = request.query_params.get("next", "")
        if not next_url.startswith("/"):
            next_url = ""
        try:
            url = oauth.build_github_authorize_url(next_url)
        except oauth.OAuthError as exc:
            return Response({"detail": str(exc), "errors": {}}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({"authorize_url": url})


def _frontend_redirect(params: dict) -> HttpResponseRedirect:
    return redirect(f"{settings.FRONTEND_URL}/auth/callback?{urlencode(params)}")


@extend_schema(summary="GitHub OAuth callback", responses={302: OpenApiResponse(description="Redirects to the SPA")})
class GitHubCallbackView(APIView):
    """GitHub redirects here with ?code&state. We exchange it and redirect to the SPA with JWTs."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "oauth"

    @method_decorator(oauth_throttle("oauth"))
    def get(self, request):
        error = request.query_params.get("error")
        if error:
            return _frontend_redirect({"error": "GitHub sign-in was cancelled."})
        code = request.query_params.get("code")
        state = request.query_params.get("state", "")
        if not code or not state:
            return _frontend_redirect({"error": "GitHub sign-in failed. Missing authorization code."})
        try:
            next_url = oauth.read_github_state(state)
            token = oauth.exchange_github_code(code)
            profile = oauth.fetch_github_user(token)
        except oauth.OAuthError as exc:
            return _frontend_redirect({"error": str(exc)})
        except Exception:
            logger.exception("Unexpected GitHub OAuth error")
            return _frontend_redirect({"error": "GitHub sign-in failed unexpectedly."})

        user = oauth.get_or_create_github_user(profile)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        logger.info("GitHub login: %s", user.email)
        tokens = issue_tokens(user)
        return _frontend_redirect({**tokens, "next": next_url})


@extend_schema(summary="Get or update the current profile", request=ProfileUpdateSerializer)
class MeView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, parsers.JSONParser]

    def get(self, request):
        return Response(UserSerializer(request.user, context={"request": request}).data)

    def patch(self, request):
        if "avatar" in request.FILES:
            request.throttle_scope = "upload"  # rate-limit uploads
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user, context={"request": request}).data)


@extend_schema(summary="Upgrade the current account to a Creator")
class BecomeCreatorView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    def post(self, request):
        if request.user.is_creator:
            return Response({"detail": "You are already a creator."}, status=status.HTTP_400_BAD_REQUEST)
        request.user.role = User.Role.CREATOR
        request.user.save(update_fields=["role"])
        return Response(UserSerializer(request.user, context={"request": request}).data)


@extend_schema(summary="Blacklist the refresh token (logout)")
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = schemas.LogoutSerializer

    def post(self, request):
        refresh = request.data.get("refresh")
        if not refresh:
            return Response({"detail": "Missing refresh token."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            RefreshToken(refresh).blacklist()
        except TokenError:
            pass
        return Response(status=status.HTTP_205_RESET_CONTENT)


@extend_schema(summary="Health check")
class HealthView(APIView):
    permission_classes = [AllowAny]
    serializer_class = schemas.HealthSerializer
    authentication_classes = []

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
            db_ok = True
        except Exception:
            db_ok = False
        return Response({"status": "ok" if db_ok else "degraded", "database": db_ok})


@extend_schema(summary="Public runtime configuration for the SPA")
class ConfigView(APIView):
    permission_classes = [AllowAny]
    serializer_class = schemas.ConfigSerializer
    authentication_classes = []

    def get(self, request):
        return Response(
            {
                "google_client_id": settings.GOOGLE_CLIENT_ID,
                "google_enabled": bool(settings.GOOGLE_CLIENT_ID),
                "github_enabled": bool(settings.GITHUB_CLIENT_ID and settings.GITHUB_CLIENT_SECRET),
                "stripe_enabled": bool(settings.STRIPE_SECRET_KEY),
                "stripe_publishable_key": settings.STRIPE_PUBLISHABLE_KEY,
                "currency": settings.PAYMENT_CURRENCY,
                "payment_provider": active_payment_provider(),
            }
        )
