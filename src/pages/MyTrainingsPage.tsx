import { useEffect, useMemo, useState } from 'react'
import { CoachTrainingCatalog } from '../components/CoachTrainingCatalog'
import { StaffWeekView } from '../components/StaffWeekView'
import {
  TrainingListCard,
  type TrainingListRow,
} from '../components/TrainingListCard'
import { useAuth } from '../contexts/useAuth'
import { listCompletionsForUser, listTrainingsForUser } from '../services/db'
import type { Training, TrainingCompletion } from '../types/models'
import { findCompletion, trainingWeekdaysOf } from '../utils/completions'
import { todayKey, weekDays } from '../utils/dates'
import { friendlyError } from '../utils/errors'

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
  const [tab, setTab] = useState<Tab>(isManagement ? 'jogadores' : 'meus')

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
        <OwnTrainings uid={profile.uid} />
      )}
    </div>
  )
}

function OwnTrainings({ uid }: { uid: string }) {
  const [rows, setRows] = useState<TrainingListRow[] | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([listTrainingsForUser(uid), listCompletionsForUser(uid)])
      .then(([trainings, completions]) => {
        if (alive) setRows(buildRows(trainings, completions))
      })
      .catch((e) => {
        if (alive) setErr(friendlyError(e, 'Erro ao carregar treinos.'))
      })
    return () => {
      alive = false
    }
  }, [uid])

  const todayWd = new Date().getDay()
  const plan = useMemo(() => schedule(rows ?? [], todayWd), [rows, todayWd])

  if (err) {
    return (
      <p className="error-text" role="alert">
        {err}
      </p>
    )
  }
  if (!rows) return <p className="muted">Carregando treinos…</p>
  if (rows.length === 0) {
    return (
      <div className="empty-state card">
        <h3 className="empty-state-title">Nenhum treino prescrito</h3>
        <p className="muted small">
          Quando o preparador definir treinos para você, eles aparecerão aqui
          com exercício, dias, séries e objetivo.
        </p>
      </div>
    )
  }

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
