function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const TOC = [
  { id: 'doc-overview', label: 'Overview' },
  { id: 'doc-what', label: 'What Visora Does' },
  { id: 'doc-features', label: 'Key Features' },
  { id: 'doc-how', label: 'How It Works' },
  { id: 'doc-architecture', label: 'Architecture' },
  { id: 'doc-live', label: 'Live' },
  { id: 'doc-analyze', label: 'Analyze' },
  { id: 'doc-results', label: 'Results' },
  { id: 'doc-models', label: 'Models' },
  { id: 'doc-phone', label: 'Phone + WebRTC' },
  { id: 'doc-pipeline', label: 'Detection Pipeline' },
  { id: 'doc-tracking', label: 'Tracking' },
  { id: 'doc-counting', label: 'Counting' },
  { id: 'doc-zones', label: 'Zones' },
  { id: 'doc-alerts', label: 'Alerts' },
  { id: 'doc-analytics', label: 'Analytics' },
  { id: 'doc-navigation', label: 'Navigation' },
  { id: 'doc-frontend', label: 'Frontend' },
  { id: 'doc-backend', label: 'Backend' },
  { id: 'doc-stack', label: 'Tech Stack' },
  { id: 'doc-structure', label: 'Project Structure' },
  { id: 'doc-dev', label: 'Running the Project' },
  { id: 'doc-testing', label: 'Testing' },
  { id: 'doc-performance', label: 'Performance' },
  { id: 'doc-limits', label: 'Limitations' },
  { id: 'doc-usecases', label: 'Use Cases' },
  { id: 'doc-roadmap', label: 'Roadmap' },
]

