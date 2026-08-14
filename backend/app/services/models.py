from pathlib import Path

# Canonical registry of logical YOLO model names -> weight filenames.
#
# This is the ONLY source of model names the backend accepts. The backend never
# constructs a filesystem path from client input; it only ever looks up a logical
# name in this registry and uses the mapped filename (a basename, resolved against
# the backend working directory). Only entries whose weight file actually exists on
# disk are considered "available".
MODEL_REGISTRY: dict[str, str] = {
    "yolo11n": "yolo11n.pt",
    "yolo11s": "yolo11s.pt",
    "yolo11m": "yolo11m.pt",
    "yolo11l": "yolo11l.pt",
    "yolo11x": "yolo11x.pt",
}


def _model_dir() -> Path:
    # Models are resolved relative to the process working directory (the backend/ dir).
    return Path.cwd()


def available_models() -> dict[str, str]:
    """Return {logical_name: filename} for models whose weight file exists on disk."""
    directory = _model_dir()
    return {
        name: filename
        for name, filename in MODEL_REGISTRY.items()
        if (directory / filename).is_file()
    }


def resolve_model(name: str) -> str | None:
    """Map a logical model name to its safe filename, or None if the name is unknown
    or its weight file is not present. Never returns an arbitrary path."""
    filename = MODEL_REGISTRY.get(name)
    if filename is None:
        return None
    if not (_model_dir() / filename).is_file():
        return None
    return filename
