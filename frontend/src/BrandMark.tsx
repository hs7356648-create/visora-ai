interface BrandMarkProps {
  size?: number
  className?: string
}

// Original VISORA AI mark: an abstract detection frame (bounding box) fused with a
// "V" formed by detection corner brackets, plus three vision signal bars.
export function BrandMark({ size = 28, className }: BrandMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label="VISORA AI mark"
    >
      <rect x="2.5" y="2.5" width="43" height="43" rx="12" stroke="currentColor" strokeWidth="2" opacity="0.9" />
      {/* bounding-box corners */}
      <path d="M11 18.5V14a3 3 0 0 1 3-3h4.5" stroke="#4f8cff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M33 14a3 3 0 0 1 3 3v4.5" stroke="#4f8cff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M37 29.5V34a3 3 0 0 1-3 3h-4.5" stroke="#4f8cff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M15 37h-4a3 3 0 0 1-3-3v-4.5" stroke="#4f8cff" strokeWidth="2.4" strokeLinecap="round" />
      {/* three vision bars */}
      <rect x="13" y="26.5" width="3.4" height="7" rx="1.7" fill="#4f8cff" />
      <rect x="19" y="22.5" width="3.4" height="11" rx="1.7" fill="#4f8cff" opacity="0.8" />
      <rect x="25" y="18.5" width="3.4" height="15" rx="1.7" fill="#4f8cff" opacity="0.55" />
      {/* scan line */}
      <path d="M30.5 34.5c1.5-4 2.8-7 3.4-9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
    </svg>
  )
}
