import { BrandMark } from './BrandMark'
import {
  BoundingFragments,
  DepthRings,
  DetectionVisual,
  ParticleField,
  TelemetryVisual,
  WireframeSphere,
} from './HeroVisuals'
import './App.css'
import './visora.css'

interface LandingProps {
  onEnter: () => void
}

function scrollTo(id: string) {
  const el = document.getElementById(id)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const NAV = [
  { label: 'Platform', target: 'platform' },
  { label: 'Capabilities', target: 'capabilities' },
  { label: 'Technology', target: 'technology' },
  { label: 'How It Works', target: 'how-it-works' },
  { label: 'Documentation', target: 'documentation' },
]

export default function Landing({ onEnter }: LandingProps) {
  return (
    <div className="landing">
      {/* ---------- Header ---------- */}
      <header className="lnd-header">
        <div className="lnd-brand">
          <span className="lnd-brand-mark" aria-hidden="true">
            <BrandMark size={26} />
          </span>
          <span className="lnd-brand-text">
            <strong>VISORA AI</strong>
            <small>Real-time AI object detection</small>
          </span>
        </div>
        <nav className="lnd-nav" aria-label="Landing navigation">
          {NAV.map((n) => (
            <button key={n.target} type="button" onClick={() => scrollTo(n.target)}>
              {n.label}
            </button>
          ))}
        </nav>
      </header>

      {/* ---------- Hero ---------- */}
      <section className="lnd-hero" id="top">
        <div className="hero-backdrop" aria-hidden="true">
          <div className="hero-glow" />
          <div className="grid-floor" />
        </div>

        {/* central 3D field behind the title */}
        <div className="hero-stage" aria-hidden="true">
          <DepthRings />
          <WireframeSphere />
          <ParticleField />
          <BoundingFragments />
        </div>

        {/* left vision-telemetry composition */}
        <aside className="hero-side hero-side-left">
          <TelemetryVisual />
        </aside>

        {/* right detection composition */}
        <aside className="hero-side hero-side-right">
          <DetectionVisual />
        </aside>

        {/* centered content */}
        <div className="hero-center">
          <div className="hero-wordmark">
            <span>VISORA AI</span>
          </div>
          <h1 className="hero-title">
            <span className="hero-title-line">REAL-TIME AI OBJECT</span>
            <span className="hero-title-line hero-accent">DETECTION &amp;</span>
            <span className="hero-title-line hero-accent">COMPUTER VISION</span>
          </h1>
          <p className="hero-sub">
            See, detect and understand the world with real-time AI-powered computer vision.
          </p>
          <div className="hero-cta">
            <button className="btn btn-primary btn-lg" onClick={onEnter}>
              START DETECTING
            </button>
            <button className="btn btn-ghost btn-lg" onClick={() => scrollTo('what')}>
              EXPLORE VISORA
            </button>
          </div>
          <div className="hero-meta">
            <span>YOLO Powered</span>
            <span>Real-Time Inference</span>
            <span>Computer Vision</span>
          </div>
        </div>

        {/* transition into the next section */}
        <div className="hero-transition" aria-hidden="true" />
      </section>

      {/* ---------- What Visora does ---------- */}
      <section className="lnd-section" id="what">
        <SectionHeading
          kicker="Overview"
          title="WHAT VISORA DOES"
          sub="A production-grade computer-vision workspace that turns any camera into a real-time AI sensor."
        />
        <p className="lnd-what-lead">
          Visora streams live video, runs YOLO object detection frame by frame, and renders
          bounding boxes, class labels and confidence scores directly on the viewport. It keeps
          detection smooth, adjusts to your hardware, and turns every frame into structured,
          analyzable data.
        </p>
      </section>

      {/* ---------- Core capabilities ---------- */}
      <section className="lnd-section" id="capabilities">
        <SectionHeading
          kicker="Capabilities"
          title="CORE CAPABILITIES"
          sub="A focused, production-grade object-detection workspace."
        />
        <div className="lnd-features">
          <Feature title="REAL-TIME DETECTION" icon="scan" body="Detect objects live using YOLO." />
          <Feature title="OBJECT COUNTING" icon="chart" body="Count detected objects by class." />
          <Feature
            title="CONFIDENCE ANALYSIS"
            icon="activity"
            body="Control detection sensitivity with confidence threshold."
          />
          <Feature
            title="OVERLAP FILTERING"
            icon="layers"
            body="Control overlapping bounding-box suppression with NMS threshold."
          />
          <Feature title="MULTI-CAMERA VISION" icon="camera" body="Use PC and phone cameras." />
          <Feature
            title="DETECTION ANALYTICS"
            icon="radar"
            body="Review FPS, inference time, object counts and history."
          />
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="lnd-section" id="how-it-works">
        <SectionHeading kicker="Process" title="HOW IT WORKS" sub="From source to insight in five steps." />
        <div className="lnd-steps">
          <Step n="01" title="CONNECT" body="Connect a phone camera, PC camera or upload an image." />
          <Step n="02" title="CAPTURE" body="Visora receives the image or live video." />
          <Step n="03" title="DETECT" body="YOLO analyzes the frame." />
          <Step n="04" title="VISUALIZE" body="Bounding boxes, labels and confidence appear." />
          <Step n="05" title="ANALYZE" body="Review statistics and detection history." />
        </div>
      </section>

      {/* ---------- Technology ---------- */}
      <section className="lnd-section" id="technology">
        <SectionHeading kicker="Stack" title="TECHNOLOGY" sub="A lean, real-time computer-vision stack." />
        <div className="lnd-tech">
          <TechBlock icon="scan" title="YOLO" body="Real-time object detection" accent />
          <TechBlock icon="signal" title="WebRTC" body="Remote phone-camera transport" />
          <TechBlock icon="cpu" title="FastAPI" body="Inference backend" />
          <TechBlock icon="layers" title="Visora AI" body="Unified computer-vision workspace" />
        </div>
      </section>

      {/* ---------- Input sources ---------- */}
      <section className="lnd-section" id="platform">
        <SectionHeading
          kicker="Platform"
          title="INPUT SOURCES"
          sub="Bring vision to Visora from anywhere — live or still."
        />
        <div className="lnd-cards">
          <SourceCard
            icon="phone"
            title="PHONE CAMERA"
            desc="Turn your smartphone into a wireless real-time vision sensor."
          />
          <SourceCard
            icon="pc"
            title="PC CAMERA"
            desc="Analyze live video directly from your computer camera."
          />
          <SourceCard
            icon="image"
            title="IMAGE DETECTION"
            desc="Upload an image and detect objects instantly."
          />
        </div>
      </section>

      {/* ---------- Documentation ---------- */}
      <section className="lnd-section" id="documentation">
        <SectionHeading
          kicker="Docs"
          title="DOCUMENTATION"
          sub="Everything you need to understand how Visora AI works."
        />
        <div className="lnd-doc-grid">
          <DocCard n="01" title="LIVE DETECTION" body="Run real-time YOLO object detection from connected cameras." />
          <DocCard n="02" title="PHONE CAMERA" body="Connect a smartphone over WebRTC and use it as a remote vision sensor." />
          <DocCard n="03" title="IMAGE DETECTION" body="Upload images and analyze detected objects with bounding boxes and confidence." />
          <DocCard n="04" title="DETECTION CONTROLS" body="Adjust Confidence and NMS thresholds and choose the active YOLO model." />
          <DocCard n="05" title="RESULTS &amp; HISTORY" body="Review detections, object counts, inference metrics and session history." />
          <DocCard n="06" title="CAMERA &amp; SESSION FLOW" body="Understand pairing, camera start/stop, session lifecycle and reconnect behavior." />
        </div>

        <div className="lnd-getting-started">
          <h3>GETTING STARTED</h3>
          <ol className="lnd-gs-steps">
            <li><b>01</b> Open Visora</li>
            <li><b>02</b> Choose Phone Camera, PC Camera or Image Detection</li>
            <li><b>03</b> Start detection</li>
            <li><b>04</b> Tune Confidence / NMS when needed</li>
            <li><b>05</b> Review detections and metrics</li>
          </ol>
        </div>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="lnd-final">
        <h2>Turn any camera into intelligent vision.</h2>
        <button className="btn btn-primary btn-lg" onClick={onEnter}>
          START DETECTING
        </button>
      </section>

      {/* ---------- Footer ---------- */}
      <footer className="lnd-footer">
        <div className="lnd-footer-brand">
          <span className="lnd-brand-mark" aria-hidden="true">
            <BrandMark size={22} />
          </span>
          <span>
            <strong>Visora AI</strong>
            <small>Real-time AI object detection</small>
          </span>
        </div>
        <div className="lnd-footer-cols">
          <FooterCol title="Product">
            <FooterLink label="Live Detection" onClick={onEnter} />
            <FooterLink label="Image Detection" onClick={onEnter} />
            <FooterLink label="PC Camera" onClick={onEnter} />
            <FooterLink label="Phone Camera" onClick={onEnter} />
          </FooterCol>
          <FooterCol title="Technology">
            <FooterLink label="Results" onClick={onEnter} />
            <FooterLink label="Models" onClick={onEnter} />
          </FooterCol>
          <FooterCol title="Resources">
            <FooterLink label="Documentation" onClick={() => scrollTo('documentation')} />
          </FooterCol>
          <FooterCol title="Company">
            <span className="lnd-footer-muted">Visora AI &mdash; Version 1</span>
          </FooterCol>
        </div>
        <p className="lnd-footer-bottom">
          Powered by Ultralytics YOLO &middot; FastAPI backend &middot; WebRTC &copy; Visora AI
        </p>
      </footer>
    </div>
  )
}

function SectionHeading({ kicker, title, sub }: { kicker: string; title: string; sub: string }) {
  return (
    <div className="lnd-section-head">
      <span className="lnd-kicker">{kicker}</span>
      <h2>{title}</h2>
      <p>{sub}</p>
    </div>
  )
}

const ICONS: Record<string, React.ReactNode> = {
  camera: <IconCamera />,
  image: <IconImage />,
  pc: <IconPc />,
  phone: <IconPhone />,
  scan: <IconScan />,
  chart: <IconChart />,
  activity: <IconActivity />,
  layers: <IconLayers />,
  radar: <IconRadar />,
  cpu: <IconCpu />,
  signal: <IconSignal />,
}

function SourceCard({ icon, title, desc }: { icon: string; title: string; desc: string }) {
  return (
    <div className="lnd-card">
      <div className="lnd-card-icon">{ICONS[icon]}</div>
      <span className="lnd-card-corner" />
      <h3>{title}</h3>
      <p>{desc}</p>
    </div>
  )
}

function Feature({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="lnd-feature">
      <div className="lnd-feature-icon">{ICONS[icon]}</div>
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  )
}

function DocCard({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <div className="lnd-doc-card">
      <span className="lnd-doc-num">{n}</span>
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  )
}

function Step({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <div className="lnd-step">
      <span className="lnd-step-num">{n}</span>
      <span className="lnd-step-line" aria-hidden="true" />
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  )
}

function TechBlock({ icon, title, body, accent }: { icon: string; title: string; body: string; accent?: boolean }) {
  return (
    <div className={`lnd-tech-block${accent ? ' accent' : ''}`}>
      <div className="lnd-tech-icon">{ICONS[icon]}</div>
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  )
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="lnd-footer-col">
      <h4>{title}</h4>
      {children}
    </div>
  )
}

function FooterLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="lnd-footer-link" onClick={onClick}>
      {label}
    </button>
  )
}

// ---- Inline icon set (no external deps, consistent stroke style) ----
const s = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function IconCamera() {
  return (
    <svg {...s}>
      <path d="M4 8h2l1.5-2h9L18 8h2a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.5" r="3" />
    </svg>
  )
}
function IconImage() {
  return (
    <svg {...s}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9" r="1.6" />
      <path d="m4 18 5-5 3 3 4-4 4 4" />
    </svg>
  )
}
function IconPc() {
  return (
    <svg {...s}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M9 20h6M12 16v4" />
    </svg>
  )
}
function IconPhone() {
  return (
    <svg {...s}>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
      <circle cx="12" cy="6" r="1" />
    </svg>
  )
}
function IconScan() {
  return (
    <svg {...s}>
      <path d="M4 8V6a2 2 0 0 1 2-2h2M14 4h2a2 2 0 0 1 2 2v2M20 14v2a2 2 0 0 1-2 2h-2M10 20H8a2 2 0 0 1-2-2v-2" />
      <path d="M12 8v3M9 11h6" />
    </svg>
  )
}
function IconChart() {
  return (
    <svg {...s}>
      <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
    </svg>
  )
}
function IconActivity() {
  return (
    <svg {...s}>
      <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
    </svg>
  )
}
function IconLayers() {
  return (
    <svg {...s}>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </svg>
  )
}
function IconRadar() {
  return (
    <svg {...s}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 4v8l6 3" />
    </svg>
  )
}
function IconCpu() {
  return (
    <svg {...s}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="10" y="10" width="4" height="4" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </svg>
  )
}
function IconSignal() {
  return (
    <svg {...s}>
      <path d="M5 14v3M10 10v7M15 6v11M20 3v14" />
    </svg>
  )
}
