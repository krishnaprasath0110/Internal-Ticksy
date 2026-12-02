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

    async def upload_files(self, files: List[UploadFile] | UploadFile, ticket_id: int, folder: str = 'new') -> List[str]:
        """
        Validate size/extension and upload files to S3 bucket or protected local storage.
        """
        uploaded_files = []
        files_list = [f for f in (files if isinstance(files, list) else [files]) if f and f.filename]
        if len(files_list) > MAX_FILES_PER_REQUEST:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Maximum {MAX_FILES_PER_REQUEST} files allowed per upload",
            )

        for file in files_list:
            try:
                file_extension = self._validate_file_meta(file.filename, folder)
                content = await file.read(MAX_FILE_BYTES + 1)
                if len(content) > MAX_FILE_BYTES:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"File '{file.filename}' exceeds 5MB limit",
                    )

                unique_filename = f"{uuid.uuid4()}{file_extension}"
                s3_key = f"tickets/{ticket_id}/{folder}/{unique_filename}"

                if self.use_local_fallback or not self.s3_client:
                    uploaded_files.append(self._save_locally(content, ticket_id, folder, unique_filename))
                else:
                    try:
                        self.s3_client.put_object(
                            Bucket=self.bucket_name,
                            Key=s3_key,
                            Body=content,
                            ContentType=file.content_type or "application/octet-stream",
                        )
                        base_url = settings.API_URL.rstrip("/")
                        if not base_url.endswith("/api"):
                            base_url = f"{base_url}/api"
                        uploaded_files.append(f"{base_url}/tickets/{ticket_id}/attachments/{folder}/{unique_filename}")
                    except (ClientError, BotoCoreError) as s3_err:
                        logger.warning(f"S3 upload failed ({s3_err}); falling back to local disk for {file.filename}")
                        uploaded_files.append(self._save_locally(content, ticket_id, folder, unique_filename))
            finally:
                await file.seek(0)

        return uploaded_files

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
