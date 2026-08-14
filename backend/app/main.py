import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import detect, health, history, model, phone
from app.services.detector import get_detector


def _warmup_model() -> None:
    """Load + warm the YOLO model once at startup. Runs in a background thread so
    the app accepts connections immediately; /health reports 'loading' until ready."""
    try:
        get_detector().load()
    except Exception:
        # Leave state as loading/not-ready; uvicorn logs the traceback and /health
        # keeps reporting the actual state rather than pretending to be ready.
        import logging

        logging.getLogger("uvicorn.error").exception("YOLO model warm-up failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    threading.Thread(
        target=_warmup_model,
        name="model-warmup",
        daemon=True,
    ).start()
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="YOLO Project", version="0.1.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(detect.router)
    app.include_router(model.router)
    app.include_router(history.router)
    app.include_router(phone.router)
    return app


app = create_app()