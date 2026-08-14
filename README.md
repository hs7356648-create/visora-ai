# VISORA AI

[![CI](https://github.com/hs7356648-create/visora-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/hs7356648-create/visora-ai/actions/workflows/ci.yml)

**Real-time AI object detection and computer-vision analytics platform.**

Visora AI is a web application that uses Ultralytics YOLO to detect, track, count and monitor
objects from live camera feeds and uploaded images. It pairs a React + TypeScript frontend with a
FastAPI backend, and supports a phone camera over WebRTC.

---

## Demo

Real screenshots captured from the running application (YOLO detections on the standard demo scene):

![Landing page](docs/images/landing.png)

*Landing page*

![Live detection](docs/images/live-detection.png)

*Live workspace with real YOLO bounding boxes and status badges*

![Tracking & counting](docs/images/tracking-counting.png)

*Object tracking IDs and the counting line over the live video*

![Zones & alerts](docs/images/zones-alerts.png)

*A configured detection zone with entry/exit monitoring*

![Results overview](docs/images/results-overview.png)

*Results Overview with KPIs from a real recorded session*

![Documentation](docs/images/documentation.png)

*In-app technical/product documentation*

### Core Workflow

```
Detection → Tracking → Counting → Zones → Alerts → Results
```

---

## 1. Overview

Visora AI is a computer-vision platform, not just a single-model demo. It takes a live or still
image and answers progressively harder questions:

- **Detection** — What objects are visible?
- **Tracking** — Which detected object is the same object across nearby frames?
- **Counting** — How many objects crossed a defined line?
- **Zones** — Which objects are inside/outside a monitored area?
- **Alerts** — Did an important event happen?
- **Results** — What happened during the session?

## 2. Key Features

- Real-time YOLO object detection (phone camera, PC camera, images)
- Confidence and NMS threshold control
- YOLO model selection and safe model switching
- Object tracking with short-term track persistence
- Line-crossing counting (IN / OUT) with duplicate-crossing protection
- Detection zones with entry/exit events
- Alert notifications (transient live toasts + persistent history)
- Detection history, analytics, captures, counting results and an event timeline
- QR phone pairing with regenerate-on-expiry, Start/Stop Camera, End Session

## 3. Architecture

```
Frontend (React + TypeScript + Vite)
        ↕  /detect, /health, /model, /phone (REST + WebSocket)
FastAPI (Python)
        ↕
YOLO detector (Ultralytics YOLO)
```

For the phone camera, media flows peer-to-peer over WebRTC; the backend only relays signaling and
never sees camera frames.

```
Camera / Image
      ↓
YOLO Detection
      ↓
Detection Results
      ↓
Tracking / Counting / Zones
      ↓
Events & Alerts
      ↓
Results & Analytics
```

Tracking, counting, zones and alerts consume the **same** detection result — a single YOLO inference
per processed frame, not one per feature.

## 4. How It Works

A frame is submitted to `/detect`, YOLO runs inference, and the backend returns structured detections
(class, confidence, bounding box). The frontend renders boxes and runs the lightweight intelligence
layer (tracking, counting, zones, alerts) locally.

## 5. Live Detection

The **Live** workspace is for real-time camera workflows. Sources: **Phone Camera** and **PC
Camera**. Modes: **Detection**, **Tracking**, **Counting** and **Zones**. It includes Start/Stop
Camera, Capture, Fullscreen, End Session, confidence, NMS, model and detection-FPS controls.

## 6. Tracking

The tracker assigns session-local IDs such as `Person #12` and keeps them stable across nearby
frames using detection boxes, class consistency, normalized coordinates, position/distance matching,
IoU and short-term motion prediction. A temporarily lost track stays alive for a short grace window
(~2.5s) and can re-associate when the object reappears. **This is not person recognition or long-term
ReID** — it bridges short occlusions only.

## 7. Counting

A horizontal counting line is placed over the live video. A tracked object's side relative to the
line is compared each frame; an actual side change produces an IN or OUT event. The same object is
counted once per direction crossing (no repeated counts while it stays on one side). Configure line
position, direction, target class and enable/disable.

## 8. Detection Zones

A monitored rectangular zone tracks objects inside it and records entry/exit events. Configure name,
enabled/disabled and target class, and reposition/resize the zone over the live video. Useful for
restricted areas, production areas, loading areas and machine safety areas.

## 9. Alerts

Two layers exist: **transient live toasts** (cleared when a session ends) and **historical events**
(retained in Results). Implemented categories: zone entry, zone exit, line crossing, backend
unavailable and model unavailable. Alerts are local/in-app only — no SMS, email, WhatsApp or push.

## 10. Image Analysis

The **Analyze** workspace is image-only. Drag-and-drop an image, run YOLO detection, view bounding
boxes and statistics, toggle Original/Detected, download the annotated PNG and export JSON. Analyze
never starts the camera, WebRTC, a QR pairing or the live loop.

## 11. Results & Analytics

The **Results** workspace shows history, analytics, captures, counting and events, built from real
recorded data: total objects, average FPS/inference, most-detected class, total counted, alerts,
sessions, detection activity, class distribution, confidence distribution and session statistics.

## 12. Phone Camera + WebRTC

```
PC opens Phone Camera → session/pairing created → QR displayed
→ phone scans QR → phone connects → Start Camera
→ WebRTC stream established → detection begins on the PC
```

- **Stop Camera** stops media but keeps the pairing reusable.
- **End Session** ends the pairing; a new QR is required next time.
- **QR expiry** — use Generate New QR to create a fresh session.
- Navigating between application pages does **not** end the session.

## 13. Technology Stack

| Layer       | Technology              | Purpose                            |
|-------------|-------------------------|------------------------------------|
| Frontend    | React                   | UI framework                       |
| Frontend    | TypeScript              | Typed frontend                     |
| Frontend    | Vite                    | Dev server + build                 |
| Frontend    | CSS                     | Hand-written dark theme            |
| Backend     | Python / FastAPI        | API framework                      |
| AI          | Ultralytics YOLO        | Object detection                   |
| AI          | PyTorch (CPU)           | Model runtime                      |
| Real-time   | WebRTC + WebSocket      | Phone media + signaling            |
| Dev         | Cloudflare Quick Tunnel | HTTPS exposure for a physical phone|
| Testing     | pytest, Vitest          | Backend + frontend tests           |

## 14. Project Structure

```
project/
├── backend/                 # FastAPI application
│   ├── app/
│   │   ├── main.py          # entry point
│   │   ├── core/config.py
│   │   ├── api/routes/      # health, detect, model, history, phone
│   │   ├── schemas/
│   │   ├── services/        # detector, model service, phone session
│   │   └── storage/history.py
│   ├── tests/               # pytest
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/                # React + Vite + TypeScript SPA
│   └── src/
│       ├── App.tsx, Root.tsx, Landing.tsx
│       ├── Overview.tsx, LiveWorkspace.tsx, AnalyzeWorkspace.tsx
│       ├── ResultsWorkspace.tsx, ModelsView.tsx, PhonePage.tsx
│       ├── PhoneCamera.tsx, LiveCamera.tsx, ImageViewer.tsx
│       ├── Viewport.tsx, BoxOverlay.tsx, ZoneEditor.tsx
│       ├── liveIntelligence.ts, analytics.ts, sessions.ts
│       ├── alerts.ts, toasts.ts, history.ts, api.ts, webrtc.ts
│       └── __tests__/       # Vitest unit tests
├── scripts/                 # dev orchestration
├── package.json             # dev:all / dev:stop / dev:status
└── README.md
```

## 15. Installation

Prerequisites: Node.js (>= 20), Python 3.11+ (with a virtual environment), and an Ultralytics-compatible
environment (CPU is supported).

```bash
# Frontend
cd frontend
npm install

# Backend
cd ../backend
python3 -m venv .venv
# then install pip inside the venv and:
.venv/bin/pip install -r requirements.txt -r requirements-dev.txt
```

> The YOLO model (`yolo11n.pt`) is **not** committed to the repository. It downloads automatically
> into `backend/` on the first `/detect` call, or you can place it there manually.

## 16. Running Locally

```bash
# From the repository root — start frontend + backend together
npm run dev:all

# Stop everything
npm run dev:stop

# Show process status
npm run dev:status
```

Individually:

```bash
# Backend (run from ./backend)
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000

# Frontend (run from ./frontend)
npm run dev          # Vite on 5173, proxies /detect, /health, /phone
```

Open http://localhost:5173 and the backend docs at http://127.0.0.1:8000/docs.

## 17. Phone Camera Development Workflow

A physical phone needs a **secure context** to access the camera. Use a temporary Cloudflare Quick
Tunnel to expose the Vite dev server over HTTPS:

```bash
npm run dev:all        # prints a temporary https://<YOUR-CLOUDFLARE-URL>
```

Open the app at that URL on the PC, open **Phone Camera**, scan the QR with your phone, grant camera
permission and tap **Start Camera**. The tunnel URL is temporary and changes each run — it is not the
production application URL.

## 18. Testing

```bash
# Frontend (run from ./frontend)
npm test          # Vitest
npm run lint      # oxlint
npm run build     # tsc -b && vite build

# Backend (run from ./backend)
.venv/bin/python -m pytest tests -q
```

Current validation: **58 frontend unit tests** and **54 backend tests** passing, plus clean lint and a
successful production build. Automated tests differ from real-device validation — the camera, WebRTC,
QR pairing and physical phone flow require manual browser/phone testing over HTTPS.

## 19. Performance

- A single YOLO inference per processed frame; tracking/counting/zones/alerts reuse it.
- Detection loop with backpressure and latest-frame strategy (no unbounded queues).
- Lightweight client-side intelligence in normalized coordinates.
- Model is loaded once per process and warmed up.
- Inference time depends on the backend CPU/device/environment.

## 20. Limitations

- Tracking is not long-term person ReID; it only bridges short occlusions.
- Alerts are local/in-app only.
- Zone geometry is rectangular (polygons are a future enhancement).
- Historical event storage is a bounded recent window.
- Sessions are derived from detection-history time gaps.
- Performance depends on the backend CPU/environment.

## 21. Practical Use Cases

Potential applications (not currently deployed commercial systems):

- **Factory** — product/packaging-line counting, production monitoring
- **Entrance / security** — people IN/OUT counting, restricted-zone monitoring, entry/exit alerts
- **Warehouse** — package/object counting, loading-area monitoring
- **Retail** — people counting, area monitoring
- **Education** — a computer-vision learning platform and experiment platform

## 22. Future Roadmap

Long-term object ReID, polygon zones, persistent database, authenticated users, cloud deployment,
email/SMS/push alerts, multi-camera management, custom model training, GPU inference, and a
production monitoring dashboard. These are planned ideas, not implemented features.

## 23. License

This project is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**.

The project depends on Ultralytics YOLO, which is also AGPL-3.0 licensed. PyTorch is BSD-3, FastAPI
is MIT and React is MIT. Their licenses apply to those respective components; this repository's
license covers the code in this repository. See `LICENSE` and the upstream project licenses for
details.

## Security

- Never commit secrets, tokens or credentials.
- Use a local `.env` for environment-specific values (see `.env.example` for placeholders).
- Development tunnels are temporary and are not the production URL.
- A production deployment should use proper authenticated infrastructure.
