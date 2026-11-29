import shutil
import uuid
from pathlib import Path
from typing import Tuple
from app.core.config import settings

class FileStorageService:
    def __init__(self):
        self.root = settings.storage_path
        self.uploads = self.root / "uploads"
        self.previews = self.root / "previews"
        self.crops = self.root / "crops"

    def save_upload(self, file_content: bytes, original_filename: str) -> Tuple[str, str, int]:
        """
        Saves uploaded file content to disk.
        Returns: (document_id, relative_storage_path, file_size)
        """
        doc_id = str(uuid.uuid4())
        extension = Path(original_filename).suffix.lower() or ".pdf"
        filename = f"{doc_id}{extension}"
        target_path = self.uploads / filename

        with open(target_path, "wb") as f:
            f.write(file_content)

        file_size = len(file_content)
        relative_path = str(target_path.relative_to(self.root.parent))
        return doc_id, str(target_path), file_size

    def get_file_path(self, storage_path: str) -> Path:
        p = Path(storage_path)
        if not p.is_absolute():
            p = self.root.parent / p
        return p

    def delete_document_files(self, doc_id: str, storage_path: str):
        # Delete upload
        p = self.get_file_path(storage_path)
        if p.exists():
            p.unlink(missing_ok=True)
            
        # Delete any previews
        for preview_file in self.previews.glob(f"{doc_id}_*.png"):
            preview_file.unlink(missing_ok=True)
            
        # Delete any crops
        for crop_file in self.crops.glob(f"{doc_id}_*.png"):
            crop_file.unlink(missing_ok=True)

storage_service = FileStorageService()
