import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { weekdaysToShort } from '../data/workoutCatalog'
import {
  listCompletionsForUser,
  listProfiles,
  listTrainingsForUser,
} from '../services/db'
import type { Training, TrainingCompletion } from '../types/models'
import {
  findCompletion,
  isScheduledOn,
  trainingWeekdaysOf,
  weekAdherence,
} from '../utils/completions'
import { todayKey, weekDays } from '../utils/dates'
import { friendlyError } from '../utils/errors'
import { isFreeExercise, isSelfMade } from '../utils/ownTraining'

const WD_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

type Player = {
  uid: string
  displayName: string
  trainings: Training[]
  completions: TrainingCompletion[]
}

type Day = ReturnType<typeof weekDays>[number]

async function loadPlayers(): Promise<Player[]> {
  const athletes = (await listProfiles())
    .filter((p) => p.role === 'jogador')
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'))
  return Promise.all(
    athletes.map(async (p) => {
      const [trainings, completions] = await Promise.all([
        listTrainingsForUser(p.uid),
        listCompletionsForUser(p.uid),
      ])
      trainings.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
      return {
        uid: p.uid,
        displayName: p.displayName || 'Atleta',
        trainings,
        completions,
      }
    }),
  )
}

/** Semana de cada atleta, para a comissão. */
export function StaffWeekView() {
  const [players, setPlayers] = useState<Player[] | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    loadPlayers()
      .then((p) => {
        if (alive) setPlayers(p)
      })
      .catch((e) => {
        if (alive) setErr(friendlyError(e, 'Erro ao carregar jogadores.'))
      })
    return () => {
      alive = false
    }
  }, [])

  if (err) {
    return (
      <p className="error-text" role="alert">
        {err}
      </p>
    )
  }
  if (!players) return <p className="muted">Carregando jogadores…</p>
  if (players.length === 0) {
    return (
      <div className="empty-state card">
        <h3 className="empty-state-title">Sem atletas</h3>
        <p className="muted small">
          Nenhum jogador encontrado para exibir treinos.
        </p>
      </div>
    )
  }

  const now = new Date()
  const days = weekDays(now)

  return (
    <div className="stack-lg">
      <div>
        <h3>Semana dos atletas</h3>
        <p className="muted small">
          Aderência: treinos feitos entre os previstos até agora. O treino de
          hoje só conta depois de feito.
        </p>
      </div>
      {players.map((p) => (
        <PlayerWeek key={p.uid} player={p} days={days} now={now} />
      ))}
    </div>
  )
}

function PlayerWeek({
  player,
  days,
  now,
}: {
  player: Player
  days: Day[]
  now: Date
}) {
  // A aderência mede só o que o preparador prescreveu.
  const prescribed = player.trainings.filter((t) => !isSelfMade(t))
  const { done, due } = weekAdherence(prescribed, player.completions, now)
  const pct = due > 0 ? Math.round((done / due) * 100) : null
  const today = todayKey()
  const free = player.completions.filter(
    (c) =>
      isFreeExercise(c) &&
      c.dateKey >= days[0].dateKey &&
      c.dateKey <= days[6].dateKey,
  )

  return (
    <div className="card stack">
      <div className="staff-week-head">
        <Link to={`/atletas/${player.uid}?tab=treinos`}>
          <strong>{player.displayName}</strong>
        </Link>
        {prescribed.length > 0 && (
          <span className="small">
            {pct == null ? (
              <span className="muted">Nada previsto até agora</span>
            ) : (
              <>
                <strong>{pct}%</strong>{' '}
                <span className="muted">
                  ({done} de {due})
                </span>
              </>
            )}
          </span>
        )}
      </div>

      {pct != null && (
        <div
          className="meter"
          role="meter"
          aria-label={`Aderência de ${player.displayName}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className="meter-fill" style={{ width: `${pct}%` }} />
        </div>
      )}

      {player.trainings.length === 0 ? (
        <p className="muted small">Sem treinos prescritos.</p>
      ) : (
        <div className="staff-week-table-wrap">
          <table
            className="staff-week-table"
            aria-label={`Semana de ${player.displayName}`}
          >
            <colgroup>
              <col className="staff-col-title" />
              {days.map((d) => (
                <col key={d.dateKey} className="staff-col-day" />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="staff-th staff-th-title">
                  Treinos
                </th>
                {days.map((d) => (
                  <th
                    key={d.dateKey}
                    scope="col"
                    className={
                      d.dateKey === today
                        ? 'staff-th staff-th-day staff-th-day--today'
                        : 'staff-th staff-th-day'
                    }
                  >
                    {WD_SHORT[d.weekday]} {d.dateKey.slice(8)}/
                    {d.dateKey.slice(5, 7)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {player.trainings.map((t) => {
                const week = player.completions.filter(
                  (c) =>
                    c.trainingId === t.id &&
                    c.dateKey >= days[0].dateKey &&
                    c.dateKey <= days[6].dateKey,
                )
                return (
                  <tr key={t.id} className="staff-tr">
                    <th scope="row" className="staff-td staff-td-title">
                      <div className="staff-week-title">
                        <Link to={`/treinos/${t.id}`}>
                          <strong>{t.title}</strong>
                        </Link>
                        <div className="muted small">
                          {weekdaysToShort(trainingWeekdaysOf(t))}
                          {isSelfMade(t) ? ' · montado pelo atleta' : ''}
                          {week.some((c) => c.athleteNotes)
                            ? ' · com observação'
                            : ''}
                          {week.some((c) => c.mediaUrls.length)
                            ? ' · com mídia'
                            : ''}
                        </div>
                      </div>
                    </th>
                    {days.map((d) => (
                      <td key={d.dateKey} className="staff-td staff-td-day">
                        <DayCell
                          day={d}
                          today={today}
                          scheduled={!isSelfMade(t) && isScheduledOn(t, d)}
                          done={Boolean(
                            findCompletion(player.completions, t.id, d.dateKey)
                              ?.completed,
                          )}
                        />
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {free.length > 0 && (
        <p className="muted small">
          <strong>Avulsos na semana:</strong>{' '}
          {free
            .map(
              (c) =>
                `${c.title || 'Exercício'} (${c.dateKey.slice(8)}/${c.dateKey.slice(5, 7)}${c.mediaUrls.length ? ', com foto' : ''})`,
            )
            .join(' · ')}
        </p>
      )}
    </div>
  )
}

function DayCell({
  day,
  today,
  scheduled,
  done,
}: {
  day: Day
  today: string
  scheduled: boolean
  done: boolean
}) {
  if (done) return <span className="staff-cell pill pill-done">Feito</span>
  if (!scheduled) return <span className="staff-cell staff-cell--off">—</span>
  if (day.dateKey < today) {
    return <span className="staff-cell pill pill-lost">Perdido</span>
  }
  if (day.dateKey === today) {
    return <span className="staff-cell pill pill-pending">Pendente</span>
  }
  return <span className="staff-cell pill pill-muted">Previsto</span>
}
