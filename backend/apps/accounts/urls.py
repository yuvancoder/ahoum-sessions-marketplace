from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView, TokenVerifyView

from . import views

urlpatterns = [
    path("google/", views.GoogleLoginView.as_view(), name="auth-google"),
    path("github/", views.GitHubAuthorizeView.as_view(), name="auth-github"),
    path("github/callback/", views.GitHubCallbackView.as_view(), name="auth-github-callback"),
    path("refresh/", TokenRefreshView.as_view(), name="auth-refresh"),
    path("verify/", TokenVerifyView.as_view(), name="auth-verify"),
    path("logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("me/", views.MeView.as_view(), name="auth-me"),
    path("become-creator/", views.BecomeCreatorView.as_view(), name="auth-become-creator"),
]
