# YOLO Project - Backend

FastAPI application wrapping Ultralytics YOLO for object detection.

## Planned Endpoints

- `GET  /health` - service status
- `POST /detect` - detect objects in an uploaded image
- `GET  /history` - past detections / analytics

## Dependencies

See `requirements.txt`. Installation is deferred (heavy ML dependencies).

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```