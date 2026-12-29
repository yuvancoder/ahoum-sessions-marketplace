from django.contrib import admin

from .models import Booking


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "session", "status", "amount_paid", "created_at"]
    list_filter = ["status", "created_at"]
    search_fields = ["user__email", "user__name", "session__title"]
    autocomplete_fields = ["user", "session"]
    readonly_fields = ["stripe_checkout_session_id", "created_at", "updated_at"]
