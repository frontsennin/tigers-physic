import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore'
import { getDb } from '../lib/firebase'
import type {
  AnalysisCategory,
  MeasureKind,
  PerformanceAnalysis,
  PrescriptionMode,
  Sector,
  Training,
  TrainingCompletion,
  TrainingExercise,
  TrainingPrescription,
  TrainingTemplate,
  DailyPoints,
  UserProfile,
  UserRole,
} from '../types/models'
import { FREE_EXERCISE_TRAINING_ID, normalizeUserRole } from '../types/models'
import { dailyPointsFor, resolveCompletionDateKey } from '../utils/completions'
import { todayKey } from '../utils/dates'
import { parseExercises } from '../utils/ownTraining'

const profilesCol = () => collection(getDb(), 'profiles')
const analysesCol = () => collection(getDb(), 'analyses')
const trainingsCol = () => collection(getDb(), 'trainings')
const trainingTemplatesCol = () => collection(getDb(), 'trainingTemplates')
const dailyPointsCol = () => collection(getDb(), 'dailyPoints')
function tsToMs(v: unknown): number {
  if (v && typeof v === 'object' && 'toMillis' in v) {
    return (v as Timestamp).toMillis()
  }
  if (typeof v === 'number') return v
  return Date.now()
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return (
    v !== null &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    Object.getPrototypeOf(v) === Object.prototype
  )
}

/** Firestore rejects `undefined` in documents (nested maps included). */
function omitUndefinedDeep<T>(value: T): T {
  if (value === undefined) return value
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => omitUndefinedDeep(item)) as T
  }
  if (!isPlainObject(value)) return value
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue
    out[k] = omitUndefinedDeep(v)
  }
  return out as T
}

const PRESCRIPTION_MODES: PrescriptionMode[] = [
  'reps_load',
  'time',
  'reps_bodyweight',
  'distance',
  'skill',
  'circuit',
]

function parseWeekdayArray(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null
  const w = (raw as unknown[])
    .map((n) => Number(n))
    .filter((n) => n >= 0 && n <= 6)
  if (!w.length) return null
  return [...new Set(w)].sort((a, b) => a - b)
}

function parsePrescription(raw: unknown): TrainingPrescription | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const mode = o.mode
  if (typeof mode !== 'string' || !PRESCRIPTION_MODES.includes(mode as PrescriptionMode))
    return undefined
  const days = Array.isArray(o.suggestedWeekdays)
    ? (o.suggestedWeekdays as unknown[]).map((n) => Number(n)).filter((n) => n >= 0 && n <= 6)
    : []
  return {
    mode: mode as PrescriptionMode,
    sets: typeof o.sets === 'number' ? o.sets : String(o.sets ?? ''),
    repsOrDuration: String(o.repsOrDuration ?? ''),
    loadNote: o.loadNote == null || o.loadNote === '' ? null : String(o.loadNote),
    objective: String(o.objective ?? ''),
    suggestedWeekdays: days,
    restBetweenSets:
      o.restBetweenSets != null ? String(o.restBetweenSets) : undefined,
    rpeTarget: o.rpeTarget != null ? String(o.rpeTarget) : undefined,
    equipment: o.equipment != null ? String(o.equipment) : undefined,
    coachNotesExtra:
      o.coachNotesExtra != null ? String(o.coachNotesExtra) : undefined,
  }
}

function parseTrainingWeekdays(
  x: Record<string, unknown>,
  fallbackWeekday: number,
): number[] {
  const fromRoot = parseWeekdayArray(x.trainingWeekdays)
  if (fromRoot) return fromRoot
  const pr = x.prescription
  if (pr && typeof pr === 'object') {
    const fromRx = parseWeekdayArray(
      (pr as Record<string, unknown>).suggestedWeekdays,
    )
    if (fromRx) return fromRx
  }
  return [fallbackWeekday]
}

