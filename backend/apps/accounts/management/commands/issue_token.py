"""
Print a JWT pair for a user (demo/testing convenience, e.g. inside Swagger or curl).

Example:
  docker compose exec backend python manage.py issue_token demo@ahoum.dev
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User


class Command(BaseCommand):
    help = "Print access/refresh JWTs for a user email (creates the user if missing)."

    def add_arguments(self, parser):
        parser.add_argument("email")
        parser.add_argument("--role", choices=["user", "creator"], default=None)

    def handle(self, *args, **options):
        if not settings.DEBUG:
            self.stderr.write(self.style.WARNING("DJANGO_DEBUG is off: use only for local demos."))
        email = options["email"].lower()
        user, created = User.objects.get_or_create(email=email, defaults={"name": email.split("@")[0]})
        if options["role"]:
            user.role = options["role"]
            user.save(update_fields=["role"])
        if created:
            self.stdout.write(f"Created user {email} (role={user.role})")
        refresh = RefreshToken.for_user(user)
        self.stdout.write(f"ACCESS={refresh.access_token}")
        self.stdout.write(f"REFRESH={refresh}")