export function AppDocs() {
  return (
    <div className="docs-page">
      <header className="docs-head">
        <span className="docs-kicker">Documentation</span>
        <h1>Visora AI</h1>
        <p className="docs-lead">
          A real-time computer-vision platform built on Ultralytics YOLO. Detect, track, count and
          monitor objects from phone cameras, PC cameras and uploaded images. This is the full
          technical and product reference.
        </p>
      </header>

      <nav className="docs-toc" aria-label="Documentation contents">
        {TOC.map((t) => (
          <button key={t.id} type="button" onClick={() => scrollToId(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <Section id="doc-overview" kicker="01" title="Visora AI Overview">
        <p className="docs-body-text">
          Visora AI is a real-time computer-vision platform. It uses YOLO-based object detection to
          detect, track, count and monitor objects from live camera feeds and images. Visora is
          designed as a computer-vision platform, not merely a single-model YOLO demo.
        </p>
        <List
          items={[
            'Smartphone camera over WebRTC',
            'PC camera',
            'Uploaded images',
            'Object detection, tracking, line counting, zones and alerts',
            'Detection history, analytics, captures and event timeline',
          ]}
        />
      </Section>

      <Section id="doc-what" kicker="02" title="What Visora AI Does">
        <p className="docs-body-text">
          Visora takes a live or still image and answers progressively harder questions:
        </p>
        <DocGrid>
          <DocCard title="Detection">
            <p>What objects are visible? YOLO returns bounding boxes, class names and confidence.</p>
          </DocCard>
          <DocCard title="Tracking">
            <p>Which detected object is the same object across nearby frames? Stable session-local IDs.</p>
          </DocCard>
          <DocCard title="Counting">
            <p>How many objects crossed a defined line? Directional IN/OUT counts.</p>
          </DocCard>
          <DocCard title="Zones">
            <p>Which objects are inside or outside a monitored area? Entry/exit events.</p>
          </DocCard>
          <DocCard title="Alerts">
            <p>Did an important event happen? Transient notifications during a live session.</p>
          </DocCard>
          <DocCard title="Results">
            <p>What happened during the session? History, analytics, captures and an event timeline.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-features" kicker="03" title="Key Features">
        <DocGrid>
          <DocCard title="Detection">
            <List
              items={[
                'Real-time YOLO object detection',
                'Confidence threshold control',
                'NMS threshold control',
                'YOLO model selection',
              ]}
            />
          </DocCard>
          <DocCard title="Sources">
            <List
              items={[
                'Phone camera over WebRTC (QR pairing)',
                'PC camera',
                'Image analysis (upload)',
              ]}
            />
          </DocCard>
          <DocCard title="Intelligence">
            <List
              items={[
                'Object tracking with short-term persistence',
                'Line-crossing counting (IN/OUT)',
                'Detection zones with entry/exit events',
                'Alert notifications',
              ]}
            />
          </DocCard>
          <DocCard title="Lifecycle">
            <List
              items={[
                'QR pairing and QR regeneration after expiry',
                'Start / Stop Camera',
                'End Session',
                'Detection FPS preference',
              ]}
            />
          </DocCard>
          <DocCard title="Results">
            <List
              items={[
                'Detection history',
                'Analytics and charts',
                'Captures (local download)',
                'Counting results and event timeline',
              ]}
            />
          </DocCard>
          <DocCard title="Workspaces">
            <List
              items={[
                'Live (phone / PC camera)',
                'Analyze (image only)',
                'Results, Models and Documentation',
              ]}
            />
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-how" kicker="04" title="How Visora Works">
        <p className="docs-body-text">
          One frame flows through detection once; tracking, counting, zones and alerts consume that
          same detection result rather than running extra YOLO inference per feature.
        </p>
        <Diagram>{`CAMERA / IMAGE
      │
      ▼
     FRAME
      │
      ▼
YOLO OBJECT DETECTION
      │
      ▼
DETECTION RESULTS
      │
 ┌────┴─────┬──────────┬──────────┐
 │ TRACKING │ COUNTING │  ZONES   │
 └──────────┴──────────┴──────────┘
      │
      ▼
   EVENTS
      │
      ▼
   ALERTS
      │
      ▼
RESULTS / ANALYTICS`}</Diagram>
      </Section>

      <Section id="doc-architecture" kicker="05" title="System Architecture">
        <DocGrid>
          <DocCard title="Frontend">
            <p>React + TypeScript + Vite single-page app. Owns the UI, detection loop, tracking, counting, zones, alerts, history and analytics.</p>
          </DocCard>
          <DocCard title="Backend">
            <p>FastAPI + Python. Hosts the YOLO model, exposes detection/health/model/session routes and relays WebRTC signaling.</p>
          </DocCard>
          <DocCard title="AI">
            <p>Ultralytics YOLO runs inference on the backend (CPU in this project). One active model at a time.</p>
          </DocCard>
          <DocCard title="Real-time phone communication">
            <p>WebRTC for peer-to-peer media plus a WebSocket signaling/session layer through the backend. Camera frames never reach the backend.</p>
          </DocCard>
          <DocCard title="Development exposure">
            <p>Cloudflare Quick Tunnel exposes the local Vite dev server over HTTPS so a physical phone can access the app and camera.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-live" kicker="06" title="Live Workspace">
        <p className="docs-body-text">
          Live is for real-time camera workflows. It has two sources and four modes.
        </p>
        <DocGrid>
          <DocCard title="Sources">
            <List items={['Phone Camera (WebRTC)', 'PC Camera']} />
            <p className="docs-note">Image Detection does not belong to Live; it lives in Analyze.</p>
          </DocCard>
          <DocCard title="Modes">
            <List items={['Detection', 'Tracking', 'Counting', 'Zones']} />
          </DocCard>
          <DocCard title="Controls">
            <List
              items={[
                'Start Camera / Stop Camera',
                'Capture and Fullscreen',
                'End Session',
                'Confidence, NMS and model',
                'Detection FPS',
              ]}
            />
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-analyze" kicker="07" title="Analyze Workspace">
        <p className="docs-body-text">
          Analyze is image-only. It never starts the camera, WebRTC, a QR pairing or the live
          detection loop.
        </p>
        <Diagram>{`Upload image
      │
      ▼
YOLO detection
      │
      ▼
Bounding boxes + object statistics
      │
      ▼
Original / Detected view  •  Download PNG  •  Export JSON`}</Diagram>
        <DocGrid>
          <DocCard title="Flow">
            <p>Drag-and-drop upload, preview, run detection, see bounding boxes, class names, confidence, object counts and inference time.</p>
          </DocCard>
          <DocCard title="Actions">
            <p>Toggle between Original and Detected, download the annotated PNG, and export detection results as JSON. All local — no server-side image storage.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-results" kicker="08" title="Results Workspace">
        <p className="docs-body-text">
          Results is the historical view. It is separate from live runtime state.
        </p>
        <Table
          head={['Tab', 'Shows']}
          rows={[
            ['Overview', 'KPIs, detection activity, class distribution, counting summary, recent events, last session'],
            ['History', 'Structured detection-frame feed'],
            ['Analytics', 'Object count, FPS, confidence, class distribution and session statistics'],
            ['Captures', 'Local capture gallery with view / download / delete'],
            ['Counting', 'IN/OUT/TOTAL/RATE and counting events'],
            ['Events', 'Historical timeline of zone, counting and system events'],
          ]}
        />
        <DocCard title="Live runtime vs historical results">
          <p className="docs-body-text">
            <strong>Live runtime:</strong> current session, current tracks, current counts, current
            zones and transient toasts. <strong>Historical results:</strong> completed sessions,
            detection history, counting results, historical events, captures and analytics. Live
            toasts are cleared when a session ends; historical events are retained in Results.
          </p>
        </DocCard>
      </Section>

      <Section id="doc-models" kicker="09" title="Models">
        <p className="docs-body-text">
          Only models actually installed on the backend are shown as available. One active model at a
          time; the active model is reported by the backend and used by <Code>/detect</Code>.
        </p>
        <DocGrid>
          <DocCard title="Active model">
            <p>YOLO11n is the default lightweight model. The Models workspace shows the active model and its ready/loading state.</p>
          </DocCard>
          <DocCard title="Switching">
            <p>Selecting a model loads and warms it up before it becomes active. If loading fails, the previous model stays active (safe fallback).</p>
          </DocCard>
          <DocCard title="Installed only">
            <p>No unavailable model files are listed. If only one model is installed, only that model is offered.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-phone" kicker="10" title="Phone Camera + WebRTC Workflow">
        <p className="docs-body-text">The full pairing and streaming lifecycle:</p>
        <Diagram>{`PC opens Phone Camera
      │  POST /phone/sessions  → session/pairing created
      ▼
QR displayed  →  phone scans QR (or enters pairing code)
      │
      ▼
Phone connects (one phone per session)
      │
      ▼
Start Camera  →  media becomes available
      │
      ▼
WebRTC stream established (peer-to-peer)
      │
      ▼
Detection begins on the PC`}</Diagram>
        <DocGrid>
          <DocCard title="Stop Camera">
            <p>Stops camera/media but keeps the pairing and session reusable.</p>
          </DocCard>
          <DocCard title="End Session">
            <p>Ends the pairing and session; a new connection and QR are required next time.</p>
          </DocCard>
          <DocCard title="QR expiry">
            <p>Sessions are short-lived. Use Generate New QR to invalidate the old session and create a fresh one.</p>
          </DocCard>
          <DocCard title="Navigation is not End Session">
            <p>Moving between application pages (Live → Results → Live) does not end the session; only the explicit End Session button does.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-pipeline" kicker="11" title="Detection Pipeline">
        <p className="docs-body-text">
          A frame is submitted to <Code>/detect</Code>, YOLO runs inference, and the backend returns
          structured detections that the frontend renders and analyzes.
        </p>
        <Diagram>{`Frame → POST /detect → YOLO inference → class + confidence + bounding box → display`}</Diagram>
        <DocGrid>
          <DocCard title="Confidence Threshold">
            <p>Minimum model confidence a detection must reach to be shown. Higher is stricter and keeps fewer boxes; lower surfaces more (and noisier) detections.</p>
          </DocCard>
          <DocCard title="NMS Threshold">
            <p>Controls overlap suppression via the YOLO IoU parameter. A lower value removes overlapping boxes more aggressively; a higher value keeps more of them.</p>
          </DocCard>
          <DocCard title="Response">
            <p>Detections include class id, name, confidence and bounding box, plus count, image dimensions and inference time.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-tracking" kicker="12" title="Object Tracking">
        <p className="docs-body-text">
          The tracker assigns session-local object IDs such as <Code>Person #12</Code> and keeps them
          stable across nearby frames.
        </p>
        <DocGrid>
          <DocCard title="How it matches">
            <p>Uses detection boxes, class consistency, normalized coordinates, position/distance matching, IoU where available, and short-term motion prediction.</p>
          </DocCard>
          <DocCard title="Grace period">
            <p>A temporarily lost track stays alive for a short time-based window (~2.5s) and can be re-associated when the object reappears nearby, keeping the same ID.</p>
          </DocCard>
          <DocCard title="Important limitation">
            <p>This is not person recognition and not long-term ReID. It maintains object continuity through short occlusions / brief detection loss only.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-counting" kicker="13" title="Line Crossing / Counting">
        <p className="docs-body-text">
          A horizontal counting line is placed over the live video. A tracked object's side relative
          to the line is compared each frame; an actual side change produces an IN or OUT event.
        </p>
        <DocGrid>
          <DocCard title="Configuration">
            <p>Line position, direction (IN/OUT), target class (all or a specific class) and enable/disable counting.</p>
          </DocCard>
          <DocCard title="Duplicate protection">
            <p>The same tracked object is counted only once per direction crossing, not on every frame while it stays on one side.</p>
          </DocCard>
          <DocCard title="Examples">
            <p>People entering/exiting a gate, products moving through production, packages crossing a processing point.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-zones" kicker="14" title="Detection Zones">
        <p className="docs-body-text">
          A monitored rectangular zone tracks objects inside it and records entry/exit events.
        </p>
        <DocGrid>
          <DocCard title="Zone settings">
            <p>Name, enabled/disabled, target class, and current objects inside, entered and exited.</p>
          </DocCard>
          <DocCard title="Editing">
            <p>Zones can be selected, repositioned and resized with corner handles over the live video.</p>
          </DocCard>
          <DocCard title="Use cases">
            <p>Restricted areas, production areas, loading areas and machine safety areas. Polygon support is a future enhancement.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-alerts" kicker="15" title="Alerts">
        <p className="docs-body-text">
          There are two alert layers:
        </p>
        <DocGrid>
          <DocCard title="Transient live alerts">
            <p>Visible as toasts only while a live session is active. Cleared when the session ends.</p>
          </DocCard>
          <DocCard title="Historical events">
            <p>Retained in Results (Events tab) as a persistent timeline.</p>
          </DocCard>
          <DocCard title="Implemented categories">
            <p>Zone entry, zone exit, line crossing, backend unavailable and model unavailable.</p>
          </DocCard>
        </DocGrid>
        <p className="docs-note">Alerts are local/in-app. SMS, WhatsApp, email and push notifications are not implemented.</p>
      </Section>

      <Section id="doc-analytics" kicker="16" title="Analytics and Results">
        <p className="docs-body-text">
          Results is built from real recorded application data (detection history and historical
          events).
        </p>
        <List
          items={[
            'Total objects, average FPS, average inference',
            'Most detected class, total counted, total alerts',
            'Sessions (derived from detection-history time gaps)',
            'Detection activity, object class distribution',
            'Confidence distribution and session statistics',
          ]}
        />
      </Section>

      <Section id="doc-navigation" kicker="17" title="Application Navigation">
        <p className="docs-body-text">The main routes are:</p>
        <Table
          head={['Route', 'Workspace']}
          rows={[
            ['/', 'Landing'],
            ['/app', 'Overview'],
            ['/app/live', 'Live'],
            ['/app/analyze', 'Analyze'],
            ['/app/results', 'Results'],
            ['/app/models', 'Models'],
            ['/app/docs', 'Documentation'],
            ['/phone/:id', 'Phone camera page (join a pairing)'],
          ]}
        />
        <p className="docs-body-text">
          The app uses the History API. Entering the application from the landing page pushes a real
          history entry, so the browser BACK button returns through the application history (e.g.
          <Code>/app/live → /app → /</Code>).
        </p>
      </Section>

      <Section id="doc-frontend" kicker="18" title="Frontend Architecture">
        <p className="docs-body-text">Major frontend responsibilities and modules:</p>
        <Table
          head={['Area', 'Modules']}
          rows={[
            ['Routing / shell', 'App, Root, Landing'],
            ['Overview', 'Overview'],
            ['Workspaces', 'LiveWorkspace, AnalyzeWorkspace, ResultsWorkspace, ModelsView'],
            ['Cameras', 'LiveCamera, PhoneCamera, PhonePage, ImageViewer'],
            ['Shared UI', 'ControlPanel, Viewport, BoxOverlay, ZoneEditor, DetectionStats, HistoryPanel, AnalyticsSection, CaptureGallery, ConnectionStatus, StatusPill, BrandMark'],
            ['Stores / state', 'alerts, toasts, history, sessions, api, palette'],
            ['Intelligence', 'liveIntelligence, zoneEditing, analytics, useDetectionLoop, webrtc'],
          ]}
        />
        <p className="docs-note">
          Key boundary: <Code>api.ts</Code> is the only module that calls the backend; the rest of
          the app consumes its typed responses.
        </p>
      </Section>

      <Section id="doc-backend" kicker="19" title="Backend Architecture">
        <p className="docs-body-text">
          FastAPI exposes health, model, session and detection routes and wraps the YOLO model in a
          detector service.
        </p>
        <Table
          head={['Component', 'Responsibility']}
          rows={[
            ['detector service', 'Lazy-loads and runs the YOLO model, returns structured detections'],
            ['model service', 'Active model state, safe model switching and warm-up'],
            ['phone session service', 'Session creation, short codes, one-phone claim and cleanup'],
            ['API routes', '/health, /detect, /model, /phone/* (REST + WebSocket signaling)'],
            ['schemas', 'Request/response models for detection, model and phone'],
            ['storage', 'Analytics / history store'],
          ]}
        />
      </Section>

      <Section id="doc-stack" kicker="20" title="Technology Stack">
        <Table
          head={['Layer', 'Technology', 'Purpose']}
          rows={[
            ['Frontend', 'React', 'UI framework'],
            ['Frontend', 'TypeScript', 'Typed frontend'],
            ['Frontend', 'Vite', 'Dev server + build'],
            ['Frontend', 'CSS', 'Hand-written dark theme'],
            ['Backend', 'Python', 'Backend language'],
            ['Backend', 'FastAPI', 'API framework'],
            ['AI', 'Ultralytics YOLO', 'Object detection'],
            ['AI', 'PyTorch (CPU)', 'Model runtime'],
            ['Real-time', 'WebRTC', 'Phone → PC media'],
            ['Real-time', 'WebSocket signaling', 'Session + SDP/ICE relay'],
            ['Dev', 'Cloudflare Quick Tunnel', 'HTTPS exposure for a physical phone'],
            ['Testing', 'pytest', 'Backend tests'],
            ['Testing', 'Vitest', 'Frontend unit tests'],
          ]}
        />
      </Section>

      <Section id="doc-structure" kicker="21" title="Project Structure">
        <Diagram>{`project/
├── backend/                  # FastAPI application
│   ├── app/
│   │   ├── main.py           # app entry point
│   │   ├── core/config.py    # model, conf, nms, device, session settings
│   │   ├── api/routes/       # health, detect, model, history, phone (+WS)
│   │   ├── schemas/          # detection, model, phone models
│   │   ├── services/         # detector, models, phone_session
│   │   └── storage/history.py
│   ├── tests/                # test_detect, test_model, test_phone
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/                 # React + Vite + TypeScript SPA
│   └── src/
│       ├── App.tsx, Root.tsx, Landing.tsx
│       ├── Overview.tsx, LiveWorkspace.tsx, AnalyzeWorkspace.tsx
│       ├── ResultsWorkspace.tsx, ModelsView.tsx, PhonePage.tsx
│       ├── PhoneCamera.tsx, LiveCamera.tsx, ImageViewer.tsx
│       ├── Viewport.tsx, BoxOverlay.tsx, ZoneEditor.tsx
│       ├── liveIntelligence.ts, analytics.ts, sessions.ts
│       ├── alerts.ts, toasts.ts, history.ts, api.ts, webrtc.ts
│       └── __tests__/         # vitest unit tests
├── scripts/                  # dev orchestration (dev.js, dev-all.sh, ...)
├── package.json              # dev:all / dev:stop / dev:status
└── README.md`}</Diagram>
      </Section>

      <Section id="doc-dev" kicker="22" title="Development / Running the Project">
        <p className="docs-body-text">Process orchestration from the repository root:</p>
        <CodeBlock>{`npm run dev:all       # start frontend + backend + tunnel
npm run dev:stop      # stop all dev processes
npm run dev:status    # show process status`}</CodeBlock>
        <p className="docs-body-text">Frontend and backend individually:</p>
        <CodeBlock>{`# backend (run from backend/)
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000

# frontend (run from frontend/)
npm run dev            # Vite dev server on 5173 (proxies /detect, /health, /phone)
VITE_PUBLIC_URL=https://<tunnel> npm run dev   # for a physical phone`}</CodeBlock>
        <p className="docs-body-text">
          For a physical phone, expose the frontend over HTTPS (Cloudflare Quick Tunnel) so the
          browser allows camera access, and set <Code>VITE_PUBLIC_URL</Code> so the QR encodes a
          reachable origin.
        </p>
      </Section>

      <Section id="doc-testing" kicker="23" title="Testing">
        <p className="docs-body-text">Frontend (Vitest, run from <Code>frontend/</Code>):</p>
        <CodeBlock>{`npm test      # vitest run
npm run lint  # oxlint
npm run build # tsc -b && vite build`}</CodeBlock>
        <p className="docs-body-text">Backend (pytest, run from <Code>backend/</Code>):</p>
        <CodeBlock>{`.venv/bin/python -m pytest tests -q`}</CodeBlock>
        <p className="docs-body-text">
          Current validation: <strong>58 frontend unit tests</strong> and <strong>54 backend tests</strong> passing,
          plus clean lint and a successful production build. Automated tests cover detection, the
          tracking/counting/zone/alerts logic, analytics, session derivation, transient-vs-historical
          state separation, overlay gating and phone-session signaling.
        </p>
        <p className="docs-note">
          Automated testing differs from real-device validation. Camera, WebRTC, QR pairing and the
          physical phone flow require manual browser/phone testing over HTTPS.
        </p>
      </Section>

      <Section id="doc-performance" kicker="24" title="Performance">
        <DocGrid>
          <DocCard title="One inference per frame">
            <p>A single YOLO result per processed frame; tracking, counting, zones and alerts reuse it rather than running extra /detect calls.</p>
          </DocCard>
          <DocCard title="Detection loop / backpressure">
            <p>The loop skips work when the previous request is still in flight and uses the latest-frame strategy to avoid queuing.</p>
          </DocCard>
          <DocCard title="Lightweight client logic">
            <p>Tracking, counting and zone math are lightweight client-side calculations in normalized coordinates.</p>
          </DocCard>
          <DocCard title="Model reuse">
            <p>The model is loaded once per process and warmed up, so inference reuses the loaded weights.</p>
          </DocCard>
          <DocCard title="Honest expectation">
            <p>Inference time depends on the backend CPU/device/environment. This project targets CPU with a lightweight model.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-limits" kicker="25" title="Current Limitations">
        <List
          items={[
            'Tracking is not long-term person ReID; it only bridges short occlusions / brief detection loss.',
            'Alerts are local/in-app only (no SMS, email, WhatsApp or push).',
            'Zone geometry is rectangular; polygons are not yet implemented.',
            'Historical event storage is capped in-memory/local (a bounded recent window).',
            'Sessions are derived from detection-history time gaps; a session with events but no detection frames is not counted as a session.',
            'Performance depends on the backend CPU/environment.',
          ]}
        />
      </Section>

      <Section id="doc-usecases" kicker="26" title="Practical Use Cases">
        <p className="docs-note">Potential applications; not currently deployed commercial systems.</p>
        <DocGrid>
          <DocCard title="Factory">
            <p>Product counting, packaging-line counting and production monitoring.</p>
          </DocCard>
          <DocCard title="Entrance / security">
            <p>People IN/OUT counting, restricted-zone monitoring and entry/exit alerts.</p>
          </DocCard>
          <DocCard title="Warehouse">
            <p>Package/object counting and loading-area monitoring.</p>
          </DocCard>
          <DocCard title="Retail">
            <p>People counting and area monitoring.</p>
          </DocCard>
          <DocCard title="Education / demonstration">
            <p>A computer-vision learning platform and a platform for object-detection experiments.</p>
          </DocCard>
        </DocGrid>
      </Section>

      <Section id="doc-roadmap" kicker="27" title="Future Roadmap">
        <p className="docs-note">Planned ideas, not implemented features.</p>
        <List
          items={[
            'Long-term object ReID',
            'Polygon zones',
            'Persistent database',
            'Authenticated users',
            'Cloud deployment',
            'Email / SMS / push alerts',
            'Multi-camera management',
            'Custom model training',
            'GPU inference',
            'Production monitoring dashboard',
          ]}
        />
      </Section>
    </div>
  )
}

function Section({
  id,
  kicker,
  title,
  children,
}: {
  id: string
  kicker: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className="docs-section">
      <div className="docs-section-head">
        <span className="docs-kicker">{kicker}</span>
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  )
}

function DocGrid({ children }: { children: React.ReactNode }) {
  return <div className="docs-grid">{children}</div>
}

function DocCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="docs-card">
      <h3>{title}</h3>
      {children}
    </div>
  )
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="docs-list">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="docs-table-wrap">
      <table className="docs-table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="docs-inline-code">{children}</code>
}

function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <pre className="docs-code-block">
      <code>{children}</code>
    </pre>
  )
}

function Diagram({ children }: { children: string }) {
  return (
    <pre className="docs-diagram" aria-hidden="true">
      {children}
    </pre>
  )
}
