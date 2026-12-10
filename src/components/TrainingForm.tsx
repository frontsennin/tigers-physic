import { type FormEvent, useState } from 'react'
import {
  ANALYSIS_CATEGORIES,
  type AnalysisCategory,
  type PrescriptionMode,
} from '../types/models'
import { friendlyError } from '../utils/errors'
import {
  EMPTY_TRAINING_FORM,
  fieldsFromPreset,
  isTrainingFormReady,
  valuesFromFields,
  type TrainingFormFields,
  type TrainingFormValues,
} from '../utils/trainingForm'
import { ExerciseSearchSelect } from './ExerciseSearchSelect'
import { Select } from './Select'

const WD_LABELS: { d: number; label: string }[] = [
  { d: 0, label: 'Dom' },
  { d: 1, label: 'Seg' },
  { d: 2, label: 'Ter' },
  { d: 3, label: 'Qua' },
  { d: 4, label: 'Qui' },
  { d: 5, label: 'Sex' },
  { d: 6, label: 'Sáb' },
]

const RX_MODE_OPTIONS: { value: PrescriptionMode; label: string }[] = [
  { value: 'reps_load', label: 'Repetições + carga' },
  { value: 'time', label: 'Tempo / velocidade (sem foco em carga)' },
  { value: 'reps_bodyweight', label: 'Repetições — peso corporal' },
  { value: 'distance', label: 'Distância (metros / jardas)' },
  { value: 'skill', label: 'Técnica / habilidade' },
  { value: 'circuit', label: 'Circuito / estações' },
]

/** Formulário único de prescrição: treino do atleta e modelo do catálogo. */
export function TrainingForm({
  title,
  submitLabel,
  initial = EMPTY_TRAINING_FORM,
  onSubmit,
  onCancel,
}: {
  title: string
  submitLabel: string
  initial?: TrainingFormFields
  onSubmit: (values: TrainingFormValues) => Promise<void>
  onCancel: () => void
}) {
  const [f, setF] = useState<TrainingFormFields>(initial)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const set = <K extends keyof TrainingFormFields>(
    key: K,
    value: TrainingFormFields[K],
  ) => setF((prev) => ({ ...prev, [key]: value }))

  const toggle = <T,>(list: T[], item: T): T[] =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item]

  const loadDisabled = f.mode === 'time' || f.mode === 'skill'

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!isTrainingFormReady(f)) {
      setErr('Preencha exercício, séries, repetições/tempo, objetivo e ao menos um dia.')
      return
    }
    setErr(null)
    setBusy(true)
    try {
      await onSubmit(valuesFromFields(f))
    } catch (e) {
      setErr(friendlyError(e, 'Não foi possível salvar. Tente novamente.'))
      setBusy(false)
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <div className="btn-row" style={{ justifyContent: 'space-between' }}>
        <h4 style={{ margin: 0 }}>{title}</h4>
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>
      <p className="muted small">
        Busque um exercício no catálogo ou digite um nome próprio e ajuste a
        prescrição.
      </p>

      <ExerciseSearchSelect
        value={f.name}
        onChangeName={(name) => set('name', name)}
        onSelectPreset={(p) => setF((prev) => fieldsFromPreset(prev, p))}
        disabled={busy}
      />

      <div className="field">
        <span>Modo da prescrição</span>
        <Select
          ariaLabel="Modo da prescrição"
          value={f.mode}
          onChange={(v) => set('mode', v)}
          options={RX_MODE_OPTIONS}
          disabled={busy}
        />
      </div>

      <div className="two-col">
        <label className="field">
          <span>Séries</span>
          <input
            required
            value={f.sets}
            onChange={(e) => set('sets', e.target.value)}
            placeholder="Ex.: 4"
          />
        </label>
        <label className="field">
          <span>Repetições ou tempo</span>
          <input
            required
            value={f.reps}
            onChange={(e) => set('reps', e.target.value)}
            placeholder="Ex.: 8–12 rep ou 30 s forte"
          />
        </label>
      </div>

      <label className="field">
        <span>Carga / intensidade (opcional)</span>
        <input
          value={f.load}
          onChange={(e) => set('load', e.target.value)}
          placeholder="Ex.: 60 kg, RPE 8, elástico leve…"
          disabled={loadDisabled}
        />
        {loadDisabled && (
          <span className="muted small">
            Em tempo/técnica a carga costuma não se aplicar.
          </span>
        )}
      </label>

      <label className="field">
        <span>Objetivo do treino</span>
        <textarea
          required
          rows={2}
          value={f.objective}
          onChange={(e) => set('objective', e.target.value)}
          placeholder="Ex.: hipertrofia de peitoral, aceleração máxima…"
        />
      </label>

      <div className="two-col">
        <label className="field">
          <span>RPE ou zona (opcional)</span>
          <input
            value={f.rpe}
            onChange={(e) => set('rpe', e.target.value)}
            placeholder="Ex.: RPE 7–8, Z2, 85% FCmax"
          />
        </label>
        <label className="field">
          <span>Descanso entre séries (opcional)</span>
          <input
            value={f.rest}
            onChange={(e) => set('rest', e.target.value)}
            placeholder="Ex.: 90 s, 2–3 min"
          />
        </label>
      </div>

      <label className="field">
        <span>Equipamento (opcional)</span>
        <input
          value={f.equipment}
          onChange={(e) => set('equipment', e.target.value)}
          placeholder="Ex.: halteres, cones, elástico mini-band…"
        />
      </label>

      <fieldset className="field">
        <legend>Dias da semana em que o atleta treina</legend>
        <div className="chips">
          {WD_LABELS.map(({ d, label }) => (
            <label key={d} className="chip">
              <input
                type="checkbox"
                checked={f.weekdays.includes(d)}
                onChange={() => set('weekdays', toggle(f.weekdays, d))}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="field">
        <span>Notas extras (opcional)</span>
        <textarea
          rows={2}
          value={f.extras}
          onChange={(e) => set('extras', e.target.value)}
          placeholder="Lembrete de técnica, progressão da semana…"
        />
      </label>

      <fieldset className="field">
        <legend>Vínculo com análises (foco do treino)</legend>
        <div className="chips">
          {ANALYSIS_CATEGORIES.map((c) => (
            <label key={c.id} className="chip">
              <input
                type="checkbox"
                checked={f.linked.includes(c.id)}
                onChange={() =>
                  set('linked', toggle<AnalysisCategory>(f.linked, c.id))
                }
              />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>

      {err && (
        <p className="error-text" role="alert">
          {err}
        </p>
      )}

      <button
        className="btn-primary"
        type="submit"
        disabled={busy || !isTrainingFormReady(f)}
      >
        {busy ? 'Salvando…' : submitLabel}
      </button>
    </form>
  )
}
