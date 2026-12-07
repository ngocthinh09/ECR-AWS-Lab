import logging
from contextlib import asynccontextmanager
from io import BytesIO
from threading import Lock
from typing import Annotated

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel
from rapidocr import EngineType, ModelType, OCRVersion, RapidOCR

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 16_000_000
IMAGE_FORMATS = ("JPEG", "PNG", "WEBP")
logger = logging.getLogger(__name__)


class Line(BaseModel):
    text: str
    score: float
    box: list[tuple[float, float]]


class OcrResult(BaseModel):
    width: int
    height: int
    elapsed_ms: int
    lines: list[Line]


def load_engine() -> RapidOCR:
    return RapidOCR(
        params={
            "Rec.ocr_version": OCRVersion.PPOCRV6,
            "Rec.model_type": ModelType.MEDIUM,
            "Rec.lang_type": "en",
            "Rec.engine_type": EngineType.ONNXRUNTIME,
        }
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.engine = load_engine()
    app.state.engine_lock = Lock()
    yield


app = FastAPI(title="OCR Lab API", lifespan=lifespan)


@app.get("/healthz")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/v1/ocr/predict", response_model=OcrResult)
def predict(request: Request, file: Annotated[UploadFile, File()]) -> OcrResult:
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "The image exceeds the 10 MB limit.")

    try:
        with Image.open(BytesIO(data)) as source:
            if source.format not in IMAGE_FORMATS:
                raise HTTPException(415, "Choose a JPG, PNG, or WebP image.")
            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise HTTPException(413, "The image exceeds the 16 megapixel limit.")
            if getattr(source, "is_animated", False):
                raise HTTPException(415, "Choose one still image at a time.")
            image = ImageOps.exif_transpose(source).convert("RGB")
    except Image.DecompressionBombError as exc:
        raise HTTPException(413, "The image exceeds the 16 megapixel limit.") from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(422, "Could not read the image. Try a different file.") from exc

    try:
        with request.app.state.engine_lock:
            result = request.app.state.engine(image)
    except Exception as exc:
        logger.exception("OCR inference failed")
        raise HTTPException(500, "Could not extract text from the image. Try again.") from exc

    lines = []
    if result.boxes is not None and result.txts and result.scores:
        lines = [
            Line(text=text, score=round(float(score), 4), box=box.tolist())
            for box, text, score in zip(result.boxes, result.txts, result.scores, strict=True)
        ]

    return OcrResult(
        width=image.width,
        height=image.height,
        elapsed_ms=round((result.elapse or 0) * 1000),
        lines=lines,
    )
