import boto3
from botocore.exceptions import ClientError, BotoCoreError
import os
from pathlib import Path
from typing import List
import uuid
import logging
from fastapi import UploadFile
from app.core.config import settings

logger = logging.getLogger(__name__)
LOCAL_UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads"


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

    def _save_locally(self, content: bytes, ticket_id: int, folder: str, unique_filename: str) -> str:
        target_dir = LOCAL_UPLOAD_ROOT / "tickets" / str(ticket_id) / folder
        target_dir.mkdir(parents=True, exist_ok=True)
        target_path = target_dir / unique_filename
        target_path.write_bytes(content)
        base_url = settings.API_URL.rstrip("/")
        if base_url.endswith("/api"):
            base_url = base_url[:-4]
        return f"{base_url}/uploads/tickets/{ticket_id}/{folder}/{unique_filename}"

    async def upload_files(self, files: List[UploadFile] | UploadFile, ticket_id: int, folder: str = 'new') -> List[str]:
        """
        Upload files to S3 bucket or fall back cleanly to local disk storage in dev mode.
        """
        uploaded_files = []
        files_list = files if isinstance(files, list) else [files]

        for file in files_list:
            if file and file.filename:
                try:
                    file_extension = os.path.splitext(file.filename)[1]
                    unique_filename = f"{uuid.uuid4()}{file_extension}"
                    s3_key = f"tickets/{ticket_id}/{folder}/{unique_filename}"
                    content = await file.read()

                    if self.use_local_fallback or not self.s3_client:
                        uploaded_files.append(self._save_locally(content, ticket_id, folder, unique_filename))
                    else:
                        try:
                            self.s3_client.put_object(
                                Bucket=self.bucket_name,
                                Key=s3_key,
                                Body=content,
                                ContentType=file.content_type
                            )
                            uploaded_files.append(f"https://{self.bucket_name}.s3.amazonaws.com/{s3_key}")
                        except (ClientError, BotoCoreError) as s3_err:
                            logger.warning(f"S3 upload failed ({s3_err}); falling back to local disk for {file.filename}")
                            uploaded_files.append(self._save_locally(content, ticket_id, folder, unique_filename))
                finally:
                    await file.seek(0)

        return uploaded_files


s3_service = S3Service()
