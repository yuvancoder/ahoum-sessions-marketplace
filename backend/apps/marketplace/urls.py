from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("sessions", views.SessionViewSet, basename="session")

urlpatterns = [
    path("categories/", views.CategoryListView.as_view(), name="categories"),
    path("creator/overview/", views.CreatorOverviewView.as_view(), name="creator-overview"),
] + router.urls
