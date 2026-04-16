/**
 * TempCard — compact temperature display card.
 * Color-codes by temperature range.
 */
function tempClass(t) {
  if (t === null || t === undefined) return ''
  if (t >= 80)  return 'hot'
  if (t >= 50)  return 'warm'
  if (t >= 30)  return 'cool'
  return 'cold'
}

export default function TempCard({ id = 'T1', value = null, areaClass = '' }) {
  const cls = tempClass(value)

  return (
    <div className={`temp-card ${areaClass}`}>
      <span className="temp-id">{id}</span>
      <span className={`temp-value ${cls}`}>
        {value !== null ? value.toFixed(1) : '—'}
      </span>
      <span className="temp-unit">°C</span>
    </div>
  )
}
