from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("bookings", views.BookingViewSet, basename="booking")

urlpatterns = [
    path("webhooks/stripe/", views.StripeWebhookView.as_view(), name="stripe-webhook"),
    path("creator/sessions/<uuid:session_id>/bookings/", views.SessionBookingsView.as_view(), name="session-bookings"),
] + router.urls
