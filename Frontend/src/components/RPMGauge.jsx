/**
 * RPMGauge — SVG arc gauge for fan RPM display.
 * A 270° sweep arc (gap at bottom) with:
 *   – grey background track
 *   – coloured fill track proportional to rpm / maxRpm
 *   – mono RPM value centred inside
 */
const MAX_RPM = 5000
const R = 62
const CX = 82
const CY = 82
const SW = 9
const CIRCUMFERENCE = 2 * Math.PI * R
const ARC = 0.75 * CIRCUMFERENCE   // 270° of travel

function gaugeColor(ratio) {
  if (ratio <= 0)   return '#3b5a9a'   // inert blue-grey
  if (ratio < 0.25) return '#4f9cf9'   // blue
  if (ratio < 0.55) return '#22d3ee'   // cyan
  if (ratio < 0.80) return '#f59e0b'   // amber
  return '#f97316'                     // orange
}

export default function RPMGauge({ rpm = 0, label = 'Fan 1' }) {
  const ratio     = Math.min(Math.max(rpm / MAX_RPM, 0), 1)
  const fillLen   = ratio * ARC
  const color     = gaugeColor(ratio)
  const isActive  = rpm > 0

  return (
    <div className={`rpm-card${isActive ? ' active' : ''}`}>
      <div className="rpm-fan-label">{label}</div>

      <svg
        viewBox={`0 0 164 148`}
        width="148"
        height="134"
        style={{ overflow: 'visible' }}
        aria-label={`${label}: ${Math.round(rpm)} RPM`}
      >
        {/* Background track */}
        <circle
          cx={CX} cy={CY} r={R}
          fill="none"
          stroke="var(--border-light)"
          strokeWidth={SW}
          strokeDasharray={`${ARC} ${CIRCUMFERENCE}`}
          strokeLinecap="round"
          transform={`rotate(135, ${CX}, ${CY})`}
        />

        {/* Fill track */}
        <circle
          cx={CX} cy={CY} r={R}
          fill="none"
          stroke={color}
          strokeWidth={SW}
          strokeDasharray={`${fillLen} ${CIRCUMFERENCE}`}
          strokeLinecap="round"
          transform={`rotate(135, ${CX}, ${CY})`}
          style={{
            transition: 'stroke-dasharray 0.55s ease, stroke 0.55s ease',
            filter: isActive ? `drop-shadow(0 0 5px ${color}90)` : 'none',
          }}
        />

        {/* RPM value */}
        <text
          x={CX} y={CY - 7}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{
            fill: isActive ? 'var(--text)' : 'var(--text-muted)',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '19px',
            fontWeight: '500',
            transition: 'fill 0.4s ease',
          }}
        >
          {Math.round(rpm).toLocaleString()}
        </text>

        {/* Unit */}
        <text
          x={CX} y={CY + 14}
          textAnchor="middle"
          style={{
            fill: 'var(--text-muted)',
            fontFamily: 'Inter, sans-serif',
            fontSize: '9.5px',
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
          }}
        >
          RPM
        </text>
      </svg>
    </div>
  )
}
