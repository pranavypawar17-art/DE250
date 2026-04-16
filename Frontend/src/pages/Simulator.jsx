import { useState, useEffect, useRef, useCallback } from 'react'
import ModelViewer from '../components/ModelViewer'
import RPMGauge from '../components/RPMGauge'
import TempCard from '../components/TempCard'

const API_URL = (import.meta.env.VITE_API_URL ?? '') + '/api/simulate'

const DEFAULTS = { T1: 80, T2: 90, T3: 100, T4: 110, T5: 25 }

const RANGES = {
  T1: { min: 0, max: 200, label: 'T1 — Hot 1' },
  T2: { min: 0, max: 200, label: 'T2 — Hot 2' },
  T3: { min: 0, max: 200, label: 'T3 — Hot 3' },
  T4: { min: 0, max: 200, label: 'T4 — Hot 4' },
  T5: { min: 0, max: 100, label: 'T5 — Cold (ref)' },
}

// ─── Local physics — mirrors physics.py exactly ───────────────────────────────
// SP1848-27145 datasheet:  ΔT 20→100 °C,  V_oc 0.97→4.8 V
const SEEBECK       = 0.048    // V/K
const TEG_R         = 4.0      // Ω
const FAN_R         = 5.0 / 0.12          // ≈ 41.67 Ω
const START_VOC     = 2.0      // V  — fan starts
const RATED_VOC     = 4.8      // V  — fan at max RPM  (ΔT = 100 °C)
const MAX_RPM       = 5000

function computeSegment(tHot, tCold) {
  const dt    = Math.max(tHot - tCold, 0)
  const voc   = SEEBECK * dt
  const vFan  = voc * FAN_R / (TEG_R + FAN_R)
  const power = (vFan * vFan) / FAN_R
  let rpm = 0
  if (voc >= START_VOC) {
    const ratio = Math.min((voc - START_VOC) / (RATED_VOC - START_VOC), 1)
    rpm = ratio * MAX_RPM
  }
  return {
    delta_t : +dt.toFixed(2),
    voc     : +voc.toFixed(3),
    v_fan   : +vFan.toFixed(3),
    power_w : +power.toFixed(4),
    rpm     : +rpm.toFixed(1),
  }
}

function computeLocally(values) {
  const { T1, T2, T3, T4, T5 } = values
  return {
    source      : 'simulation',
    temperatures: { T1, T2, T3, T4, T5 },
    segments    : {
      segment_1: computeSegment(T1, T5),
      segment_2: computeSegment(T2, T5),
      segment_3: computeSegment(T3, T5),
      segment_4: computeSegment(T4, T5),
    },
  }
}

function extractRpms(result) {
  if (!result?.segments) return [0, 0, 0, 0]
  return [1, 2, 3, 4].map((n) => result.segments[`segment_${n}`]?.rpm ?? 0)
}

// ─────────────────────────────────────────────────────────────────────────────

export default function Simulator() {
  const [temps,  setTemps]  = useState(DEFAULTS)
  const [result, setResult] = useState(() => computeLocally(DEFAULTS))
  const [synced, setSynced] = useState(false)
  const debounceRef = useRef(null)

  const simulate = useCallback(async (values) => {
    // Always update locally first — zero-latency feedback
    setResult(computeLocally(values))

    // Attempt backend sync
    try {
      const res = await fetch(API_URL, {
        method : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body   : JSON.stringify(values),
      })
      if (res.ok) { setResult(await res.json()); setSynced(true) }
    } catch { setSynced(false) }
  }, [])

  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => simulate(temps), 350)
    return () => clearTimeout(debounceRef.current)
  }, [temps, simulate])

  function handleChange(key, value) {
    setTemps((prev) => ({ ...prev, [key]: Number(value) }))
  }

  const rpms = extractRpms(result)
  const segs = result?.segments ?? {}

  return (
    <main className="page">
      {/* ── 3D Model — fans spin at computed RPMs ── */}
      <ModelViewer rpms={rpms} />

      {/* ── Controls + Results ── */}
      <div className="data-panel">

        {/* Temperature sliders */}
        <div>
          <div className="section-label">Set Temperatures</div>
          <div className="sim-inputs">
            {Object.entries(RANGES).map(([key, { min, max, label }]) => (
              <div key={key} className="sim-input-row">
                <span className="sim-input-label">{key}</span>
                <input
                  type="range"
                  min={min} max={max} step={0.5}
                  value={temps[key]}
                  onChange={(e) => handleChange(key, e.target.value)}
                  className={`sim-slider${key === 'T5' ? ' cold' : ''}`}
                  title={label}
                />
                <input
                  type="number"
                  min={min} max={max} step={0.5}
                  value={temps[key]}
                  onChange={(e) => handleChange(key, e.target.value)}
                  className="sim-input-num"
                />
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', minWidth: 18 }}>°C</span>
              </div>
            ))}
          </div>
          {synced && (
            <div style={{ marginTop: '0.4rem', fontSize: '0.68rem', color: 'var(--green)', letterSpacing: '0.04em' }}>
              ● Synced with backend
            </div>
          )}
        </div>

        {/* RPM Gauges — always visible */}
        <div>
          <div className="section-label">Computed Fan RPM</div>
          <div className="rpm-grid">
            {[1, 2, 3, 4].map((n) => (
              <RPMGauge key={n} label={`Fan ${n}`} rpm={rpms[n - 1]} />
            ))}
          </div>
        </div>

        {/* Temperature cross */}
        <div>
          <div className="section-label">Temperature Sensors</div>
          <div className="temp-cross">
            <TempCard id="T1" value={result.temperatures?.T1 ?? null} areaClass="tc-t1" />
            <TempCard id="T2" value={result.temperatures?.T2 ?? null} areaClass="tc-t2" />
            <TempCard id="T3" value={result.temperatures?.T3 ?? null} areaClass="tc-t3" />
            <TempCard id="T4" value={result.temperatures?.T4 ?? null} areaClass="tc-t4" />
            <TempCard id="T5" value={result.temperatures?.T5 ?? null} areaClass="tc-t5" />
          </div>
        </div>

        {/* Segment physics */}
        <div>
          <div className="section-label">Segment Physics</div>
          <div className="physics-grid">
            {[1, 2, 3, 4].map((n) => {
              const seg = segs[`segment_${n}`]
              if (!seg) return null
              const active = seg.rpm > 0
              return (
                <div key={n} className={`physics-card${active ? ' active' : ''}`}>
                  <div className="physics-seg">Seg {n} · T{n}→T5</div>
                  <div className="physics-row">
                    <span className="physics-key">ΔT</span>
                    <span className="physics-val">{seg.delta_t} °C</span>
                  </div>
                  <div className="physics-row">
                    <span className="physics-key">V_oc</span>
                    <span className="physics-val">{seg.voc} V</span>
                  </div>
                  <div className="physics-row">
                    <span className="physics-key">V_fan</span>
                    <span className="physics-val">{seg.v_fan} V</span>
                  </div>
                  <div className="physics-row">
                    <span className="physics-key">Power</span>
                    <span className="physics-val">{seg.power_w} W</span>
                  </div>
                  <div className="physics-row">
                    <span className="physics-key">RPM</span>
                    <span className="physics-val" style={{ color: active ? 'var(--orange)' : 'var(--text-muted)' }}>
                      {seg.rpm}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

      </div>
    </main>
  )
}
