import {
  ANALYSIS_CATEGORIES,
  type AnalysisCategory,
  type MeasureKind,
} from '../types/models'
import { formatDecimal } from './numbers'

export function analysisCategoryLabel(c: AnalysisCategory): string {
  return ANALYSIS_CATEGORIES.find((x) => x.id === c)?.label ?? c
}

export function measureKindDisplayLabel(kind: MeasureKind): string {
  const labels: Record<MeasureKind, string> = {
    time: 'Tempo',
    weight: 'Peso / carga',
    distance: 'Distância / altura',
    reps: 'Repetições',
    score: 'Score / nota',
    custom: 'Texto livre',
  }
  return labels[kind] ?? kind
}

export function formatAnalysisMeasure(a: {
  measureKind: MeasureKind
  valueNumber?: number
  valueText?: string
  unit?: string
}): string {
  if (a.valueNumber != null && Number.isFinite(a.valueNumber)) {
    const n = formatDecimal(a.valueNumber)
    return a.unit ? `${n} ${a.unit}` : n
  }
  if (a.valueText) return a.valueText
  return '—'
}
