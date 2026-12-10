import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CoachTrainingCatalog } from '../components/CoachTrainingCatalog'
import { FreeExerciseForm } from '../components/FreeExerciseForm'
import { FreeExerciseList } from '../components/FreeExerciseList'
import { OwnTrainingForm } from '../components/OwnTrainingForm'
import { StaffWeekView } from '../components/StaffWeekView'
import {
  TrainingListCard,
  type TrainingListRow,
} from '../components/TrainingListCard'
import { useAuth } from '../contexts/useAuth'
import {
  addTraining,
  deleteFreeExercise,
  listCompletionsForUser,
  listTrainingsForUser,
  type TrainingInput,
} from '../services/db'
import type { Training, TrainingCompletion, UserProfile } from '../types/models'
import { findCompletion, trainingWeekdaysOf } from '../utils/completions'
import { dateKeyFromMs, todayKey, weekDays, weekdayFromMs } from '../utils/dates'
import { friendlyError } from '../utils/errors'
import { isFreeExercise } from '../utils/ownTraining'

type Tab = 'meus' | 'catalogo' | 'jogadores'

const WD_LONG = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

function buildRows(
  trainings: Training[],
  completions: TrainingCompletion[],
): TrainingListRow[] {
  const today = todayKey()
  const week = weekDays(new Date())
  return trainings.map((training) => ({
    training,
    today: findCompletion(completions, training.id, today),
    weekDone: week.filter(
      (d) => findCompletion(completions, training.id, d.dateKey)?.completed,
    ).length,
    weekTotal: trainingWeekdaysOf(training).length,
  }))
}

/** Hoje primeiro (pendentes no topo); o resto pelo próximo dia de execução. */
function schedule(rows: TrainingListRow[], todayWd: number) {
  const sorted = [...rows].sort(
    (a, b) =>
      Number(Boolean(a.today?.completed)) - Number(Boolean(b.today?.completed)) ||
      a.training.title.localeCompare(b.training.title, 'pt-BR'),
  )
  const isToday = (r: TrainingListRow) =>
    trainingWeekdaysOf(r.training).includes(todayWd)
  const later = sorted.filter((r) => !isToday(r))

  const upcoming: { weekday: number; rows: TrainingListRow[] }[] = []
  const placed = new Set<string>()
  for (let i = 1; i <= 7; i++) {
    const weekday = (todayWd + i) % 7
    const group = later.filter(
      (r) =>
        !placed.has(r.training.id) &&
        trainingWeekdaysOf(r.training).includes(weekday),
    )
    group.forEach((r) => placed.add(r.training.id))
    if (group.length) upcoming.push({ weekday, rows: group })
  }
  return { today: sorted.filter(isToday), upcoming }
}

