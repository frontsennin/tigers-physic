import type { PerformanceAnalysis } from '../types/models'
import { analysisCategoryLabel } from './analysisDisplay'

export type AnalysisPoint = { id: string; at: number; value: number }

export type AnalysisSeries = {
  key: string
  label: string
  unit: string
  /** Em medidas de tempo, menor é melhor. */
  lowerIsBetter: boolean
  points: AnalysisPoint[]
}

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase()

/**
 * Agrupa só medidas comparáveis: mesma categoria, tipo, unidade e protocolo
 * (40 jardas e 10 m não podem cair na mesma linha).
 */
export function buildAnalysisSeries(rows: PerformanceAnalysis[]): AnalysisSeries[] {
  const map = new Map<string, AnalysisSeries>()
  for (const a of [...rows].sort((x, y) => x.createdAt - y.createdAt)) {
    if (a.valueNumber == null || !Number.isFinite(a.valueNumber)) continue
    const key = [a.category, a.measureKind, norm(a.unit), norm(a.protocol)].join('|')
    let s = map.get(key)
    if (!s) {
      const protocol = a.protocol?.trim()
      s = {
        key,
        label: protocol
          ? `${analysisCategoryLabel(a.category)} · ${protocol}`
          : analysisCategoryLabel(a.category),
        unit: a.unit?.trim() ?? '',
        lowerIsBetter: a.measureKind === 'time',
        points: [],
      }
      map.set(key, s)
    }
    s.points.push({ id: a.id, at: a.createdAt, value: a.valueNumber })
  }
  return [...map.values()].filter((s) => s.points.length >= 2)
}

/** Escala "limpa" (passos 1/2/2,5/5 × 10ⁿ) que contém min e max. */
export function niceTicks(min: number, max: number, target = 4): number[] {
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1
    min -= pad
    max += pad
  }
  const raw = (max - min) / (target - 1)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag
  const start = Math.floor(min / step)
  const end = Math.ceil(max / step)
  return Array.from({ length: end - start + 1 }, (_, i) =>
    Number(((start + i) * step).toPrecision(10)),
  )
}