function mapTrainingDoc(id: string, x: Record<string, unknown>): Training {
  const wd = Number(x.weekday ?? 0)
  return {
    id,
    userId: String(x.userId),
    title: String(x.title ?? ''),
    description: String(x.description ?? ''),
    linkedCategories: (x.linkedCategories as AnalysisCategory[]) ?? [],
    scheduledAt: tsToMs(x.scheduledAt),
    weekday: wd,
    dateKey: String(x.dateKey ?? ''),
    createdBy: String(x.createdBy),
    createdAt: tsToMs(x.createdAt),
    trainingWeekdays: parseTrainingWeekdays(x, wd),
    presetId: x.presetId != null ? String(x.presetId) : undefined,
    prescription: parsePrescription(x.prescription),
    exercises: parseExercises(x.exercises),
  }
}

export async function listProfiles(): Promise<UserProfile[]> {
  const snap = await getDocs(query(profilesCol(), orderBy('displayName')))
  return snap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>
    const numOrNull = (v: unknown): number | null =>
      typeof v === 'number' && Number.isFinite(v) ? v : null
    return {
      uid: d.id,
      email: String(x.email ?? ''),
      displayName: String(x.displayName ?? ''),
      role: normalizeUserRole(x.role),
      sectors: (x.sectors as Sector[]) ?? [],
      heightCm: numOrNull(x.heightCm),
      weightKg: numOrNull(x.weightKg),
      bodyFatPct: numOrNull(x.bodyFatPct),
      leanMassKg: numOrNull(x.leanMassKg),
      avgSpeed: numOrNull(x.avgSpeed),
      maxSpeed: numOrNull(x.maxSpeed),
      targetWeightKg: numOrNull(x.targetWeightKg),
      targetBodyFatPct: numOrNull(x.targetBodyFatPct),
      targetLeanMassKg: numOrNull(x.targetLeanMassKg),
      createdAt: tsToMs(x.createdAt),
      updatedAt: tsToMs(x.updatedAt),
    }
  })
}

export async function updateUserRoleAndSectors(
  uid: string,
  patch: { role?: UserRole; sectors?: Sector[] },
): Promise<void> {
  await updateDoc(doc(getDb(), 'profiles', uid), {
    ...patch,
    updatedAt: serverTimestamp(),
  })
}

export async function updateUserMetrics(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      | 'heightCm'
      | 'weightKg'
      | 'bodyFatPct'
      | 'leanMassKg'
      | 'avgSpeed'
      | 'maxSpeed'
      | 'targetWeightKg'
      | 'targetBodyFatPct'
      | 'targetLeanMassKg'
    >
  >,
): Promise<void> {
  await updateDoc(doc(getDb(), 'profiles', uid), {
    ...patch,
    updatedAt: serverTimestamp(),
  })
}

export async function listAnalysesForUser(
  userId: string,
): Promise<PerformanceAnalysis[]> {
  const snap = await getDocs(
    query(analysesCol(), where('userId', '==', userId)),
  )
  const rows = snap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>
    return {
      id: d.id,
      userId: String(x.userId),
      category: x.category as PerformanceAnalysis['category'],
      measureKind: x.measureKind as MeasureKind,
      valueNumber:
        typeof x.valueNumber === 'number' && Number.isFinite(x.valueNumber)
          ? x.valueNumber
          : undefined,
      valueText: x.valueText != null ? String(x.valueText) : undefined,
      unit: x.unit != null ? String(x.unit) : undefined,
      protocol: x.protocol != null ? String(x.protocol) : undefined,
      notes: x.notes != null ? String(x.notes) : undefined,
      createdBy: String(x.createdBy),
      createdByName: x.createdByName ? String(x.createdByName) : undefined,
      createdAt: tsToMs(x.createdAt),
    }
  })
  rows.sort((a, b) => b.createdAt - a.createdAt)
  return rows
}

export type AnalysisInput = {
  category: AnalysisCategory
  measureKind: MeasureKind
  valueNumber?: number
  valueText?: string
  unit?: string
  protocol?: string
  notes?: string
}

