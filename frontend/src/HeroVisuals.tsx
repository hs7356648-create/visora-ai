import type { CSSProperties } from 'react'

const MERIDIANS = Array.from({ length: 6 }, (_, i) => (360 / 6) * i)
const LATITUDES = [30, 90, 150]

const PARTICLES = Array.from({ length: 26 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  top: `${(i * 53) % 100}%`,
  size: 1 + ((i * 7) % 3),
  delay: `${(i * 0.37) % 4}s`,
  dur: `${7 + ((i * 13) % 9)}s`,
}))

const DET_FACES = [
  'translateZ(33px)',
  'translateZ(-33px)',
  'rotateY(90deg) translateZ(33px)',
  'rotateY(-90deg) translateZ(33px)',
  'rotateX(90deg) translateZ(33px)',
  'rotateX(-90deg) translateZ(33px)',
]

export function WireframeSphere() {
  return (
    <div className="sphere" aria-hidden="true">
      <span className="sphere-axis" />
      {MERIDIANS.map((a) => (
        <span
          key={`m-${a}`}
          className="sphere-ring"
          style={{ transform: `rotateY(${a}deg)` } as CSSProperties}
        />
      ))}
      {LATITUDES.map((lat) => (
        <span
          key={`l-${lat}`}
          className="sphere-ring"
          style={{ transform: `rotateX(${lat}deg)` } as CSSProperties}
        />
      ))}
      <span className="sphere-node" />
    </div>
  )
}

export function DepthRings() {
  return (
    <div className="depth-rings" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="depth-ring" />
      ))}
    </div>
  )
}

export function ParticleField() {
  return (
    <div className="particle-field" aria-hidden="true">
      {PARTICLES.map((p, i) => (
        <span
          key={i}
          className="particle"
          style={{
            left: p.left,
            top: p.top,
            width: p.size,
            height: p.size,
            animationDelay: p.delay,
            animationDuration: p.dur,
          } as CSSProperties}
        />
      ))}
    </div>
  )
}

export function BoundingFragments() {
  const frags = [
    { cls: 'bf-1', label: 'person 0.94', x: '18%', y: '16%' },
    { cls: 'bf-2', label: 'car 0.88', x: '66%', y: '12%' },
    { cls: 'bf-3', label: 'dog 0.79', x: '56%', y: '64%' },
  ]
  return (
    <div className="bfield" aria-hidden="true">
      {frags.map((f) => (
        <div key={f.cls} className={`bbox ${f.cls}`} style={{ left: f.x, top: f.y }}>
          <span className="bbox-corners">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="bbox-tag">{f.label}</span>
        </div>
      ))}
    </div>
  )
}

export function TelemetryVisual() {
  return (
    <div className="telemetry" aria-hidden="true">
      <div className="tl-frame">
        <span className="tl-line" />
        <i className="c tl-1" />
        <i className="c tl-2" />
        <i className="c tl-3" />
        <i className="c tl-4" />
      </div>
      <div className="tl-node" />
      <div className="tl-readouts">
        <span className="tl-read">
          <b>DEPTH</b> 0.92
        </span>
        <span className="tl-read">
          <b>FRAME</b> 60 Hz
        </span>
        <span className="tl-read">
          <b>CONF</b> 0.25
        </span>
      </div>
      <span className="tl-label">Vision Telemetry</span>
    </div>
  )
}

export function DetectionVisual() {
  return (
    <div className="detection" aria-hidden="true">
      <div className="det-radar">
        <span className="det-ring" />
        <span className="det-ring" />
        <span className="det-ring" />
        <span className="det-sweep" />
        <span className="det-blip" />
      </div>
      <div className="det-cube">
        {DET_FACES.map((t, i) => (
          <span key={i} className="det-face" style={{ transform: t } as CSSProperties} />
        ))}
      </div>
      <span className="det-class">
        <b>person</b> 0.94
      </span>
      <span className="det-frag det-frag-1" />
      <span className="det-frag det-frag-2" />
      <span className="det-label">Object Recognition</span>
    </div>
  )
}
