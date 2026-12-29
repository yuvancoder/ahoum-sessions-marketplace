"""
Ensure the media bucket exists on the S3-compatible store (MinIO) and is publicly readable
so uploaded avatars/covers can be served through the reverse proxy.
Runs automatically from entrypoint.sh.
"""
import logging
import time

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError, EndpointConnectionError
from django.conf import settings
from django.core.management.base import BaseCommand

logger = logging.getLogger("apps.accounts.storage")


class Command(BaseCommand):
    help = "Create the media bucket in MinIO/S3 if it does not exist."

    def handle(self, *args, **options):
        client = boto3.client(
            "s3",
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            config=Config(s3={"addressing_style": "path"}),
        )
        bucket = settings.AWS_STORAGE_BUCKET_NAME

        for attempt in range(30):
            try:
                client.head_bucket(Bucket=bucket)
                self.stdout.write(f"Bucket '{bucket}' already exists.")
                break
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code", "")
                if code in {"404", "NoSuchBucket", "NotFound"}:
                    break
                if code in {"403", "Forbidden"}:
                    self.stderr.write(f"Access denied for bucket '{bucket}'.")
                    return
                logger.warning("head_bucket error: %s", exc)
            except EndpointConnectionError:
                pass
            time.sleep(1)

        try:
            client.create_bucket(Bucket=bucket)
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") not in {"BucketAlreadyOwnedByYou", "BucketAlreadyExists"}:
                raise

        # Public read for media files (served via Nginx -> MinIO)
        try:
            client.put_bucket_policy(
                Bucket=bucket,
                Policy=(
                    '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":"*","Action":["s3:GetObject"],'
                    f'"Resource":["arn:aws:s3:::{bucket}/*"]}}]}}'
                ),
            )
        except ClientError as exc:
            logger.warning("Could not set public policy: %s", exc)
        self.stdout.write(self.style.SUCCESS(f"Bucket '{bucket}' created."))