export async function addAnalysis(
  input: AnalysisInput & {
    userId: string
    createdBy: string
    createdByName?: string
  },
): Promise<string> {
  const ref = await addDoc(
    analysesCol(),
    omitUndefinedDeep({
      ...input,
      createdAt: serverTimestamp(),
    }) as Record<string, unknown>,
  )
  return ref.id
}

export async function updateAnalysis(
  id: string,
  input: AnalysisInput,
): Promise<void> {
  await updateDoc(doc(getDb(), 'analyses', id), {
    category: input.category,
    measureKind: input.measureKind,
    valueNumber: input.valueNumber ?? deleteField(),
    valueText: input.valueText ?? deleteField(),
    unit: input.unit ?? deleteField(),
    protocol: input.protocol ?? deleteField(),
    notes: input.notes ?? deleteField(),
  })
}

export async function deleteAnalysis(id: string): Promise<void> {
  await deleteDoc(doc(getDb(), 'analyses', id))
}

export async function getTraining(id: string): Promise<Training | null> {
  const snap = await getDoc(doc(getDb(), 'trainings', id))
  if (!snap.exists()) return null
  const x = snap.data() as Record<string, unknown>
  return mapTrainingDoc(snap.id, x)
}

export async function listTrainingsForUser(
  userId: string,
): Promise<Training[]> {
  const snap = await getDocs(
    query(trainingsCol(), where('userId', '==', userId)),
  )
  const rows = snap.docs.map((d) =>
    mapTrainingDoc(d.id, d.data() as Record<string, unknown>),
  )
  rows.sort((a, b) => b.createdAt - a.createdAt)
  return rows
}

export type TrainingInput = {
  title: string
  description: string
  linkedCategories: AnalysisCategory[]
  trainingWeekdays: number[]
  presetId?: string
  prescription?: TrainingPrescription
  exercises?: TrainingExercise[]
}

export async function addTraining(
  input: TrainingInput & {
    userId: string
    scheduledAt: number
    weekday: number
    dateKey: string
    createdBy: string
  },
): Promise<string> {
  const payload: Record<string, unknown> = {
    userId: input.userId,
    title: input.title,
    description: input.description,
    linkedCategories: input.linkedCategories,
    scheduledAt: input.scheduledAt,
    weekday: input.weekday,
    dateKey: input.dateKey,
    createdBy: input.createdBy,
    trainingWeekdays: input.trainingWeekdays,
    createdAt: serverTimestamp(),
  }
  if (input.presetId) payload.presetId = input.presetId
  if (input.prescription) payload.prescription = input.prescription
  if (input.exercises) payload.exercises = input.exercises
  const ref = await addDoc(
    trainingsCol(),
    omitUndefinedDeep(payload) as Record<string, unknown>,
  )
  return ref.id
}

export async function updateTraining(
  id: string,
  input: TrainingInput,
): Promise<void> {
  await updateDoc(doc(getDb(), 'trainings', id), {
    title: input.title,
    description: input.description,
    linkedCategories: input.linkedCategories,
    trainingWeekdays: input.trainingWeekdays,
    presetId: input.presetId ?? deleteField(),
    ...(input.prescription
      ? { prescription: omitUndefinedDeep(input.prescription) }
      : {}),
    ...(input.exercises ? { exercises: input.exercises } : {}),
  })
}

/** O histórico de execução (`trainingCompletions`) é mantido. */
export async function deleteTraining(id: string): Promise<void> {
  await deleteDoc(doc(getDb(), 'trainings', id))
}

export async function deleteTrainingTemplate(id: string): Promise<void> {
  await deleteDoc(doc(getDb(), 'trainingTemplates', id))
}

function mapTrainingTemplateDoc(
  id: string,
  x: Record<string, unknown>,
): TrainingTemplate {
  return {
    id,
    title: String(x.title ?? ''),
    description: String(x.description ?? ''),
    linkedCategories: (x.linkedCategories as TrainingTemplate['linkedCategories']) ?? [],
    createdBy: String(x.createdBy ?? ''),
    trainingWeekdays: (x.trainingWeekdays as number[] | undefined) ?? [],
    presetId: x.presetId != null ? String(x.presetId) : undefined,
    prescription: parsePrescription(x.prescription),
    createdAt: tsToMs(x.createdAt),
  }
}

