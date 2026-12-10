import { useEffect, useState } from 'react'
import { EvolutionChart } from '../components/EvolutionChart'
import { useAuth } from '../contexts/useAuth'
import { listAnalysesForUser } from '../services/db'
import type { PerformanceAnalysis } from '../types/models'
import {
  analysisCategoryLabel,
  formatAnalysisMeasure,
  measureKindDisplayLabel,
} from '../utils/analysisDisplay'
import { friendlyError } from '../utils/errors'

export function MyAnalysesPage() {
  const { profile } = useAuth()
  const uid = profile?.uid
  const [rows, setRows] = useState<PerformanceAnalysis[] | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (!uid) return
    let alive = true
    listAnalysesForUser(uid)
      .then((list) => {
        if (alive) setRows(list)
      })
      .catch((e) => {
        if (alive) setErr(friendlyError(e, 'Erro ao carregar análises.'))
      })
    return () => {
      alive = false
    }
  }, [uid])

  if (err) {
    return (
      <div className="page-padding stack">
        <h2>Minhas análises</h2>
        <p className="error-text" role="alert">
          {err}
        </p>
      </div>
    )
  }

  if (!rows) {
    return (
      <div className="page-padding stack-lg" aria-busy="true">
        <h2>Minhas análises</h2>
        <p className="muted">Carregando histórico…</p>
      </div>
    )
  }

  return (
    <div className="page-padding stack-lg">
      <header className="my-analyses-header">
        <h2 className="my-analyses-title">Minhas análises</h2>
        <p className="muted small my-analyses-lead">
          Avaliações feitas pela equipe técnica, da mais recente para a mais
          antiga.
        </p>
      </header>

      <EvolutionChart rows={rows} />

      {rows.length === 0 ? (
        <div className="empty-state card">
          <h3 className="empty-state-title">Nenhuma análise ainda</h3>
          <p className="muted small">
            Quando a equipe registrar testes ou medições para este perfil, elas
            aparecerão aqui com data, categoria e valores.
          </p>
        </div>
      ) : (
        <ul className="analysis-athlete-list">
          {rows.map((a) => (
            <li key={a.id}>
              <article className="analysis-athlete-card">
                <div className="analysis-athlete-head">
                  <span className="pill">{analysisCategoryLabel(a.category)}</span>
                  <time
                    className="muted small analysis-athlete-date"
                    dateTime={new Date(a.createdAt).toISOString()}
                  >
                    {new Date(a.createdAt).toLocaleString('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </time>
                </div>
                <p className="analysis-athlete-author muted small">
                  Registrado por{' '}
                  <strong className="analysis-athlete-author-name">
                    {a.createdByName ?? 'Equipe técnica'}
                  </strong>
                  {' · '}
                  {measureKindDisplayLabel(a.measureKind)}
                </p>
                <p className="analysis-athlete-value mono">
                  {formatAnalysisMeasure(a)}
                </p>
                {a.protocol ? (
                  <p className="analysis-athlete-protocol muted small">
                    <span className="analysis-athlete-label">Protocolo</span>{' '}
                    {a.protocol}
                  </p>
                ) : null}
                {a.notes ? (
                  <p className="analysis-athlete-notes small">{a.notes}</p>
                ) : null}
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
