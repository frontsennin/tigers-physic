import {
  FREE_EXERCISE_TRAINING_ID,
  type Training,
  type TrainingCompletion,
  type TrainingExercise,
} from '../types/models'

/** Treino montado pelo próprio atleta (não prescrito pelo preparador). */
export function isSelfMade(t: Pick<Training, 'userId' | 'createdBy'>): boolean {
  return t.userId === t.createdBy
}

/** Exercício avulso: feito fora de qualquer treino agendado. */
export function isFreeExercise(c: Pick<TrainingCompletion, 'trainingId'>): boolean {
  return c.trainingId === FREE_EXERCISE_TRAINING_ID
}

/** "4 × 10 · 40 kg" */
export function exerciseSummary(e: TrainingExercise): string {
  const volume = [e.sets, e.reps].filter(Boolean).join(' × ')
  return [volume, e.load].filter(Boolean).join(' · ')
}

export const EMPTY_EXERCISE: TrainingExercise = {
  name: '',
  sets: '',
  reps: '',
  load: '',
}

/** Descarta linhas sem nome e espaços sobrando. */
export function cleanExercises(list: TrainingExercise[]): TrainingExercise[] {
  return list
    .map((e) => ({
      name: e.name.trim(),
      sets: e.sets.trim(),
      reps: e.reps.trim(),
      load: e.load.trim(),
    }))
    .filter((e) => e.name)
}

/** Lê o campo do Firestore, que pode faltar ou vir malformado. */
export function parseExercises(raw: unknown): TrainingExercise[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const text = (v: unknown) => (v == null ? '' : String(v))
  const list = cleanExercises(
    raw
      .filter((x) => x && typeof x === 'object')
      .map((x: Record<string, unknown>) => ({
        name: text(x.name),
        sets: text(x.sets),
        reps: text(x.reps),
        load: text(x.load),
      })),
  )
  return list.length ? list : undefined
}