export async function listTrainingTemplatesForCoach(
  coachUid: string,
): Promise<TrainingTemplate[]> {
  const snap = await getDocs(
    query(trainingTemplatesCol(), where('createdBy', '==', coachUid)),
  )
  const rows = snap.docs.map((d) =>
    mapTrainingTemplateDoc(d.id, d.data() as Record<string, unknown>),
  )
  rows.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
  return rows
}

export async function addTrainingTemplate(input: {
  title: string
  description: string
  linkedCategories: AnalysisCategory[]
  createdBy: string
  trainingWeekdays: number[]
  presetId?: string
  prescription?: TrainingPrescription
}): Promise<string> {
  const payload: Record<string, unknown> = omitUndefinedDeep({
    title: input.title,
    description: input.description,
    linkedCategories: input.linkedCategories,
    createdBy: input.createdBy,
    trainingWeekdays: input.trainingWeekdays,
    presetId: input.presetId,
    prescription: input.prescription,
    createdAt: serverTimestamp(),
  }) as Record<string, unknown>
  const ref = await addDoc(trainingTemplatesCol(), payload)
  return ref.id
}

function mapCompletionDoc(
  id: string,
  x: Record<string, unknown>,
): TrainingCompletion {
  const completedAt = x.completedAt ? tsToMs(x.completedAt) : null
  const updatedAt = tsToMs(x.updatedAt)
  const notes = x.athleteNotes == null ? '' : String(x.athleteNotes)
  return {
    id,
    trainingId: String(x.trainingId),
    userId: String(x.userId),
    dateKey: resolveCompletionDateKey({
      dateKey: x.dateKey,
      completedAt,
      updatedAt,
    }),
    completed: Boolean(x.completed),
    completedAt,
    mediaUrls: Array.isArray(x.mediaUrls)
      ? (x.mediaUrls as string[]).filter(Boolean)
      : [],
    athleteNotes: notes.trim() ? notes : null,
    updatedAt,
    title: x.title ? String(x.title) : undefined,
    details: x.details ? String(x.details) : undefined,
  }
}

