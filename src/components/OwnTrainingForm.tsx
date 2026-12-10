import { type FormEvent, useState } from 'react'
import type { TrainingInput } from '../services/db'
import type { Training, TrainingExercise } from '../types/models'
import { friendlyError } from '../utils/errors'
import { cleanExercises, EMPTY_EXERCISE } from '../utils/ownTraining'
import { ExerciseSearchSelect } from './ExerciseSearchSelect'
import { WeekdayPicker } from './WeekdayPicker'

const MAX_EXERCISES = 20

type Row = TrainingExercise & { key: number }

/** Treino montado pelo atleta: um nome, os dias e a lista de exercícios. */
export function OwnTrainingForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: Training
  onSubmit: (values: TrainingInput) => Promise<void>
  onCancel: () => void
}) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [weekdays, setWeekdays] = useState<number[]>(
    initial?.trainingWeekdays ?? [],
  )
  const [rows, setRows] = useState<Row[]>(() =>
    (initial?.exercises ?? [EMPTY_EXERCISE]).map((e, key) => ({ ...e, key })),
  )
  const [notes, setNotes] = useState(initial?.description ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  function change(key: number, patch: Partial<TrainingExercise>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  function addRow() {
    setRows((prev) => [
      ...prev,
      { ...EMPTY_EXERCISE, key: Math.max(-1, ...prev.map((r) => r.key)) + 1 },
    ])
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const exercises = cleanExercises(rows)
    if (!title.trim()) return setErr('Dê um nome ao treino.')
    if (!exercises.length) return setErr('Adicione pelo menos um exercício.')
    if (!weekdays.length) return setErr('Escolha ao menos um dia da semana.')
    setErr(null)
    setBusy(true)
    try {
      await onSubmit({
        title: title.trim(),
        description: notes.trim(),
        linkedCategories: initial?.linkedCategories ?? [],
        trainingWeekdays: [...weekdays].sort((a, b) => a - b),
        exercises,
      })
    } catch (e) {
      setErr(friendlyError(e, 'Não foi possível salvar o treino.'))
      setBusy(false)
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <div className="btn-row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>
          {initial ? 'Editar treino' : 'Montar meu treino'}
        </h3>
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>

      <label className="field">
        <span>Nome do treino</span>
        <input
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: Treino A — pernas"
        />
      </label>

      <WeekdayPicker
        legend="Dias em que vou treinar"
        value={weekdays}
        onChange={setWeekdays}
      />

      <ul className="exercise-rows">
        {rows.map((r, i) => (
          <li key={r.key} className="exercise-row stack">
            <ExerciseSearchSelect
              label={`Exercício ${i + 1}`}
              value={r.name}
              onChangeName={(name) => change(r.key, { name })}
              onSelectPreset={(p) =>
                change(r.key, {
                  name: p.name,
                  sets: String(p.sets),
                  reps: p.repsOrDuration,
                  load: p.loadNote ?? '',
                })
              }
              disabled={busy}
            />
            <div className="exercise-row-fields">
              <label className="field">
                <span>Séries</span>
                <input
                  inputMode="numeric"
                  value={r.sets}
                  onChange={(e) => change(r.key, { sets: e.target.value })}
                  placeholder="4"
                />
              </label>
              <label className="field">
                <span>Reps ou tempo</span>
                <input
                  value={r.reps}
                  onChange={(e) => change(r.key, { reps: e.target.value })}
                  placeholder="10 ou 30 s"
                />
              </label>
              <label className="field">
                <span>Carga</span>
                <input
                  value={r.load}
                  onChange={(e) => change(r.key, { load: e.target.value })}
                  placeholder="40 kg"
                />
              </label>
            </div>
            {rows.length > 1 && (
              <div className="btn-row">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={busy}
                  aria-label={`Remover exercício ${i + 1}`}
                  onClick={() =>
                    setRows((prev) => prev.filter((x) => x.key !== r.key))
                  }
                >
                  Remover
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <button
        type="button"
        className="btn-ghost"
        onClick={addRow}
        disabled={busy || rows.length >= MAX_EXERCISES}
      >
        + Adicionar exercício
      </button>

      <label className="field">
        <span>Observações (opcional)</span>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ex.: aquecer 10 min antes"
        />
      </label>

      {err && (
        <p className="error-text" role="alert">
          {err}
        </p>
      )}

      <button className="btn-primary" type="submit" disabled={busy}>
        {busy ? 'Salvando…' : 'Salvar treino'}
      </button>
    </form>
  )
}
