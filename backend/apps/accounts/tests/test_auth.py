import io
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User

TEST_STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}


def png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (200, 120, 60)).save(buf, format="PNG")
    return buf.getvalue()


def auth_client(user):
    client = APIClient()
    token = RefreshToken.for_user(user).access_token
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return client


@override_settings(STORAGES=TEST_STORAGES, MEDIA_ROOT=tempfile.mkdtemp())
class AuthTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("user@example.com", name="U")
        self.creator = User.objects.create_user("creator@example.com", role=User.Role.CREATOR)

    def test_me_requires_authentication(self):
        res = APIClient().get(reverse("auth-me"))
        self.assertEqual(res.status_code, 401)

    def test_me_returns_profile(self):
        res = auth_client(self.user).get(reverse("auth-me"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["email"], "user@example.com")
        self.assertFalse(res.data["is_creator"])

    def test_update_profile_with_avatar(self):
        avatar = SimpleUploadedFile("a.png", png_bytes(), content_type="image/png")
        res = auth_client(self.user).patch(reverse("auth-me"), {"name": "New Name", "bio": "hello", "avatar": avatar},
                                           format="multipart")
        self.assertEqual(res.status_code, 200, res.data)
        self.user.refresh_from_db()
        self.assertEqual(self.user.name, "New Name")
        self.assertTrue(self.user.avatar_url)

    def test_avatar_size_limit(self):
        with override_settings(MAX_UPLOAD_MB=0):
            avatar = SimpleUploadedFile("a.png", png_bytes(), content_type="image/png")
            res = auth_client(self.user).patch(reverse("auth-me"), {"avatar": avatar}, format="multipart")
        self.assertEqual(res.status_code, 400)

    def test_role_cannot_be_escalated_via_profile(self):
        res = auth_client(self.user).patch(reverse("auth-me"), {"role": "creator"})
        self.assertEqual(res.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, User.Role.USER)

    def test_become_creator(self):
        client = auth_client(self.user)
        res = client.post(reverse("auth-become-creator"))
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["is_creator"])

    def test_logout_blacklists_refresh(self):
        client = auth_client(self.user)
        refresh = str(RefreshToken.for_user(self.user))
        res = client.post(reverse("auth-logout"), {"refresh": refresh}, format="json")
        self.assertEqual(res.status_code, 205)
        res = APIClient().post(reverse("auth-refresh"), {"refresh": refresh}, format="json")
        self.assertEqual(res.status_code, 401)

    @override_settings(GOOGLE_CLIENT_ID="")
    def test_google_login_unconfigured(self):
        res = APIClient().post(reverse("auth-google"), {"credential": "x"}, format="json")
        self.assertEqual(res.status_code, 401)

    def test_google_login_rejects_invalid_token(self):
        with override_settings(GOOGLE_CLIENT_ID="dummy.apps.googleusercontent.com"):
            res = APIClient().post(reverse("auth-google"), {"credential": "invalid"}, format="json")
        self.assertEqual(res.status_code, 401)

    def test_github_authorize_url(self):
        with override_settings(GITHUB_CLIENT_ID="cid", GITHUB_CLIENT_SECRET="secret"):
            res = APIClient().get(reverse("auth-github"))
        self.assertEqual(res.status_code, 200)
        self.assertIn("github.com/login/oauth/authorize", res.data["authorize_url"])
        self.assertIn("state=", res.data["authorize_url"])

    def test_config_is_public(self):
        res = APIClient().get(reverse("config"))
        self.assertEqual(res.status_code, 200)
        self.assertIn("github_enabled", res.data)
        self.assertNotIn("github_client_secret", res.data)

    def test_health(self):
        self.assertEqual(APIClient().get(reverse("health")).status_code, 200)
