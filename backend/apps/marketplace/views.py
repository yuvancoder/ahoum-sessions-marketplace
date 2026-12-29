from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, DateTimeField, DecimalField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts import schemas as account_schemas
from apps.accounts.permissions import IsCreatorOrReadOnly, IsSessionOwnerOrReadOnly

from .models import Category, Session
from .serializers import SessionDetailSerializer, SessionListSerializer, SessionWriteSerializer

REVENUE_FIELD = DecimalField(max_digits=12, decimal_places=2)
ALLOWED_ORDERING = {"starts_at", "-starts_at", "price", "-price", "created_at", "-created_at"}


def ends_at_expression(prefix: str = ""):
    """SQL equivalent of Session.ends_at (starts_at + duration_minutes).

    `prefix` is the relation path when used from another model, e.g. "session__".
    """
    return ExpressionWrapper(
        F(f"{prefix}starts_at") + F(f"{prefix}duration_minutes") * timedelta(minutes=1),
        output_field=DateTimeField(),
    )


def with_stats(queryset):
    """Annotate end time, confirmed-booking count and revenue in a single query."""
    return queryset.annotate(computed_ends_at=ends_at_expression()).annotate(
        total_bookings=Count("bookings", filter=Q(bookings__status="confirmed"), distinct=True),
        total_revenue=Coalesce(
            Sum("bookings__amount_paid", filter=Q(bookings__status="confirmed")),
            Decimal("0"),
            output_field=REVENUE_FIELD,
        ),
    )


@extend_schema_view(
    list=extend_schema(summary="Public catalog of sessions"),
    create=extend_schema(summary="Create a session (creators only)"),
    retrieve=extend_schema(summary="Session detail"),
    update=extend_schema(summary="Update own session (owner only)"),
    destroy=extend_schema(summary="Cancel own session (soft delete)"),
)
class SessionViewSet(viewsets.ModelViewSet):
    """
    Public read; write operations restricted to creators who own the session.

    List query params:
      ?category=meditation  ?search=yoga  ?time=upcoming|past|all  ?mine=1  ?online=1
      ?ordering=starts_at|-starts_at|price|-price|created_at|-created_at
    """

    permission_classes = [IsCreatorOrReadOnly, IsSessionOwnerOrReadOnly]
    lookup_field = "id"

    def get_queryset(self):
        user = self.request.user
        params = self.request.query_params
        qs = with_stats(Session.objects.select_related("creator"))

        mine = params.get("mine") in {"1", "true"} and user.is_authenticated
        if mine:
            qs = qs.filter(creator=user)
        elif not (user.is_authenticated and user.is_staff):
            qs = qs.filter(status=Session.Status.PUBLISHED)

        category = params.get("category")
        if category:
            qs = qs.filter(category=category)

        search = params.get("search")
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(description__icontains=search))

        time_filter = params.get("time", "upcoming")
        if time_filter == "upcoming":
            qs = qs.filter(computed_ends_at__gte=timezone.now())
        elif time_filter == "past":
            qs = qs.filter(computed_ends_at__lt=timezone.now())

        if params.get("online") in {"1", "true"}:
            qs = qs.filter(is_online=True)

        ordering = params.get("ordering")
        return qs.order_by(ordering if ordering in ALLOWED_ORDERING else "starts_at")

    def get_serializer_class(self):
        if self.action in {"create", "update", "partial_update"}:
            return SessionWriteSerializer
        if self.action == "retrieve":
            return SessionDetailSerializer
        # The creator's own list (?mine=1) includes booking counts and revenue
        if self.action == "list" and self.request.query_params.get("mine") in {"1", "true"}:
            return SessionDetailSerializer
        return SessionListSerializer

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "request": self.request}

    def perform_create(self, serializer):
        serializer.save(creator=self.request.user)

    def perform_destroy(self, instance):
        # Soft-cancel so existing bookings keep a valid reference
        instance.status = Session.Status.CANCELLED
        instance.save(update_fields=["status", "updated_at"])


class CategoryListView(APIView):
    permission_classes = [AllowAny]
    serializer_class = account_schemas.CategorySerializer

    @extend_schema(summary="List session categories with counts")
    def get(self, request):
        counts = dict(
            Session.objects.filter(status=Session.Status.PUBLISHED)
            .values("category")
            .annotate(n=Count("id"))
            .values_list("category", "n")
        )
        return Response([{"value": v, "label": label, "count": counts.get(v, 0)} for v, label in Category.choices])


class CreatorOverviewView(APIView):
    """Aggregated stats for the creator dashboard."""

    serializer_class = account_schemas.CreatorStatsSerializer

    @extend_schema(summary="Creator dashboard overview (creators only)")
    def get(self, request):
        from apps.bookings.models import Booking
        from apps.bookings.serializers import CreatorBookingSerializer

        if not request.user.is_creator:
            return Response(
                {"detail": "Only creators can access this.", "errors": {}}, status=status.HTTP_403_FORBIDDEN
            )

        now = timezone.now()
        sessions = Session.objects.filter(creator=request.user)
        confirmed = Booking.objects.filter(session__creator=request.user, status=Booking.Status.CONFIRMED)
        revenue = confirmed.aggregate(
            total=Coalesce(Sum("amount_paid"), Decimal("0"), output_field=REVENUE_FIELD)
        )["total"]
        recent = confirmed.select_related("user", "session").order_by("-created_at")[:10]

        return Response(
            {
                "stats": {
                    "total_sessions": sessions.count(),
                    "upcoming_sessions": sessions.filter(status=Session.Status.PUBLISHED, starts_at__gte=now).count(),
                    "total_bookings": confirmed.count(),
                    "upcoming_bookings": confirmed.filter(session__starts_at__gte=now).count(),
                    "unique_attendees": confirmed.values("user").distinct().count(),
                    "revenue": revenue,
                },
                "recent_bookings": CreatorBookingSerializer(recent, many=True).data,
            }
        )
