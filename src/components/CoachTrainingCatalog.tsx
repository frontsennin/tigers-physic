import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/useAuth'
import { weekdaysToShort } from '../data/workoutCatalog'
import {
  addTrainingTemplate,
  deleteTrainingTemplate,
  listTrainingTemplatesForCoach,
} from '../services/db'
import type { TrainingTemplate } from '../types/models'
import { friendlyError } from '../utils/errors'
import { ConfirmButton } from './ConfirmButton'
import { TrainingForm } from './TrainingForm'

/** Modelos com dias definidos primeiro. */
function byHasDays(list: TrainingTemplate[]): TrainingTemplate[] {
  return [
    ...list.filter((r) => r.trainingWeekdays?.length),
    ...list.filter((r) => !r.trainingWeekdays?.length),
  ]
}

export function CoachTrainingCatalog() {
  const { user } = useAuth()
  const uid = user?.uid

  const [rows, setRows] = useState<TrainingTemplate[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    if (!uid) return Promise.resolve()
    return listTrainingTemplatesForCoach(uid)
      .then((list) => setRows(byHasDays(list)))
      .catch((e) => setErr(friendlyError(e, 'Erro ao carregar catálogo.')))
  }, [uid])

  useEffect(() => {
    void load()
  }, [load])

  async function remove(id: string) {
    setErr(null)
    setBusy(true)
    try {
      await deleteTrainingTemplate(id)
      await load()
    } catch (e) {
      setErr(friendlyError(e, 'Não foi possível excluir o modelo.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack-lg">
      {err && (
        <p className="error-text" role="alert">
          {err}
        </p>
      )}

      {creating && uid && (
        <TrainingForm
          title="Novo modelo"
          submitLabel="Salvar no catálogo"
          onCancel={() => setCreating(false)}
          onSubmit={async (values) => {
            await addTrainingTemplate({ ...values, createdBy: uid })
            setCreating(false)
            await load()
          }}
        />
      )}

      <div className="card stack">
        <div className="btn-row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>Modelos salvos</h3>
          {!creating && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setCreating(true)}
            >
              Criar novo
            </button>
          )}
        </div>

        {rows == null ? (
          !err && <p className="muted">Carregando catálogo…</p>
        ) : rows.length === 0 ? (
          <p className="muted small">Nenhum modelo ainda.</p>
        ) : (
          <ul className="training-list">
            {rows.map((t) => (
              <li key={t.id} className="training-item">
                <div className="training-row training-row--rich">
                  <div className="training-row-inner">
                    <div className="training-card-head">
                      <strong className="training-card-title">{t.title}</strong>
                      {t.trainingWeekdays?.length ? (
                        <span className="pill pill-day">
                          {weekdaysToShort(t.trainingWeekdays)}
                        </span>
                      ) : null}
                    </div>
                    <p className="training-card-objective muted small">
                      {t.prescription?.objective || 'Sem objetivo definido.'}
                    </p>
                    <div className="btn-row item-actions">
                      <ConfirmButton
                        label="Excluir"
                        confirmLabel="Excluir modelo?"
                        disabled={busy}
                        onConfirm={() => void remove(t.id)}
                      />
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
