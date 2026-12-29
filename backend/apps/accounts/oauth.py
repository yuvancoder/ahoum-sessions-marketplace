"""OAuth integrations: Google (ID token) and GitHub (authorization code flow)."""
import logging

import requests
from django.conf import settings
from django.core import signing
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

from .models import User

logger = logging.getLogger("apps.accounts.oauth")

GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_API = "https://api.github.com"
STATE_SALT = "oauth-state"


class OAuthError(Exception):
    """Raised when an OAuth exchange fails. Message is safe to show to the user."""


# ---------------------------------------------------------------------------
# Google
# ---------------------------------------------------------------------------
def verify_google_credential(credential: str) -> dict:
    if not settings.GOOGLE_CLIENT_ID:
        raise OAuthError("Google login is not configured on the server.")
    try:
        info = id_token.verify_oauth2_token(credential, google_requests.Request(), settings.GOOGLE_CLIENT_ID)
    except ValueError as exc:
        logger.warning("Google token verification failed: %s", exc)
        raise OAuthError("Google sign-in failed. Please try again.") from exc
    if not info.get("email_verified", False):
        raise OAuthError("Your Google email address is not verified.")
    return info


def get_or_create_google_user(info: dict) -> User:
    user, created = User.objects.get_or_create(
        email=info["email"].lower(),
        defaults={"name": info.get("name", ""), "oauth_provider": User.Provider.GOOGLE},
    )
    changed = False
    if not user.name and info.get("name"):
        user.name = info["name"]
        changed = True
    if created:
        user.oauth_provider = User.Provider.GOOGLE
        changed = True
    if changed:
        user.save(update_fields=["name", "oauth_provider"])
    return user


# ---------------------------------------------------------------------------
# GitHub
# ---------------------------------------------------------------------------
def github_callback_url() -> str:
    return f"{settings.BACKEND_PUBLIC_URL}/api/auth/github/callback/"


def build_github_authorize_url(redirect_to: str | None = None) -> str:
    if not settings.GITHUB_CLIENT_ID or not settings.GITHUB_CLIENT_SECRET:
        raise OAuthError("GitHub login is not configured on the server.")
    state = signing.dumps({"next": redirect_to or ""}, salt=STATE_SALT)
    params = {
        "client_id": settings.GITHUB_CLIENT_ID,
        "redirect_uri": github_callback_url(),
        "scope": "read:user user:email",
        "state": state,
        "allow_signup": "true",
    }
    return requests.Request("GET", GITHUB_AUTHORIZE_URL, params=params).prepare().url


def read_github_state(state: str) -> str:
    try:
        data = signing.loads(state, salt=STATE_SALT, max_age=900)
    except signing.BadSignature as exc:
        raise OAuthError("The sign-in request expired or is invalid. Please try again.") from exc
    return data.get("next") or ""


def exchange_github_code(code: str) -> str:
    resp = requests.post(
        GITHUB_TOKEN_URL,
        data={
            "client_id": settings.GITHUB_CLIENT_ID,
            "client_secret": settings.GITHUB_CLIENT_SECRET,
            "code": code,
            "redirect_uri": github_callback_url(),
        },
        headers={"Accept": "application/json"},
        timeout=15,
    )
    payload = resp.json() if resp.ok else {}
    token = payload.get("access_token")
    if not token:
        logger.warning("GitHub token exchange failed: %s", payload.get("error_description") or resp.text[:200])
        raise OAuthError("GitHub sign-in failed. Please try again.")
    return token


def fetch_github_user(token: str) -> dict:
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}
    profile = requests.get(f"{GITHUB_API}/user", headers=headers, timeout=15).json()
    email = profile.get("email")
    if not email:
        emails = requests.get(f"{GITHUB_API}/user/emails", headers=headers, timeout=15).json()
        if isinstance(emails, list):
            primary = next((e for e in emails if e.get("primary") and e.get("verified")), None)
            email = primary["email"] if primary else None
    if not email:
        raise OAuthError("Your GitHub account has no verified email address.")
    return {
        "email": email.lower(),
        "name": profile.get("name") or profile.get("login") or "",
        "avatar": profile.get("avatar_url") or "",
        "id": profile.get("id"),
    }


def get_or_create_github_user(profile: dict) -> User:
    user, created = User.objects.get_or_create(
        email=profile["email"],
        defaults={"name": profile["name"], "oauth_provider": User.Provider.GITHUB},
    )
    changed = False
    if not user.name and profile["name"]:
        user.name = profile["name"]
        changed = True
    if created:
        user.oauth_provider = User.Provider.GITHUB
        changed = True
    if changed:
        user.save(update_fields=["name", "oauth_provider"])
    return user
