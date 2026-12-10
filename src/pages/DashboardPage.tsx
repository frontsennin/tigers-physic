import { Link } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../contexts/useAuth'
import {
  listAnalysesForUser,
  listCompletionsForUser,
  listDailyPointsRange,
  listTrainingsForUser,
} from '../services/db'
import { showAnalysesInOwnNav, type UserProfile } from '../types/models'
import { analysisCategoryLabel, formatAnalysisMeasure } from '../utils/analysisDisplay'
import {
  dailyPointsFor,
  findCompletion,
  trainingWeekdaysOf,
} from '../utils/completions'
import { dateKeyFromMs, startOfWeekMonday, todayKey } from '../utils/dates'
import { friendlyError } from '../utils/errors'
import { RankingSummaryRow } from '../components/RankingSummaryRow'

export function DashboardPage() {
  const { profile } = useAuth()
  return profile ? <Dashboard profile={profile} /> : null
}

function Dashboard({ profile }: { profile: UserProfile }) {
  const { isManagement, isPreparador } = useAuth()

  const [today, setToday] = useState<{
    /** Próximo pendente; se tudo foi feito, o primeiro do dia. */
    title: string
    done: number
    total: number
    points: number
  } | null>(null)
  const [todayLoaded, setTodayLoaded] = useState(false)
  const [todayErr, setTodayErr] = useState<string | null>(null)

  const [rankPos, setRankPos] = useState<number | null>(null)
  const [rankPts, setRankPts] = useState<number | null>(null)
  const [rankErr, setRankErr] = useState<string | null>(null)

  const [latestAnalyses, setLatestAnalyses] = useState<
    { id: string; when: string; label: string; value: string }[]
  >([])
  const [analysesErr, setAnalysesErr] = useState<string | null>(null)

  const todayWd = new Date().getDay()

  const weekRange = useMemo(
    () => ({
      startDateKey: dateKeyFromMs(startOfWeekMonday(new Date()).getTime()),
      endDateKey: todayKey(),
    }),
    [],
  )

  useEffect(() => {
    let alive = true
    const uid = profile.uid

    // Treino do dia
    ;(async () => {
      try {
        const [trainings, completions] = await Promise.all([
          listTrainingsForUser(uid),
          listCompletionsForUser(uid),
        ])
        if (!alive) return
        const key = todayKey()
        const todays = trainings.filter((t) =>
          trainingWeekdaysOf(t).includes(todayWd),
        )
        const pending = todays.filter(
          (t) => !findCompletion(completions, t.id, key)?.completed,
        )
        setToday(
          todays.length
            ? {
                title: (pending[0] ?? todays[0]).title,
                done: todays.length - pending.length,
                total: todays.length,
                points: dailyPointsFor(completions, key),
              }
            : null,
        )
        setTodayLoaded(true)
      } catch (e) {
        if (!alive) return
        setTodayErr(friendlyError(e, 'Erro ao carregar treino do dia.'))
      }
    })()

    // Ranking (posição + pontos na semana)
    ;(async () => {
      try {
        const dps = await listDailyPointsRange(weekRange)
        const map = new Map<string, { name: string; pts: number }>()
        for (const dp of dps) {
          const cur = map.get(dp.userId) ?? { name: dp.displayName || 'Atleta', pts: 0 }
          cur.pts += dp.points
          if (!cur.name && dp.displayName) cur.name = dp.displayName
          map.set(dp.userId, cur)
        }
        const rows = [...map.entries()].map(([userId, x]) => ({
          userId,
          points: x.pts,
          displayName: x.name,
        }))
        rows.sort((a, b) => b.points - a.points)
        const idx = rows.findIndex((r) => r.userId === uid)
        if (alive) {
          setRankPos(idx >= 0 ? idx + 1 : null)
          setRankPts(idx >= 0 ? rows[idx].points : 0)
        }
      } catch (e) {
        if (!alive) return
        setRankErr(friendlyError(e, 'Erro ao carregar ranking.'))
      }
    })()

    // Últimas análises
    ;(async () => {
      try {
        const list = await listAnalysesForUser(uid)
        const top = list.slice(0, 3).map((a) => ({
          id: a.id,
          when: new Date(a.createdAt).toLocaleDateString('pt-BR'),
          label: analysisCategoryLabel(a.category),
          value: formatAnalysisMeasure(a),
        }))
        if (alive) setLatestAnalyses(top)
      } catch (e) {
        if (!alive) return
        setAnalysesErr(friendlyError(e, 'Erro ao carregar análises.'))
      }
    })()

    return () => {
      alive = false
    }
  }, [profile.uid, todayWd, weekRange])

  return (
    <div className="page-padding stack-lg">
      <header>
        <h2>Olá, {profile.displayName}</h2>
        <p className="muted">
          {isPreparador
            ? 'Registre análises e monte treinos alinhados às necessidades de cada atleta.'
            : isManagement
              ? 'Acompanhe evolução e treinos do elenco.'
              : 'Siga os treinos do preparador e monte os seus.'}
        </p>
      </header>

      <nav className="dash-actions" aria-label="Ações rápidas">
        <Link className="dash-action" to="/treinos">
          Treinos
        </Link>
        {showAnalysesInOwnNav(profile.role) && (
          <Link className="dash-action" to="/analises">
            Análises
          </Link>
        )}
        <Link className="dash-action" to="/ranking">
          Ranking
        </Link>
        {isManagement && (
          <Link className="dash-action" to="/atletas">
            Atletas
          </Link>
        )}
        <Link className="dash-action" to="/perfil">
          Perfil
        </Link>
      </nav>

      {!isManagement && (
        <div className="own-actions">
          <Link className="btn-primary" to="/treinos?novo=exercicio">
            Registrar exercício
          </Link>
          <Link className="btn-ghost" to="/treinos?novo=treino">
            Montar meu treino
          </Link>
        </div>
      )}

      <section className="stack-lg">
        <Link className="card stack dash-card-link" to="/treinos">
          <div className="dash-card-head">
            <h3>Treino do dia</h3>
            {today && (
              <span
                className={
                  today.done === today.total ? 'pill pill-done' : 'pill pill-pending'
                }
              >
                {today.done === today.total
                  ? 'Feito'
                  : today.total > 1
                    ? `${today.done} de ${today.total}`
                    : 'A fazer'}
              </span>
            )}
          </div>
          {todayErr ? (
            <p className="muted small">{todayErr}</p>
          ) : !todayLoaded ? (
            <p className="muted small">Carregando…</p>
          ) : !today ? (
            <p className="muted small">
              Nenhum treino prescrito para hoje. Veja a fila completa em Treinos.
            </p>
          ) : (
            <div className="dash-card-body">
              <strong>{today.title}</strong>
              <div className="muted small">
                {today.points > 0
                  ? `Você já garantiu ${today.points} pontos hoje.`
                  : 'Abra para marcar como realizado e anexar evidência.'}
              </div>
            </div>
          )}
        </Link>

        <Link className="card stack dash-card-link" to="/ranking">
          <div className="dash-card-head">
            <h3>Sua posição no ranking</h3>
            <span className="pill pill-soft">semana</span>
          </div>
          {rankErr ? (
            <p className="muted small">{rankErr}</p>
          ) : (
            <RankingSummaryRow
              rank={rankPos}
              subtitle="na semana"
              points={rankPts}
            />
          )}
        </Link>

        {showAnalysesInOwnNav(profile.role) && (
          <Link className="card stack dash-card-link" to="/analises">
            <div className="dash-card-head">
              <h3>Últimas análises</h3>
              <span className="pill pill-soft">recentes</span>
            </div>
            {analysesErr ? (
              <p className="muted small">{analysesErr}</p>
            ) : latestAnalyses.length === 0 ? (
              <p className="muted small">Ainda não há análises registradas.</p>
            ) : (
              <ul className="dash-mini-list">
                {latestAnalyses.map((a) => (
                  <li key={a.id} className="dash-mini-row">
                    <div>
                      <strong>{a.label}</strong>
                      <div className="muted small">{a.when}</div>
                    </div>
                    <span className="pill pill-muted">{a.value}</span>
                  </li>
                ))}
              </ul>
            )}
          </Link>
        )}
      </section>
    </div>
  )
}
