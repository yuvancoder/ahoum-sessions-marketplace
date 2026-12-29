from django.contrib import admin

from .models import Session


@admin.register(Session)
class SessionAdmin(admin.ModelAdmin):
    list_display = ["title", "creator", "category", "price", "starts_at", "capacity", "status"]
    list_filter = ["status", "category", "is_online"]
    search_fields = ["title", "description", "creator__email"]
    autocomplete_fields = ["creator"]
    date_hierarchy = "starts_at"
