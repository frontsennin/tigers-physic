import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { weekdaysToShort } from '../data/workoutCatalog'
import {
  addTraining,
  deleteTraining,
  listCompletionsForUser,
  listTrainingsForUser,
  listTrainingTemplatesForCoach,
  updateTraining,
  type TrainingInput,
} from '../services/db'
import type {
  Training,
  TrainingCompletion,
  TrainingTemplate,
} from '../types/models'
import { dateKeyFromMs, weekdayFromMs } from '../utils/dates'
import { friendlyError } from '../utils/errors'
import { isFreeExercise, isSelfMade } from '../utils/ownTraining'
import {
  EMPTY_TRAINING_FORM,
  fieldsFromTraining,
  valuesFromFields,
  type TrainingFormFields,
  type TrainingFormValues,
} from '../utils/trainingForm'
import { ConfirmButton } from './ConfirmButton'
import { FreeExerciseList } from './FreeExerciseList'
import { OwnTrainingForm } from './OwnTrainingForm'
import { TrainingForm } from './TrainingForm'

type Editor =
  | { kind: 'create'; initial: TrainingFormFields }
  | { kind: 'edit'; training: Training }

export function AthleteTrainings({
  uid,
  coachUid,
}: {
  uid: string
  /** Preenchido só quando quem vê é preparador. */
  coachUid: string | null
}) {
  const [list, setList] = useState<Training[] | null>(null)
  const [free, setFree] = useState<TrainingCompletion[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [catalogOpen, setCatalogOpen] = useState(false)

  const load = useCallback(
    () =>
      Promise.all([listTrainingsForUser(uid), listCompletionsForUser(uid)])
        .then(([trainings, completions]) => {
          setList(trainings)
          setFree(completions.filter(isFreeExercise))
        })
        .catch((e) => setErr(friendlyError(e, 'Erro ao carregar treinos.'))),
    [uid],
  )

  useEffect(() => {
    void load()
  }, [load])

  async function create(values: TrainingFormValues) {
    if (!coachUid) return
    const now = Date.now()
    await addTraining({
      ...values,
      userId: uid,
      createdBy: coachUid,
      scheduledAt: now,
      weekday: weekdayFromMs(now),
      dateKey: dateKeyFromMs(now),
    })
    setEditor(null)
    setCatalogOpen(false)
    await load()
  }

  async function saveEdit(id: string, values: TrainingInput) {
    await updateTraining(id, values)
    setEditor(null)
    await load()
  }

  async function run(action: () => Promise<void>, failure: string) {
    setErr(null)
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setErr(friendlyError(e, failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="stack-lg">
      <div className="card stack">
        <div className="btn-row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>Treinos</h3>
          {coachUid && !editor && (
            <div className="btn-row">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setCatalogOpen((v) => !v)}
                disabled={busy}
              >
                Usar do catálogo
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() =>
                  setEditor({ kind: 'create', initial: EMPTY_TRAINING_FORM })
                }
                disabled={busy}
              >
                Criar novo
              </button>
            </div>
          )}
        </div>
        <p className="muted small">
          Treinos prescritos e dias sugeridos de execução.
        </p>
      </div>

      {err && (
        <p className="error-text" role="alert">
          {err}
        </p>
      )}

      {coachUid && catalogOpen && !editor && (
        <CatalogPicker
          coachUid={coachUid}
          busy={busy}
          onClose={() => setCatalogOpen(false)}
          onAssign={(t) =>
            void run(
              () => create(valuesFromFields(fieldsFromTraining(t))),
              'Não foi possível atribuir o treino.',
            )
          }
          onEdit={(t) =>
            setEditor({ kind: 'create', initial: fieldsFromTraining(t) })
          }
        />
      )}

      {editor?.kind === 'create' && (
        <TrainingForm
          title="Novo treino"
          submitLabel="Agendar treino"
          initial={editor.initial}
          onSubmit={create}
          onCancel={() => setEditor(null)}
        />
      )}

      {list == null ? (
        !err && <p className="muted">Carregando treinos…</p>
      ) : list.length === 0 ? (
        <p className="muted small">Nenhum treino prescrito ainda.</p>
      ) : (
        <ul className="training-list">
          {list.map((t) =>
            editor?.kind === 'edit' && editor.training.id === t.id ? (
              <li key={t.id}>
                {t.exercises ? (
                  <OwnTrainingForm
                    initial={t}
                    onSubmit={(values) => saveEdit(t.id, values)}
                    onCancel={() => setEditor(null)}
                  />
                ) : (
                  <TrainingForm
                    title="Editar treino"
                    submitLabel="Salvar alterações"
                    initial={fieldsFromTraining(t)}
                    onSubmit={(values) => saveEdit(t.id, values)}
                    onCancel={() => setEditor(null)}
                  />
                )}
              </li>
            ) : (
              <li key={t.id} className="training-item stack">
                <Link to={`/treinos/${t.id}`} className="training-row">
                  <div>
                    <strong>{t.title}</strong>
                    <div className="muted small">
                      {weekdaysToShort(t.trainingWeekdays ?? [t.weekday])}
                      {isSelfMade(t) ? ' · montado pelo atleta' : ''}
                    </div>
                  </div>
                  <span className="chev">›</span>
                </Link>
                {coachUid && (
                  <div className="btn-row item-actions">
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={busy}
                      onClick={() => setEditor({ kind: 'edit', training: t })}
                      aria-label={`Editar ${t.title}`}
                    >
                      Editar
                    </button>
                    <ConfirmButton
                      label="Excluir"
                      confirmLabel="Excluir treino?"
                      disabled={busy}
                      onConfirm={() =>
                        void run(async () => {
                          await deleteTraining(t.id)
                          await load()
                        }, 'Não foi possível excluir o treino.')
                      }
                    />
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      )}

      {free.length > 0 && (
        <>
          <h3>Exercícios avulsos</h3>
          <FreeExerciseList items={free} />
        </>
      )}
    </section>
  )
}

function CatalogPicker({
  coachUid,
  busy,
  onClose,
  onAssign,
  onEdit,
}: {
  coachUid: string
  busy: boolean
  onClose: () => void
  onAssign: (t: TrainingTemplate) => void
  onEdit: (t: TrainingTemplate) => void
}) {
  const [rows, setRows] = useState<TrainingTemplate[] | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    listTrainingTemplatesForCoach(coachUid)
      .then((r) => {
        if (alive) setRows(r)
      })
      .catch((e) => {
        if (alive) setErr(friendlyError(e, 'Erro ao carregar catálogo.'))
      })
    return () => {
      alive = false
    }
  }, [coachUid])

  return (
    <div className="card stack">
      <div className="btn-row" style={{ justifyContent: 'space-between' }}>
        <h4 style={{ margin: 0 }}>Catálogo</h4>
        <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>
          Fechar
        </button>
      </div>
      {err ? (
        <p className="error-text" role="alert">
          {err}
        </p>
      ) : rows == null ? (
        <p className="muted">Carregando modelos…</p>
      ) : rows.length === 0 ? (
        <p className="muted small">Nenhum modelo no catálogo ainda.</p>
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
                  <p className="muted small">
                    {t.prescription?.objective || 'Sem objetivo definido.'}
                  </p>
                  <div className="btn-row">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => onAssign(t)}
                      disabled={busy}
                    >
                      Atribuir
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => onEdit(t)}
                      disabled={busy}
                    >
                      Editar antes
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
