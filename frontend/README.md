# YOLO Project - Frontend

Modern web frontend for the YOLO object-detection backend. React 19 + Vite +
TypeScript.

## Features

- Image upload (click to browse) and drag-and-drop
- Detect button with loading spinner
- Annotated image with per-class bounding boxes and confidence labels
- Detected-object table (class, object count, max confidence)
- Inference time and object count stats
- Backend health indicator (polls `GET /health`)
- Clear/reset button and friendly error messages
- Responsive dark UI

## Setup

```bash
cd frontend
npm install
```

## Run (development)

Start the backend first (see `../README.md`), then:

```bash
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/health` and `/detect`
to the FastAPI backend on `http://127.0.0.1:8000`.

## Checks

```bash
npm run lint   # oxlint
npm run build  # tsc -b && vite build
```

## Production build

```bash
npm run build
npm run preview
```
