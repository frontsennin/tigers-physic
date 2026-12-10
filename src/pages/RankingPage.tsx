import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import { listDailyPointsRange } from '../services/db'
import type { DailyPoints } from '../types/models'
import {
  dateKeyFromMs,
  formatDateKey,
  startOfWeekMonday,
  todayKey,
} from '../utils/dates'
import { friendlyError } from '../utils/errors'
import { RankPointsBadge } from '../components/RankingSummaryRow'

type Row = {
  userId: string
  displayName: string
  points: number
  days: number
  mediaDays: number
}

export function RankingPage() {
  const { profile } = useAuth()
  const [rows, setRows] = useState<DailyPoints[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  const startKey = dateKeyFromMs(startOfWeekMonday(new Date()).getTime())
  const endKey = todayKey()

  useEffect(() => {
    let alive = true
    listDailyPointsRange({ startDateKey: startKey, endDateKey: endKey })
      .then((list) => {
        if (!alive) return
        setRows(list)
      })
      .catch((e) => {
        if (!alive) return
        setErr(friendlyError(e, 'Não foi possível carregar o ranking agora.'))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [startKey, endKey])

  const leaderboard = useMemo(() => {
    const map = new Map<string, Row>()
    for (const dp of rows) {
      const key = dp.userId
      const cur = map.get(key) ?? {
        userId: dp.userId,
        displayName: dp.displayName || 'Atleta',
        points: 0,
        days: 0,
        mediaDays: 0,
      }
      cur.points += dp.points
      cur.days += 1
      if (dp.hasMedia) cur.mediaDays += 1
      if (!cur.displayName && dp.displayName) cur.displayName = dp.displayName
      map.set(key, cur)
    }
    const out = [...map.values()]
    out.sort((a, b) => b.points - a.points || b.days - a.days)
    return out
  }, [rows])

  const myIndex = profile?.uid
    ? leaderboard.findIndex((r) => r.userId === profile.uid)
    : -1

  return (
    <div className="page-padding stack-lg">
      <Link to="/" className="back-link">
        ← Voltar
      </Link>
      <h2>Ranking da semana</h2>
      <p className="muted">
        Pontos por <strong>dia</strong>: 5 por treinar (treino marcado ou
        exercício avulso) + 5 se houver foto ou vídeo.
      </p>
      <p className="muted small">
        De {formatDateKey(startKey)} a {formatDateKey(endKey)}
      </p>

      {loading ? (
        <p className="muted">Carregando ranking…</p>
      ) : err ? (
        <div className="card stack">
          <h3>Ranking indisponível</h3>
          <p className="muted small">{err}</p>
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="empty-state card">
          <h3 className="empty-state-title">Sem pontuações ainda</h3>
          <p className="muted small">
            Quando os atletas marcarem treinos como feitos, o ranking aparece
            aqui.
          </p>
        </div>
      ) : (
        <div className="ranking-card stack">
          {myIndex >= 0 && (
            <div className="ranking-me">
              <span className="muted small">Sua posição</span>
              <strong>#{myIndex + 1}</strong>
            </div>
          )}

          <ol className="ranking-list">
            {leaderboard.slice(0, 30).map((r, i) => {
              const isMe = r.userId === profile?.uid
              return (
                <li
                  key={r.userId}
                  className={`ranking-row ${isMe ? 'ranking-row--me' : ''}`}
                >
                  <div className="ranking-rank" aria-hidden>
                    {i + 1}
                  </div>
                  <div className="ranking-main">
                    <div className="ranking-name">
                      <strong>{r.displayName}</strong>
                      {i < 3 && (
                        <span className="pill pill-soft pill-tiny">
                          top {i + 1}
                        </span>
                      )}
                    </div>
                    <div className="ranking-sub muted small">
                      {r.days} dia(s) · {r.mediaDays} com mídia
                    </div>
                  </div>
                  <div className="ranking-score">
                    <RankPointsBadge points={r.points} />
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </div>
  )
}

