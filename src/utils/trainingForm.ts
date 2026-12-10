import {
  composeTrainingDescriptionForSave,
  type WorkoutPreset,
} from '../data/workoutCatalog'
import type {
  AnalysisCategory,
  PrescriptionMode,
  Training,
  TrainingPrescription,
  TrainingTemplate,
} from '../types/models'

/** Campos do formulário, como texto editável. */
export type TrainingFormFields = {
  name: string
  mode: PrescriptionMode
  sets: string
  reps: string
  load: string
  objective: string
  rpe: string
  rest: string
  equipment: string
  extras: string
  weekdays: number[]
  linked: AnalysisCategory[]
  preset: { id: string; name: string } | null
}

/** Valores prontos para gravar em `trainings` ou `trainingTemplates`. */
export type TrainingFormValues = {
  title: string
  description: string
  linkedCategories: AnalysisCategory[]
  trainingWeekdays: number[]
  presetId?: string
  prescription: TrainingPrescription
}

const sortDays = (days: number[]) => [...new Set(days)].sort((a, b) => a - b)

export const EMPTY_TRAINING_FORM: TrainingFormFields = {
  name: '',
  mode: 'reps_load',
  sets: '4',
  reps: '8–12',
  load: '',
  objective: '',
  rpe: '',
  rest: '',
  equipment: '',
  extras: '',
  weekdays: [1, 3, 5],
  linked: [],
  preset: null,
}

export function fieldsFromPreset(
  base: TrainingFormFields,
  p: WorkoutPreset,
): TrainingFormFields {
  return {
    ...base,
    name: p.name,
    mode: p.prescriptionMode,
    sets: String(p.sets),
    reps: p.repsOrDuration,
    load: p.loadNote ?? '',
    objective: p.objective,
    weekdays: sortDays(p.suggestedWeekdays),
    linked: [...new Set(p.linkedCategories)],
    preset: { id: p.id, name: p.name },
  }
}

export function fieldsFromTraining(
  t: Training | TrainingTemplate,
): TrainingFormFields {
  const rx = t.prescription
  return {
    name: t.title,
    mode: rx?.mode ?? EMPTY_TRAINING_FORM.mode,
    sets: String(rx?.sets ?? EMPTY_TRAINING_FORM.sets),
    reps: rx?.repsOrDuration ?? EMPTY_TRAINING_FORM.reps,
    load: rx?.loadNote ?? '',
    objective: rx?.objective ?? '',
    rpe: rx?.rpeTarget ?? '',
    rest: rx?.restBetweenSets ?? '',
    equipment: rx?.equipment ?? '',
    extras: rx?.coachNotesExtra ?? '',
    weekdays: t.trainingWeekdays?.length
      ? sortDays(t.trainingWeekdays)
      : EMPTY_TRAINING_FORM.weekdays,
    linked: [...t.linkedCategories],
    preset: t.presetId ? { id: t.presetId, name: t.title } : null,
  }
}

export function isTrainingFormReady(f: TrainingFormFields): boolean {
  return (
    Boolean(f.name.trim()) &&
    f.weekdays.length > 0 &&
    Boolean(f.sets.trim()) &&
    Boolean(f.reps.trim()) &&
    Boolean(f.objective.trim())
  )
}

export function valuesFromFields(f: TrainingFormFields): TrainingFormValues {
  const title = f.name.trim()
  const weekdays = sortDays(f.weekdays)
  return {
    title,
    description: composeTrainingDescriptionForSave({
      mode: f.mode,
      sets: f.sets.trim(),
      repsOrDuration: f.reps.trim(),
      loadNote: f.load,
      objective: f.objective.trim(),
      weekdays,
      restBetweenSets: f.rest,
      rpeTarget: f.rpe,
      equipment: f.equipment,
      coachNotesExtra: f.extras,
    }),
    linkedCategories: f.linked,
    trainingWeekdays: weekdays,
    // Se o nome foi trocado, o treino deixa de ser o do catálogo.
    presetId: f.preset && f.preset.name.trim() === title ? f.preset.id : undefined,
    prescription: {
      mode: f.mode,
      sets: f.sets.trim(),
      repsOrDuration: f.reps.trim(),
      loadNote: f.load.trim() || null,
      objective: f.objective.trim(),
      suggestedWeekdays: weekdays,
      restBetweenSets: f.rest.trim() || undefined,
      rpeTarget: f.rpe.trim() || undefined,
      equipment: f.equipment.trim() || undefined,
      coachNotesExtra: f.extras.trim() || undefined,
    },
  }
}