/** Todas as execuções do atleta, da mais recente para a mais antiga. */
export async function listCompletionsForUser(
  userId: string,
): Promise<TrainingCompletion[]> {
  const snap = await getDocs(
    query(
      collection(getDb(), 'trainingCompletions'),
      where('userId', '==', userId),
    ),
  )
  return snap.docs
    .map((d) => mapCompletionDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
}

/** Execuções de um treino, da mais recente para a mais antiga. */
export async function listCompletionsForTraining(
  trainingId: string,
  userId: string,
): Promise<TrainingCompletion[]> {
  const snap = await getDocs(
    query(
      collection(getDb(), 'trainingCompletions'),
      where('userId', '==', userId),
      where('trainingId', '==', trainingId),
    ),
  )
  return snap.docs
    .map((d) => mapCompletionDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
}

/**
 * Grava a execução de um treino em um dia.
 * `id` é o documento do dia já existente (os antigos não têm a data no id) ou
 * `completionDocId(...)`.
 */
export async function saveCompletion(input: {
  id: string
  trainingId: string
  userId: string
  dateKey: string
  completed: boolean
  /** true quando o check mudou: só então a hora do check é regravada. */
  completedChanged: boolean
  mediaUrls: string[]
  athleteNotes: string | null
  displayName: string
}): Promise<void> {
  await setDoc(
    doc(getDb(), 'trainingCompletions', input.id),
    {
      trainingId: input.trainingId,
      userId: input.userId,
      dateKey: input.dateKey,
      completed: input.completed,
      ...(input.completedChanged
        ? { completedAt: input.completed ? serverTimestamp() : null }
        : {}),
      mediaUrls: input.mediaUrls,
      athleteNotes: input.athleteNotes,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
  await trySyncDailyPoints(input.userId, input.displayName, input.dateKey)
}

/** Exercício feito fora dos treinos agendados. Já nasce concluído. */
export async function saveFreeExercise(input: {
  userId: string
  displayName: string
  title: string
  details: string
  dateKey: string
  mediaUrls: string[]
  athleteNotes: string | null
}): Promise<void> {
  const col = collection(getDb(), 'trainingCompletions')
  const id = `${FREE_EXERCISE_TRAINING_ID}_${input.userId}_${doc(col).id}`
  await setDoc(doc(col, id), {
    trainingId: FREE_EXERCISE_TRAINING_ID,
    userId: input.userId,
    title: input.title,
    details: input.details,
    dateKey: input.dateKey,
    completed: true,
    completedAt: serverTimestamp(),
    mediaUrls: input.mediaUrls,
    athleteNotes: input.athleteNotes,
    updatedAt: serverTimestamp(),
  })
  await trySyncDailyPoints(input.userId, input.displayName, input.dateKey)
}

export async function deleteFreeExercise(
  item: TrainingCompletion,
  displayName: string,
): Promise<void> {
  await deleteDoc(doc(getDb(), 'trainingCompletions', item.id))
  await trySyncDailyPoints(item.userId, displayName, item.dateKey)
}

/**
 * A gamificação nunca impede o registro do treino. Pontos só mudam no próprio
 * dia: registrar algo de ontem não altera o ranking.
 */
async function trySyncDailyPoints(
  userId: string,
  displayName: string,
  dateKey: string,
): Promise<void> {
  if (dateKey !== todayKey()) return
  try {
    await syncDailyPoints(userId, displayName, dateKey)
  } catch (e) {
    console.warn('Não foi possível atualizar os pontos do dia.', e)
  }
}

/** Recalcula os pontos a partir de TODOS os treinos do dia. */
async function syncDailyPoints(
  userId: string,
  displayName: string,
  dateKey: string,
): Promise<void> {
  const points = dailyPointsFor(await listCompletionsForUser(userId), dateKey)
  const ref = doc(getDb(), 'dailyPoints', `${userId}_${dateKey}`)
  if (points === 0) {
    await deleteDoc(ref)
    return
  }
  await setDoc(ref, {
    userId,
    displayName,
    dateKey,
    points,
    hasMedia: points === 10,
    updatedAt: serverTimestamp(),
  })
}

export async function listDailyPointsRange(input: {
  startDateKey: string
  endDateKey: string
}): Promise<DailyPoints[]> {
  const snap = await getDocs(
    query(
      dailyPointsCol(),
      where('dateKey', '>=', input.startDateKey),
      where('dateKey', '<=', input.endDateKey),
      orderBy('dateKey', 'desc'),
    ),
  )
  return snap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>
    return {
      id: d.id,
      userId: String(x.userId ?? ''),
      displayName: String(x.displayName ?? ''),
      dateKey: String(x.dateKey ?? ''),
      points: typeof x.points === 'number' ? x.points : 0,
      hasMedia: Boolean(x.hasMedia),
      updatedAt: tsToMs(x.updatedAt),
    }
  })
}

export async function getProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(getDb(), 'profiles', uid))
  if (!snap.exists()) return null
  const x = snap.data() as Record<string, unknown>
  const numOrNull = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null
  return {
    uid,
    email: String(x.email ?? ''),
    displayName: String(x.displayName ?? ''),
    role: normalizeUserRole(x.role),
    sectors: (x.sectors as Sector[]) ?? [],
    heightCm: numOrNull(x.heightCm),
    weightKg: numOrNull(x.weightKg),
    bodyFatPct: numOrNull(x.bodyFatPct),
    leanMassKg: numOrNull(x.leanMassKg),
    avgSpeed: numOrNull(x.avgSpeed),
    maxSpeed: numOrNull(x.maxSpeed),
    targetWeightKg: numOrNull(x.targetWeightKg),
    targetBodyFatPct: numOrNull(x.targetBodyFatPct),
    targetLeanMassKg: numOrNull(x.targetLeanMassKg),
    createdAt: tsToMs(x.createdAt),
    updatedAt: tsToMs(x.updatedAt),
  }
}
