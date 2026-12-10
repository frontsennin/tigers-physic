import { type ChangeEvent, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ConfirmButton } from '../components/ConfirmButton'
import { ExerciseList } from '../components/ExerciseList'
import { MediaGrid } from '../components/MediaGrid'
import { OwnTrainingForm } from '../components/OwnTrainingForm'
import { useAuth } from '../contexts/useAuth'
import { modeLabel, weekdaysToShort } from '../data/workoutCatalog'
import {
  deleteTraining,
  getTraining,
  listCompletionsForTraining,
  saveCompletion,
  updateTraining,
} from '../services/db'
import { uploadTrainingEvidence } from '../services/storage'
import {
  ANALYSIS_CATEGORIES,
  type Training,
  type TrainingCompletion,
} from '../types/models'
import { completionDocId, findCompletion } from '../utils/completions'
import {
  canMarkTrainingFromPlan,
  formatDateKey,
  formatSchedule,
  todayKey,
} from '../utils/dates'
import { friendlyError } from '../utils/errors'
import { isSelfMade } from '../utils/ownTraining'

type Loaded = { training: Training; completions: TrainingCompletion[] }

const HISTORY_LIMIT = 12

export function TrainingDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user, isManagement } = useAuth()
  const [state, setState] = useState<{
    id: string
    data: Loaded | null
    err: string | null
  } | null>(null)

  useEffect(() => {
    if (!id) return
    let alive = true
    ;(async () => {
      try {
        const training = await getTraining(id)
        const completions = training
          ? await listCompletionsForTraining(id, training.userId)
          : []
        if (!alive) return
        setState({
          id,
          data: training && { training, completions },
          err: training ? null : 'Este treino não existe mais.',
        })
      } catch (e) {
        if (!alive) return
        setState({
          id,
          data: null,
          err: friendlyError(e, 'Não foi possível carregar o treino.'),
        })
      }
    })()
    return () => {
      alive = false
    }
  }, [id])

  if (!id || !user) return <Navigate to="/treinos" replace />
  if (state?.id !== id) {
    return <div className="page-padding muted">Carregando…</div>
  }
  if (!state.data) {
    return (
      <div className="page-padding stack">
        <p className="error-text" role="alert">
          {state.err}
        </p>
        <Link to="/treinos" className="back-link">
          ← Voltar aos treinos
        </Link>
      </div>
    )
  }

  const isOwner = user.uid === state.data.training.userId
  if (!isOwner && !isManagement) return <Navigate to="/treinos" replace />

  return <TrainingDetail key={id} {...state.data} isOwner={isOwner} />
}

