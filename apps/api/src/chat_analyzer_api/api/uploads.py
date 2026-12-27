from __future__ import annotations

import tempfile
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

from fastapi import HTTPException, UploadFile, status


@asynccontextmanager
async def managed_upload_temp_file(upload_file: UploadFile, max_size_bytes: int) -> AsyncIterator[tuple[str, int]]:
    current_size = 0
    # The inner file must close before cleanup on Windows, even on cancellation.
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "upload.json"
        with path.open("wb") as tmp:
            while chunk := await upload_file.read(1024 * 1024):
                current_size += len(chunk)
                if current_size > max_size_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="File exceeds upload limit"
                    )
                tmp.write(chunk)
        if current_size == 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty")
        yield str(path), current_size