export function MyTrainingsPage() {
  const { profile, isPreparador, isManagement } = useAuth()
  const [search] = useSearchParams()
  const [tab, setTab] = useState<Tab>(
    isManagement && !search.has('novo') ? 'jogadores' : 'meus',
  )

  if (!profile) {
    return (
      <div className="page-padding">
        <p className="muted">Não foi possível carregar seu perfil.</p>
      </div>
    )
  }

  const tabs: { id: Tab; label: string }[] = [
    ...(isManagement ? [{ id: 'jogadores' as const, label: 'Atletas' }] : []),
    ...(isPreparador ? [{ id: 'catalogo' as const, label: 'Catálogo' }] : []),
    { id: 'meus', label: 'Meus treinos' },
  ]

  return (
    <div className="page-padding stack-lg">
      <h2 className="my-trainings-title">
        {isManagement ? 'Treinos' : 'Meus treinos'}
      </h2>

      {tabs.length > 1 && (
        <div className="segmented">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              className={tab === t.id ? 'seg seg--on' : 'seg'}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {isManagement && tab === 'jogadores' ? (
        <StaffWeekView />
      ) : isPreparador && tab === 'catalogo' ? (
        <CoachTrainingCatalog />
      ) : (
        <OwnTrainings profile={profile} />
      )}
    </div>
  )
}

function OwnTrainings({ profile }: { profile: UserProfile }) {
  const uid = profile.uid
  const [search, setSearch] = useSearchParams()
  const creating = search.get('novo')
  const open = (what: 'treino' | 'exercicio') => setSearch({ novo: what })
  const close = () => setSearch({}, { replace: true })

  const [rows, setRows] = useState<TrainingListRow[] | null>(null)
  const [free, setFree] = useState<TrainingCompletion[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    () =>
      Promise.all([listTrainingsForUser(uid), listCompletionsForUser(uid)])
        .then(([trainings, completions]) => {
          setRows(buildRows(trainings, completions))
          setFree(completions.filter(isFreeExercise))
        })
        .catch((e) => setErr(friendlyError(e, 'Erro ao carregar treinos.'))),
    [uid],
  )

  useEffect(() => {
    void load()
  }, [load])

  async function createTraining(values: TrainingInput) {
    const now = Date.now()
    await addTraining({
      ...values,
      userId: uid,
      createdBy: uid,
      scheduledAt: now,
      weekday: weekdayFromMs(now),
      dateKey: dateKeyFromMs(now),
    })
    close()
    setOk('Treino criado.')
    await load()
  }

  async function removeFree(item: TrainingCompletion) {
    setErr(null)
    setOk(null)
    setBusy(true)
    try {
      await deleteFreeExercise(item, profile.displayName)
      await load()
    } catch (e) {
      setErr(friendlyError(e, 'Não foi possível excluir o registro.'))
    } finally {
      setBusy(false)
    }
  }

  if (creating === 'treino') {
    return <OwnTrainingForm onSubmit={createTraining} onCancel={close} />
  }
  if (creating === 'exercicio') {
    return (
      <FreeExerciseForm
        profile={profile}
        onCancel={close}
        onSaved={() => {
          close()
          setOk('Exercício registrado.')
          void load()
        }}
      />
    )
  }

  return (
    <div className="stack-lg">
      <div className="own-actions">
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            setOk(null)
            open('exercicio')
          }}
        >
          Registrar exercício
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setOk(null)
            open('treino')
          }}
        >
          Montar meu treino
        </button>
      </div>

      {(err || ok) && (
        <p
          className={err ? 'flash error-text' : 'flash'}
          role={err ? 'alert' : 'status'}
        >
          {err ?? ok}
        </p>
      )}

      {rows == null ? (
        !err && <p className="muted">Carregando treinos…</p>
      ) : rows.length === 0 ? (
        <div className="empty-state card">
          <h3 className="empty-state-title">Nenhum treino ainda</h3>
          <p className="muted small">
            Os treinos do preparador aparecem aqui. Você também pode montar o
            seu.
          </p>
        </div>
      ) : (
        <TrainingSchedule rows={rows} />
      )}

      {free.length > 0 && (
        <section aria-labelledby="avulsos-heading" className="stack">
          <h3 id="avulsos-heading" className="training-section-title">
            Exercícios avulsos
          </h3>
          <FreeExerciseList
            items={free}
            busy={busy}
            onDelete={(c) => void removeFree(c)}
          />
        </section>
      )}
    </div>
  )
}

function TrainingSchedule({ rows }: { rows: TrainingListRow[] }) {
  const todayWd = new Date().getDay()
  const plan = useMemo(() => schedule(rows, todayWd), [rows, todayWd])

  return (
    <div className="my-trainings-sections stack-lg">
      <section
        className="training-schedule-section training-schedule-section--today"
        aria-labelledby="treino-do-dia-heading"
      >
        <h3
          id="treino-do-dia-heading"
          className="training-section-title training-section-title--today"
        >
          Treino do dia
        </h3>
        {plan.today.length === 0 ? (
          <p className="training-section-empty training-section-empty--today muted small">
            Nenhum treino prescrito para <strong>{WD_LONG[todayWd]}</strong>.
            Confira a fila abaixo.
          </p>
        ) : (
          <ul className="training-list training-list--spaced training-list--today">
            {plan.today.map((row) => (
              <li key={row.training.id} className="training-item">
                <TrainingListCard row={row} isToday />
              </li>
            ))}
          </ul>
        )}
      </section>

      {plan.upcoming.length > 0 && (
        <section
          className="training-schedule-section"
          aria-labelledby="proximos-treinos-heading"
        >
          <h3 id="proximos-treinos-heading" className="training-section-title">
            Próximos treinos
          </h3>
          <div className="stack-lg">
            {plan.upcoming.map((g) => (
              <div key={g.weekday} className="training-subsection">
                <h4 className="training-subsection-title">
                  {WD_LONG[g.weekday]}
                </h4>
                <ul className="training-list training-list--spaced">
                  {g.rows.map((row) => (
                    <li key={row.training.id} className="training-item">
                      <TrainingListCard row={row} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
