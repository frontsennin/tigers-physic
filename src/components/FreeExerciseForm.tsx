import { type FormEvent, useEffect, useState } from 'react'
import { saveFreeExercise } from '../services/db'
import { uploadTrainingEvidence } from '../services/storage'
import { FREE_EXERCISE_TRAINING_ID, type UserProfile } from '../types/models'
import { todayKey } from '../utils/dates'
import { friendlyError } from '../utils/errors'
import { ExerciseSearchSelect } from './ExerciseSearchSelect'

type Photo = { file: File; preview: string }

/** Registro de um exercício feito fora dos treinos agendados. */
export function FreeExerciseForm({
  profile,
  onSaved,
  onCancel,
}: {
  profile: UserProfile
  onSaved: () => void
  onCancel: () => void
}) {
  const today = todayKey()
  const [name, setName] = useState('')
  const [details, setDetails] = useState('')
  const [dateKey, setDateKey] = useState(today)
  const [notes, setNotes] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(
    () => () => photos.forEach((p) => URL.revokeObjectURL(p.preview)),
    [photos],
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setErr('Diga qual exercício você fez.')
    if (!dateKey || dateKey > today) return setErr('A data não pode ser futura.')
    setErr(null)
    setBusy(true)

    const mediaUrls: string[] = []
    try {
      for (const p of photos) {
        mediaUrls.push(
          await uploadTrainingEvidence(
            profile.uid,
            FREE_EXERCISE_TRAINING_ID,
            p.file,
          ),
        )
      }
    } catch (e) {
      setErr(
        friendlyError(
          e,
          'A foto não foi enviada. Tente de novo ou salve sem ela.',
        ),
      )
      setBusy(false)
      return
    }

    try {
      await saveFreeExercise({
        userId: profile.uid,
        displayName: profile.displayName,
        title: name.trim(),
        details: details.trim(),
        dateKey,
        mediaUrls,
        athleteNotes: notes.trim() || null,
      })
      onSaved()
    } catch (e) {
      setErr(friendlyError(e, 'Não foi possível registrar o exercício.'))
      setBusy(false)
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <div className="btn-row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>Registrar exercício</h3>
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>

      <ExerciseSearchSelect
        label="O que você fez?"
        placeholder="Ex.: Corrida, futebol, supino…"
        value={name}
        onChangeName={(v) => setName(v.slice(0, 120))}
        onSelectPreset={(p) => setName(p.name)}
        disabled={busy}
      />

      <div className="two-col">
        <label className="field">
          <span>Quanto? (opcional)</span>
          <input
            value={details}
            maxLength={200}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Ex.: 5 km em 28 min"
          />
        </label>
        <label className="field">
          <span>Quando?</span>
          <input
            type="date"
            value={dateKey}
            max={today}
            onChange={(e) => setDateKey(e.target.value)}
          />
        </label>
      </div>
      {dateKey < today && (
        <p className="muted small">
          Fica no seu histórico, mas só exercícios de hoje valem pontos.
        </p>
      )}

      <label className="field">
        <span>Observações (opcional)</span>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Como foi? Alguma dor ou dificuldade?"
        />
      </label>

      <div className="upload-row">
        <div className="muted small">
          Foto (opcional)
          {photos.length > 0 && ` — ${photos.length} selecionada(s)`}
        </div>
        <label className={busy ? 'upload-btn upload-btn--disabled' : 'upload-btn'}>
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={busy}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              setPhotos(
                files.map((file) => ({
                  file,
                  preview: URL.createObjectURL(file),
                })),
              )
              e.target.value = ''
            }}
          />
          {photos.length ? 'Trocar foto' : 'Anexar foto'}
        </label>
      </div>
      {photos.length > 0 && (
        <>
          <div className="training-media-grid">
            {photos.map((p) => (
              <div key={p.preview} className="training-media-item">
                <img
                  className="training-media-preview"
                  src={p.preview}
                  alt="Foto selecionada"
                />
              </div>
            ))}
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn-ghost"
              disabled={busy}
              onClick={() => setPhotos([])}
            >
              Tirar foto do registro
            </button>
          </div>
        </>
      )}

      {err && (
        <p className="error-text" role="alert">
          {err}
        </p>
      )}

      <button className="btn-primary" type="submit" disabled={busy}>
        {busy ? 'Salvando…' : 'Registrar exercício'}
      </button>
    </form>
  )
}
