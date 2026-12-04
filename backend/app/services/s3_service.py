import boto3
from botocore.exceptions import ClientError, BotoCoreError
import os
from pathlib import Path
from typing import List
import uuid
import logging
from fastapi import UploadFile, HTTPException, status
from app.core.config import settings

logger = logging.getLogger(__name__)
LOCAL_UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads"

MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB per file
MAX_FILES_PER_REQUEST = 5
ALLOWED_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp",
    ".pdf", ".txt", ".csv", ".doc", ".docx",
    ".xls", ".xlsx", ".ppt", ".pptx", ".zip",
}
ALLOWED_FOLDERS = {"new", "thread"}


class S3Service:
    def __init__(self):
        self.bucket_name = settings.AWS_S3_BUCKET
        self.use_local_fallback = (
            not settings.AWS_ACCESS_KEY_ID
            or settings.AWS_ACCESS_KEY_ID.startswith("dev_mock")
        )
        self.s3_client = None
        if not self.use_local_fallback:
            self.s3_client = boto3.client(
                's3',
                aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
                aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
                region_name=settings.AWS_REGION
            )

    def _validate_file_meta(self, filename: str, folder: str) -> str:
        if folder not in ALLOWED_FOLDERS:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid upload folder")
        ext = os.path.splitext(filename or "")[1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File type '{ext or 'unknown'}' is not allowed",
            )
        return ext

    def _save_locally(self, content: bytes, ticket_id: int, folder: str, unique_filename: str) -> str:
        target_dir = LOCAL_UPLOAD_ROOT / "tickets" / str(ticket_id) / folder
        target_dir.mkdir(parents=True, exist_ok=True)
        target_path = target_dir / unique_filename
        target_path.write_bytes(content)
        base_url = settings.API_URL.rstrip("/")
        if not base_url.endswith("/api"):
            base_url = f"{base_url}/api"
        return f"{base_url}/tickets/{ticket_id}/attachments/{folder}/{unique_filename}"

    def _store_bytes(
        self,
        content: bytes,
        filename: str,
        content_type: str | None,
        ticket_id: int,
        folder: str,
    ) -> str:
        """Persist validated attachment bytes to S3 or local storage and return its API URL."""
        file_extension = self._validate_file_meta(filename, folder)
        unique_filename = f"{uuid.uuid4()}{file_extension}"
        s3_key = f"tickets/{ticket_id}/{folder}/{unique_filename}"

        if self.use_local_fallback or not self.s3_client:
            return self._save_locally(content, ticket_id, folder, unique_filename)
        try:
            self.s3_client.put_object(
                Bucket=self.bucket_name,
                Key=s3_key,
                Body=content,
                ContentType=content_type or "application/octet-stream",
            )
            base_url = settings.API_URL.rstrip("/")
            if not base_url.endswith("/api"):
                base_url = f"{base_url}/api"
            return f"{base_url}/tickets/{ticket_id}/attachments/{folder}/{unique_filename}"
        except (ClientError, BotoCoreError) as s3_err:
            logger.warning(f"S3 upload failed ({s3_err}); falling back to local disk for {filename}")
            return self._save_locally(content, ticket_id, folder, unique_filename)

    def upload_raw_bytes(
        self,
        raw_files: List[tuple],
        ticket_id: int,
        folder: str = "new",
    ) -> List[str]:
        """Save raw (filename, bytes, content_type) attachments (e.g. from email), skipping invalid/oversized items."""
        uploaded_files: List[str] = []
        for item in (raw_files or [])[:MAX_FILES_PER_REQUEST]:
            filename, content, content_type = item
            if not filename or not content:
                continue
            if len(content) > MAX_FILE_BYTES:
                logger.warning(f"Skipping email attachment '{filename}': exceeds 5MB limit")
                continue
            try:
                uploaded_files.append(self._store_bytes(content, filename, content_type, ticket_id, folder))
            except HTTPException as exc:
                logger.warning(f"Skipping email attachment '{filename}': {exc.detail}")
        return uploaded_files

    async def read_and_validate_files(
        self,
        files: List[UploadFile] | UploadFile,
        folder: str = 'new',
    ) -> List[tuple]:
        """Validate count/extension/size and read UploadFile bytes before DB writes."""
        files_list = [f for f in (files if isinstance(files, list) else [files]) if f and f.filename]
        if len(files_list) > MAX_FILES_PER_REQUEST:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Maximum {MAX_FILES_PER_REQUEST} files allowed per upload",
            )
        validated: List[tuple] = []
        for file in files_list:
            try:
                self._validate_file_meta(file.filename, folder)
                content = await file.read(MAX_FILE_BYTES + 1)
                if len(content) > MAX_FILE_BYTES:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"File '{file.filename}' exceeds 5MB limit",
                    )
                validated.append((file.filename, content, file.content_type))
            finally:
                await file.seek(0)
        return validated

    def upload_validated_files(
        self,
        validated_files: List[tuple],
        ticket_id: int,
        folder: str = 'new',
    ) -> List[str]:
        """Persist pre-validated (filename, bytes, content_type) tuples to S3 or local storage."""
        return [
            self._store_bytes(content, filename, content_type, ticket_id, folder)
            for filename, content, content_type in (validated_files or [])
        ]

    async def upload_files(self, files: List[UploadFile] | UploadFile, ticket_id: int, folder: str = 'new') -> List[str]:
        """
        Validate size/extension and upload files to S3 bucket or protected local storage.
        """
        validated = await self.read_and_validate_files(files, folder)
        return self.upload_validated_files(validated, ticket_id, folder)

    def get_file_bytes(self, ticket_id: int, folder: str, filename: str) -> bytes | None:
        """Retrieve attachment bytes from local storage or private S3, validating path safety."""
        if folder not in ALLOWED_FOLDERS:
            return None
        safe_name = os.path.basename(filename or "")
        if not safe_name or safe_name != filename or ".." in filename:
            return None
        target_path = (LOCAL_UPLOAD_ROOT / "tickets" / str(ticket_id) / folder / safe_name).resolve()
        root_resolved = LOCAL_UPLOAD_ROOT.resolve()
        if not str(target_path).startswith(str(root_resolved)):
            return None
        if target_path.is_file():
            return target_path.read_bytes()
        if not self.use_local_fallback and self.s3_client:
            try:
                s3_key = f"tickets/{ticket_id}/{folder}/{safe_name}"
                obj = self.s3_client.get_object(Bucket=self.bucket_name, Key=s3_key)
                return obj["Body"].read()
            except (ClientError, BotoCoreError):
                return None
        return None


s3_service = S3Service()
