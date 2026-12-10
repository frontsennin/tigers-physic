import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { PerformanceAnalysis } from '../types/models'
import {
  buildAnalysisSeries,
  niceTicks,
  type AnalysisSeries,
} from '../utils/analysisSeries'
import { formatDecimal } from '../utils/numbers'

const H = 200
const M = { top: 24, right: 20, bottom: 26, left: 46 }

const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  })

/** Evolução das medições numéricas. Só aparece com 2+ medições comparáveis. */
export function EvolutionChart({ rows }: { rows: PerformanceAnalysis[] }) {
  const series = useMemo(() => buildAnalysisSeries(rows), [rows])
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  if (series.length === 0) return null
  const current = series.find((s) => s.key === selectedKey) ?? series[0]

  return (
    <section className="card stack evolution" aria-label="Evolução">
      {series.length > 1 && (
        <div className="tabs-scroll" aria-label="Medida exibida">
          {series.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={s.key === current.key}
              className={`pill pill-button ${s.key === current.key ? 'pill-button--on' : ''}`}
              onClick={() => setSelectedKey(s.key)}
            >
              {s.label}
              {s.unit ? ` (${s.unit})` : ''}
            </button>
          ))}
        </div>
      )}
      <SeriesPlot key={current.key} series={current} />
    </section>
  )
}

function SeriesPlot({ series }: { series: AnalysisSeries }) {
  const titleId = useId()
  const boxRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) =>
      setWidth(Math.max(240, Math.round(entry.contentRect.width))),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { points, unit, lowerIsBetter } = series
  const withUnit = (n: number) =>
    unit ? `${formatDecimal(n)} ${unit}` : formatDecimal(n)

  const values = points.map((p) => p.value)
  const ticks = niceTicks(Math.min(...values), Math.max(...values))
  const y0 = ticks[0]
  const y1 = ticks[ticks.length - 1]
  const t0 = points[0].at
  const t1 = points[points.length - 1].at

  const innerW = width - M.left - M.right
  const innerH = H - M.top - M.bottom
  const x = (i: number) =>
    M.left +
    (t1 === t0
      ? (i / (points.length - 1)) * innerW
      : ((points[i].at - t0) / (t1 - t0)) * innerW)
  const y = (v: number) => M.top + innerH - ((v - y0) / (y1 - y0)) * innerH

  const line = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join('')

  const last = points.length - 1
  const delta = points[last].value - points[0].value
  const better = delta === 0 ? null : lowerIsBetter ? delta < 0 : delta > 0
  const best = lowerIsBetter ? Math.min(...values) : Math.max(...values)

  function pick(clientX: number) {
    const rect = boxRef.current?.getBoundingClientRect()
    if (!rect) return
    const px = clientX - rect.left
    let idx = 0
    points.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(idx) - px)) idx = i
    })
    setActive(idx)
  }

  const tipLeft = active == null ? 0 : Math.min(Math.max(x(active), 60), width - 60)

  return (
    <>
      <div>
        <h3 id={titleId} className="evolution-title">
          {series.label}
        </h3>
        <p className="muted small evolution-sub">
          {points.length} medições · {lowerIsBetter ? 'menor é melhor' : 'maior é melhor'}
        </p>
      </div>

      <dl className="evolution-stats">
        <div>
          <dt>Última</dt>
          <dd>{withUnit(points[last].value)}</dd>
        </div>
        <div>
          <dt>Desde a primeira</dt>
          <dd>
            {delta > 0 ? '+' : delta < 0 ? '−' : ''}
            {withUnit(Math.abs(delta))}
            {better != null && (
              <span className="evolution-trend">
                {better ? ' ▲ melhorou' : ' ▼ piorou'}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>Melhor marca</dt>
          <dd>{withUnit(best)}</dd>
        </div>
      </dl>

      <div className="evolution-plot" ref={boxRef}>
        <svg
          width={width}
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          role="img"
          aria-labelledby={titleId}
          tabIndex={0}
          onPointerMove={(e) => pick(e.clientX)}
          onPointerDown={(e) => pick(e.clientX)}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? last)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? last) - 1))
            if (e.key === 'ArrowRight') setActive((a) => Math.min(last, (a ?? -1) + 1))
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className="evo-grid" x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} />
              <text className="evo-axis" x={M.left - 8} y={y(t) + 4} textAnchor="end">
                {formatDecimal(t)}
              </text>
            </g>
          ))}
          <text className="evo-axis" x={M.left} y={H - 6}>
            {shortDate(t0)}
          </text>
          <text className="evo-axis" x={width - M.right} y={H - 6} textAnchor="end">
            {shortDate(t1)}
          </text>

          <path className="evo-line" d={line} />
          {points.map((p, i) => (
            <circle key={p.id} className="evo-dot" cx={x(i)} cy={y(p.value)} r={i === last ? 5 : 4} />
          ))}
          {active == null && (
            <text
              className="evo-label"
              x={x(last)}
              y={y(points[last].value) - 10}
              textAnchor="end"
            >
              {withUnit(points[last].value)}
            </text>
          )}
          {active != null && (
            <>
              <line
                className="evo-cross"
                x1={x(active)}
                x2={x(active)}
                y1={M.top}
                y2={M.top + innerH}
              />
              <circle className="evo-dot" cx={x(active)} cy={y(points[active].value)} r={6} />
            </>
          )}
        </svg>
        {active != null && (
          <div className="evo-tip" style={{ left: tipLeft }} role="status">
            <strong>{withUnit(points[active].value)}</strong>
            <span>{shortDate(points[active].at)}</span>
          </div>
        )}
      </div>
    </>
  )
}
