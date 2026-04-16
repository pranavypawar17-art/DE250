import { useWebSocket } from '../hooks/useWebSocket'
import ModelViewer from '../components/ModelViewer'
import RPMGauge from '../components/RPMGauge'
import TempCard from '../components/TempCard'

function extractRpms(data) {
  if (!data?.segments) return [0, 0, 0, 0]
  return [
    data.segments.segment_1?.rpm ?? 0,
    data.segments.segment_2?.rpm ?? 0,
    data.segments.segment_3?.rpm ?? 0,
    data.segments.segment_4?.rpm ?? 0,
  ]
}

function extractTemps(data) {
  if (!data?.temperatures) return {}
  return data.temperatures
}

const STATUS_LABELS = {
  connected:    'Arduino connected',
  connecting:   'Connecting…',
  disconnected: 'Disconnected — retrying',
}

export default function LiveDashboard() {
  const { data, status, lastTs } = useWebSocket()

  const rpms  = extractRpms(data)
  const temps = extractTemps(data)
  const segs  = data?.segments ?? {}

  return (
    <main className="page">
      {/* ── 3D Model ── */}
      <ModelViewer rpms={rpms} />

      {/* ── Data Panel ── */}
      <div className="data-panel">

        {/* Connection status */}
        <div className="status-bar">
          <div className={`status-dot ${status}`} />
          <span className="status-label">
            {STATUS_LABELS[status]}
            {status === 'connected' && data && (
              <strong>· {data.source ?? 'live'}</strong>
            )}
          </span>
          {lastTs && (
            <span className="status-time">{lastTs}</span>
          )}
        </div>

        {/* RPM Gauges */}
        <div>
          <div className="section-label">Fan RPM</div>
          <div className="rpm-grid">
            {[1, 2, 3, 4].map((n) => (
              <RPMGauge
                key={n}
                label={`Fan ${n}`}
                rpm={rpms[n - 1]}
              />
            ))}
          </div>
        </div>

        {/* Temperatures */}
        <div>
          <div className="section-label">Temperature Sensors</div>
          <div className="temp-cross">
            <TempCard id="T2" value={temps.T2 ?? null} areaClass="tc-t1" />
            <TempCard id="T5" value={temps.T5 ?? null} areaClass="tc-t2" />
            <TempCard id="T3" value={temps.T3 ?? null} areaClass="tc-t3" />
            <TempCard id="T4" value={temps.T4 ?? null} areaClass="tc-t4" />
            <TempCard id="T1" value={temps.T1 ?? null} areaClass="tc-t5" />
          </div>
        </div>

        {/* Per-segment physics mini-table */}
        {data && (
          <div>
            <div className="section-label">Segment Physics</div>
            <div className="physics-grid">
              {[1, 2, 3, 4].map((n) => {
                const seg = segs[`segment_${n}`]
                if (!seg) return null
                const active = seg.rpm > 0
                return (
                  <div
                    key={n}
                    className={`physics-card${active ? ' active' : ''}`}
                  >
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
        )}

        {!data && status !== 'connecting' && (
          <div className="no-data">
            No sensor data received yet.<br />
            Waiting for Arduino connection…
          </div>
        )}
      </div>
    </main>
  )
}