function TrainingDetail({
  training: initialTraining,
  completions: initialCompletions,
  isOwner,
}: Loaded & { isOwner: boolean }) {
  const today = todayKey()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [tr, setTr] = useState(initialTraining)
  const [editing, setEditing] = useState(false)
  const [completions, setCompletions] = useState(initialCompletions)
  const current = findCompletion(completions, tr.id, today)
  const [notes, setNotes] = useState(current?.athleteNotes ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const completed = current?.completed ?? false
  const mediaUrls = current?.mediaUrls ?? []
  const scheduledToday = canMarkTrainingFromPlan(tr)
  // O treino do próprio atleta pode ser feito em qualquer dia.
  const ownTraining = isOwner && isSelfMade(tr)
  const canEdit = isOwner && (scheduledToday || ownTraining)
  const history = completions
    .filter(
      (c) =>
        c.dateKey < today &&
        (c.completed || c.athleteNotes || c.mediaUrls.length > 0),
    )
    .slice(0, HISTORY_LIMIT)

  /** Grava a execução de hoje; a tela muda na hora e volta atrás se falhar. */
  async function save(
    patch: { completed?: boolean; mediaUrls?: string[] },
    failure: string,
  ) {
    if (!canEdit) return
    const nextCompleted = patch.completed ?? completed
    const next: TrainingCompletion = {
      id: current?.id ?? completionDocId(tr.id, tr.userId, today),
      trainingId: tr.id,
      userId: tr.userId,
      dateKey: today,
      completed: nextCompleted,
      completedAt: current?.completedAt ?? null,
      mediaUrls: patch.mediaUrls ?? mediaUrls,
      athleteNotes: notes.trim() ? notes : null,
      updatedAt: Date.now(),
    }
    const previous = completions
    setErr(null)
    setCompletions([next, ...previous.filter((c) => c.id !== next.id)])
    try {
      await saveCompletion({
        id: next.id,
        trainingId: next.trainingId,
        userId: next.userId,
        dateKey: next.dateKey,
        completed: next.completed,
        completedChanged: nextCompleted !== completed,
        mediaUrls: next.mediaUrls,
        athleteNotes: next.athleteNotes,
        displayName: profile?.displayName ?? '',
      })
    } catch (e) {
      setErr(friendlyError(e, failure))
      try {
        setCompletions(await listCompletionsForTraining(tr.id, tr.userId))
      } catch {
        setCompletions(previous)
      }
    }
  }

  async function onToggle(next: boolean) {
    setBusy(true)
    await save({ completed: next }, 'Não foi possível salvar o check.')
    setBusy(false)
  }

  async function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const files = Array.from(input.files ?? [])
    if (!files.length || !canEdit) return
    setBusy(true)
    setErr(null)
    try {
      const urls = [...mediaUrls]
      for (const f of files) {
        urls.push(await uploadTrainingEvidence(tr.userId, tr.id, f))
      }
      await save({ mediaUrls: urls }, 'Não foi possível salvar a mídia.')
    } catch (e) {
      setErr(friendlyError(e, 'Falha no envio da mídia. Tente novamente.'))
    } finally {
      setBusy(false)
      input.value = ''
    }
  }

  async function removeMedia(url: string) {
    setBusy(true)
    await save(
      { mediaUrls: mediaUrls.filter((u) => u !== url) },
      'Não foi possível remover a mídia.',
    )
    setBusy(false)
  }

  // Sem `busy`: sair do campo clicando no check não pode engolir o clique.
  function saveNotes() {
    if (notes.trim() === (current?.athleteNotes ?? '').trim()) return
    void save({}, 'Não foi possível salvar as observações.')
  }

  async function removeTraining() {
    setBusy(true)
    setErr(null)
    try {
      await deleteTraining(tr.id)
      navigate('/treinos', { replace: true })
    } catch (e) {
      setErr(friendlyError(e, 'Não foi possível excluir o treino.'))
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <div className="page-padding">
        <OwnTrainingForm
          initial={tr}
          onCancel={() => setEditing(false)}
          onSubmit={async (values) => {
            await updateTraining(tr.id, values)
            setTr({ ...tr, ...values })
            setEditing(false)
          }}
        />
      </div>
    )
  }

  return (
    <div className="page-padding stack-lg">
      <TrainingHeader
        training={tr}
        backTo={isOwner ? '/treinos' : `/atletas/${tr.userId}?tab=treinos`}
        backLabel={isOwner ? 'Voltar aos treinos' : 'Voltar ao atleta'}
      />

      {ownTraining && (
        <div className="btn-row">
          {tr.exercises && (
            <button
              type="button"
              className="btn-ghost"
              disabled={busy}
              onClick={() => setEditing(true)}
            >
              Editar treino
            </button>
          )}
          <ConfirmButton
            label="Excluir treino"
            confirmLabel="Excluir mesmo?"
            disabled={busy}
            onConfirm={() => void removeTraining()}
          />
        </div>
      )}

      {tr.exercises && (
        <div className="card stack">
          <h3>Exercícios</h3>
          <ExerciseList exercises={tr.exercises} />
        </div>
      )}

      <Prescription training={tr} />

      {tr.description && !tr.prescription && (
        <article className="card prose">{tr.description}</article>
      )}

      {err && (
        <p className="error-text" role="alert">
          {err}
        </p>
      )}

      <section className="card stack">
        <h3>Execução de hoje</h3>
        {isOwner ? (
          <>
            {!canEdit && (
              <p className="muted small">
                Este treino não está previsto para hoje. O check fica disponível
                nos dias prescritos.
              </p>
            )}
            {canEdit && (
              <div className="toggle-row">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={completed}
                    disabled={busy}
                    onChange={(e) => void onToggle(e.target.checked)}
                  />
                  <span className="toggle-track" aria-hidden>
                    <span className="toggle-thumb" />
                  </span>
                  <span className="toggle-label">
                    {completed ? 'Treino realizado' : 'Marcar como realizado'}
                  </span>
                </label>
                {completed && (
                  <span className="pill pill-done">
                    {mediaUrls.length > 0
                      ? '10 pontos no dia'
                      : '5 pontos no dia'}
                  </span>
                )}
              </div>
            )}
            {canEdit && (
              <div className="stack">
                <label className="field">
                  <span>Observações</span>
                  <textarea
                    rows={4}
                    placeholder="Ex.: percepção de esforço, dores, lesões, ajustes…"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    onBlur={saveNotes}
                  />
                  <span className="muted small">
                    Salvamos automaticamente quando você sai do campo.
                  </span>
                </label>

                <div className="upload-row">
                  <div>
                    <div className="muted small">Evidência (foto/vídeo)</div>
                    <div className="muted small">
                      {mediaUrls.length > 0
                        ? `${mediaUrls.length} arquivo(s) anexado(s)`
                        : 'Com mídia, o dia vale 10 pontos.'}
                    </div>
                  </div>
                  <label
                    className={
                      busy ? 'upload-btn upload-btn--disabled' : 'upload-btn'
                    }
                  >
                    <input
                      type="file"
                      accept="image/*,video/*"
                      multiple
                      disabled={busy}
                      onChange={(e) => void onFiles(e)}
                    />
                    {busy ? 'Aguarde…' : 'Anexar mídia'}
                  </label>
                </div>
                <MediaGrid
                  urls={mediaUrls}
                  disabled={busy}
                  onRemove={(u) => void removeMedia(u)}
                />
              </div>
            )}
          </>
        ) : (
          <>
            <p className="small">
              Status:{' '}
              <strong>
                {completed
                  ? 'Realizado'
                  : scheduledToday
                    ? 'Pendente'
                    : 'Não previsto para hoje'}
              </strong>
            </p>
            {current?.athleteNotes && (
              <p className="training-athlete-notes">{current.athleteNotes}</p>
            )}
            <MediaGrid urls={mediaUrls} />
            <p className="muted small">
              O check é feito pelo atleta, no próprio login.
            </p>
          </>
        )}
      </section>

      <section className="card stack">
        <h3>Histórico</h3>
        {history.length === 0 ? (
          <p className="muted small">Nenhuma execução anterior.</p>
        ) : (
          <ul className="history-list">
            {history.map((c) => (
              <li key={c.id} className="history-item">
                <div className="history-head">
                  <strong>{formatDateKey(c.dateKey)}</strong>
                  <span
                    className={c.completed ? 'pill pill-done' : 'pill pill-muted'}
                  >
                    {c.completed ? 'Feito' : 'Sem check'}
                  </span>
                </div>
                {c.athleteNotes && (
                  <p className="muted small">{c.athleteNotes}</p>
                )}
                <MediaGrid urls={c.mediaUrls} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function TrainingHeader({
  training: tr,
  backTo,
  backLabel,
}: {
  training: Training
  backTo: string
  backLabel: string
}) {
  const focus = tr.linkedCategories.map(
    (c) => ANALYSIS_CATEGORIES.find((x) => x.id === c)?.label ?? c,
  )
  const days = tr.trainingWeekdays?.length
    ? weekdaysToShort(tr.trainingWeekdays).split(', ')
    : null

  return (
    <header className="training-detail-hero">
      <Link to={backTo} className="training-detail-back">
        ← {backLabel}
      </Link>
      <h1 className="training-detail-title">{tr.title}</h1>
      <div className="training-detail-meta">
        <div className="training-detail-meta-block">
          <span className="training-detail-meta-label">
            {days ? 'Dias para executar' : 'Agendamento'}
          </span>
          <div className="training-detail-chip-row">
            {days ? (
              days.map((label) => (
                <span key={label} className="pill">
                  {label.trim()}
                </span>
              ))
            ) : (
              <span className="pill pill-muted">
                {formatSchedule(tr.scheduledAt)}
              </span>
            )}
          </div>
        </div>
        {focus.length > 0 && (
          <div className="training-detail-meta-block">
            <span className="training-detail-meta-label">Foco do treino</span>
            <div className="training-detail-chip-row">
              {focus.map((label) => (
                <span key={label} className="pill pill-soft">
                  {label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

function Prescription({ training }: { training: Training }) {
  const rx = training.prescription
  if (!rx) return null

  const rows: [string, string | null | undefined][] = [
    ['Séries', String(rx.sets)],
    ['Repetições / tempo', rx.repsOrDuration],
    ['Carga / intensidade', rx.loadNote],
    ['Descanso', rx.restBetweenSets],
    ['RPE / zona', rx.rpeTarget],
    ['Objetivo', rx.objective],
    ['Equipamento', rx.equipment],
    ['Notas extras', rx.coachNotesExtra],
    ['Modo', modeLabel(rx.mode)],
  ]

  return (
    <div className="card stack prescription-card">
      <h3>Prescrição</h3>
      <dl className="prescription-dl">
        {rows.map(([label, value]) =>
          value?.trim() ? (
            <div key={label} style={{ display: 'contents' }}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </div>
  )
}
