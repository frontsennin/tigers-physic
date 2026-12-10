import type { Training, TrainingCompletion } from '../types/models'
import { dateKeyFromMs, weekDays } from './dates'

export function completionDocId(
  trainingId: string,
  userId: string,
  dateKey: string,
): string {
  return `${trainingId}_${userId}_${dateKey}`
}

/**
 * Cada execução vale para um único dia. Documentos antigos não têm `dateKey`:
 * usamos a data do check (ou da última edição) para preservar o histórico.
 */
export function resolveCompletionDateKey(x: {
  dateKey?: unknown
  completedAt: number | null
  updatedAt: number
}): string {
  if (typeof x.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.dateKey)) {
    return x.dateKey
  }
  return dateKeyFromMs(x.completedAt ?? x.updatedAt)
}

export function findCompletion(
  list: TrainingCompletion[],
  trainingId: string,
  dateKey: string,
): TrainingCompletion | null {
  const matches = list.filter(
    (c) => c.trainingId === trainingId && c.dateKey === dateKey,
  )
  return matches.find((c) => c.completed) ?? matches[0] ?? null
}

/** 5 pontos se treinou no dia; 10 se algum treino concluído tem mídia. */
export function dailyPointsFor(
  list: TrainingCompletion[],
  dateKey: string,
): 0 | 5 | 10 {
  const done = list.filter((c) => c.completed && c.dateKey === dateKey)
  if (!done.length) return 0
  return done.some((c) => c.mediaUrls.length > 0) ? 10 : 5
}

export function trainingWeekdaysOf(t: Training): number[] {
  const w = t.trainingWeekdays?.length ? t.trainingWeekdays : [t.weekday]
  return [...new Set(w)].sort((a, b) => a - b)
}

/** Treino previsto neste dia (só conta a partir do dia em que foi prescrito). */
export function isScheduledOn(
  t: Training,
  day: { dateKey: string; weekday: number },
): boolean {
  return (
    trainingWeekdaysOf(t).includes(day.weekday) &&
    day.dateKey >= dateKeyFromMs(t.createdAt)
  )
}

/**
 * Aderência da semana (seg→hoje). O treino de hoje só entra como previsto
 * depois de feito, para não penalizar quem ainda vai treinar.
 */
export function weekAdherence(
  trainings: Training[],
  completions: TrainingCompletion[],
  now: Date,
): { done: number; due: number } {
  const todayKey = dateKeyFromMs(now.getTime())
  let done = 0
  let due = 0
  for (const day of weekDays(now)) {
    if (day.dateKey > todayKey) break
    for (const t of trainings) {
      if (!isScheduledOn(t, day)) continue
      const isDone = Boolean(findCompletion(completions, t.id, day.dateKey)?.completed)
      if (isDone) done++
      if (isDone || day.dateKey < todayKey) due++
    }
  }
  return { done, due }
}
