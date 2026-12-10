import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { AthleteAnalyses } from '../components/AthleteAnalyses'
import { AthleteTrainings } from '../components/AthleteTrainings'
import { Select } from '../components/Select'
import { useAuth } from '../contexts/useAuth'
import {
  getProfile,
  updateUserMetrics,
  updateUserRoleAndSectors,
} from '../services/db'
import {
  DEFENSE_SECTORS,
  OFFENSE_SECTORS,
  OTHER_SECTORS,
  type Sector,
  roleLabel,
  type UserRole,
} from '../types/models'
import { friendlyError } from '../utils/errors'
import { hasInvalidDecimal, parseDecimal } from '../utils/numbers'

const ROLES: UserRole[] = [
  'admin',
  'coordenador',
  'preparador',
  'jogador',
]

type Tab = 'info' | 'analises' | 'treinos'

export function PlayerDetailPage() {
  const { uid } = useParams<{ uid: string }>()
  const { profile, user, isManagement, isPreparador, refreshProfile } =
    useAuth()

  const [search, setSearch] = useSearchParams()
  const tabParam = search.get('tab')
  const tab: Tab =
    tabParam === 'analises' || tabParam === 'treinos' ? tabParam : 'info'
  const setTab = (t: Tab) => setSearch({ tab: t }, { replace: true })

  const [name, setName] = useState('')
  const [role, setRole] = useState<UserRole>('jogador')
  const [sectors, setSectors] = useState<Sector[]>([])
  const [savingMeta, setSavingMeta] = useState(false)
  const [savingMetrics, setSavingMetrics] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const [heightCm, setHeightCm] = useState('')
  const [weightKg, setWeightKg] = useState('')
  const [bodyFatPct, setBodyFatPct] = useState('')
  const [leanMassKg, setLeanMassKg] = useState('')
  const [avgSpeed, setAvgSpeed] = useState('')
  const [maxSpeed, setMaxSpeed] = useState('')
  const [targetWeightKg, setTargetWeightKg] = useState('')
  const [targetBodyFatPct, setTargetBodyFatPct] = useState('')
  const [targetLeanMassKg, setTargetLeanMassKg] = useState('')

  const canView = isManagement

  const coachUid = isPreparador ? (user?.uid ?? null) : null

  useEffect(() => {
    if (!uid) return
    ;(async () => {
      try {
        const p = await getProfile(uid)
        if (!p) {
          setErr('Perfil não encontrado.')
          return
        }
        setName(p.displayName)
        setRole(p.role)
        setSectors(p.sectors ?? [])
        setHeightCm(p.heightCm == null ? '' : String(p.heightCm))
        setWeightKg(p.weightKg == null ? '' : String(p.weightKg))
        setBodyFatPct(p.bodyFatPct == null ? '' : String(p.bodyFatPct))
        setLeanMassKg(p.leanMassKg == null ? '' : String(p.leanMassKg))
        setAvgSpeed(p.avgSpeed == null ? '' : String(p.avgSpeed))
        setMaxSpeed(p.maxSpeed == null ? '' : String(p.maxSpeed))
        setTargetWeightKg(p.targetWeightKg == null ? '' : String(p.targetWeightKg))
        setTargetBodyFatPct(
          p.targetBodyFatPct == null ? '' : String(p.targetBodyFatPct),
        )
        setTargetLeanMassKg(
          p.targetLeanMassKg == null ? '' : String(p.targetLeanMassKg),
        )
      } catch (e) {
        setErr(friendlyError(e, 'Erro ao carregar'))
      }
    })()
  }, [uid])

  const title = useMemo(() => name || 'Atleta', [name])

  if (!uid) return <Navigate to="/atletas" replace />
  if (!canView) return <Navigate to="/" replace />

  async function saveMeta(e: FormEvent) {
    e.preventDefault()
    if (!uid) return
    setErr(null)
    setOk(null)
    setSavingMeta(true)
    try {
      const canEditRole = profile?.role === 'admin'
      const canEditSectors =
        profile?.role === 'admin' || profile?.role === 'preparador'

      await updateUserRoleAndSectors(uid, {
        ...(canEditRole ? { role } : {}),
        ...(canEditSectors ? { sectors } : {}),
      })
      setOk('Alterações salvas.')
      if (uid === profile?.uid) await refreshProfile()
    } catch (e) {
      setErr(friendlyError(e, 'Erro ao salvar'))
    } finally {
      setSavingMeta(false)
    }
  }

  async function saveMetrics(e: FormEvent) {
    e.preventDefault()
    if (!uid) return
    setErr(null)
    setOk(null)
    if (
      hasInvalidDecimal([
        heightCm,
        weightKg,
        bodyFatPct,
        leanMassKg,
        avgSpeed,
        maxSpeed,
        targetWeightKg,
        targetBodyFatPct,
        targetLeanMassKg,
      ])
    ) {
      setErr('Há um valor inválido. Use apenas números, ex.: 84,5.')
      return
    }
    setSavingMetrics(true)
    try {
      await updateUserMetrics(uid, {
        heightCm: parseDecimal(heightCm),
        weightKg: parseDecimal(weightKg),
        bodyFatPct: parseDecimal(bodyFatPct),
        leanMassKg: parseDecimal(leanMassKg),
        avgSpeed: parseDecimal(avgSpeed),
        maxSpeed: parseDecimal(maxSpeed),
        ...(isPreparador
          ? {
              targetWeightKg: parseDecimal(targetWeightKg),
              targetBodyFatPct: parseDecimal(targetBodyFatPct),
              targetLeanMassKg: parseDecimal(targetLeanMassKg),
            }
          : {}),
      })
      setOk('Informações físicas atualizadas.')
      if (uid === profile?.uid) await refreshProfile()
    } catch (e) {
      setErr(friendlyError(e, 'Erro ao salvar informações.'))
    } finally {
      setSavingMetrics(false)
    }
  }

  function toggleSector(s: Sector) {
    setSectors((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
    )
  }

  const canEditRole = profile?.role === 'admin'
  const canEditSectors =
    profile?.role === 'admin' || profile?.role === 'preparador'

  return (
    <div className="page-padding stack-lg">
      <Link to="/atletas" className="back-link">
        ← Voltar
      </Link>
      <h2>{title}</h2>

      <div className="tabs-scroll" aria-label="Seções do atleta">
        <button
          type="button"
          className={`pill pill-button ${tab === 'info' ? 'pill-button--on' : ''}`}
          onClick={() => setTab('info')}
        >
          Informações
        </button>
        <button
          type="button"
          className={`pill pill-button ${tab === 'analises' ? 'pill-button--on' : ''}`}
          onClick={() => setTab('analises')}
        >
          Análises
        </button>
        <button
          type="button"
          className={`pill pill-button ${tab === 'treinos' ? 'pill-button--on' : ''}`}
          onClick={() => setTab('treinos')}
        >
          Treinos
        </button>
      </div>

      {tab === 'info' && (
        <>
          {(err || ok) && (
            <p className={err ? 'flash error-text' : 'flash'} role={err ? 'alert' : 'status'}>
              {err ?? ok}
            </p>
          )}

          {(canEditRole || canEditSectors) && isManagement && (
            <form className="card stack" onSubmit={saveMeta}>
              <h3>Informações do atleta</h3>
              <p className="muted small">
                Edite cargo e setores conforme permissões do seu papel.
              </p>
              {canEditRole && (
                <label className="field">
                  <span>Cargo</span>
                  <Select
                    ariaLabel="Cargo"
                    value={role}
                    onChange={(v) => setRole(v as UserRole)}
                    options={ROLES.map((r) => ({ value: r, label: roleLabel(r) }))}
                    disabled={savingMeta}
                  />
                </label>
              )}
              {canEditSectors && (
                <fieldset className="field">
                  <legend>Setores (posições)</legend>
                  <div className="stack">
                    <div>
                      <div className="muted small" style={{ marginBottom: 6 }}>
                        Ataque
                      </div>
                      <div className="chips">
                        {OFFENSE_SECTORS.map((s) => (
                          <label key={s} className="chip">
                            <input
                              type="checkbox"
                              checked={sectors.includes(s)}
                              onChange={() => toggleSector(s)}
                            />
                            {s}
                          </label>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="muted small" style={{ marginBottom: 6 }}>
                        Defesa
                      </div>
                      <div className="chips">
                        {DEFENSE_SECTORS.map((s) => (
                          <label key={s} className="chip">
                            <input
                              type="checkbox"
                              checked={sectors.includes(s)}
                              onChange={() => toggleSector(s)}
                            />
                            {s}
                          </label>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="muted small" style={{ marginBottom: 6 }}>
                        Outros
                      </div>
                      <div className="chips">
                        {OTHER_SECTORS.map((s) => (
                          <label key={s} className="chip">
                            <input
                              type="checkbox"
                              checked={sectors.includes(s)}
                              onChange={() => toggleSector(s)}
                            />
                            {s}
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                </fieldset>
              )}
              <button className="btn-primary" type="submit" disabled={savingMeta}>
                {savingMeta ? 'Salvando…' : 'Salvar alterações'}
              </button>
            </form>
          )}

          <form className="card stack" onSubmit={saveMetrics}>
            <h3>Informações físicas</h3>
            <p className="muted small">
              O atleta pode atualizar as métricas atuais no próprio perfil. Os
              objetivos são definidos pelo preparador.
            </p>
            <div className="two-col">
              <label className="field">
                <span>Altura (cm)</span>
                <input
                  inputMode="decimal"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  disabled={savingMetrics || !isPreparador}
                />
              </label>
              <label className="field">
                <span>Peso (kg)</span>
                <input
                  inputMode="decimal"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  disabled={savingMetrics || !isPreparador}
                />
              </label>
            </div>
            <div className="two-col">
              <label className="field">
                <span>BF (%)</span>
                <input
                  inputMode="decimal"
                  value={bodyFatPct}
                  onChange={(e) => setBodyFatPct(e.target.value)}
                  disabled={savingMetrics || !isPreparador}
                />
              </label>
              <label className="field">
                <span>Massa magra (kg)</span>
                <input
                  inputMode="decimal"
                  value={leanMassKg}
                  onChange={(e) => setLeanMassKg(e.target.value)}
                  disabled={savingMetrics || !isPreparador}
                />
              </label>
            </div>
            <div className="two-col">
              <label className="field">
                <span>Velocidade média (m/s)</span>
                <input
                  inputMode="decimal"
                  value={avgSpeed}
                  onChange={(e) => setAvgSpeed(e.target.value)}
                  disabled={savingMetrics || !isPreparador}
                />
              </label>
              <label className="field">
                <span>Velocidade máxima (m/s)</span>
                <input
                  inputMode="decimal"
                  value={maxSpeed}
                  onChange={(e) => setMaxSpeed(e.target.value)}
                  disabled={savingMetrics || !isPreparador}
                />
              </label>
            </div>

            <div className="auth-divider" aria-hidden>
              Objetivos
            </div>
            <div className="two-col">
              <label className="field">
                <span>Peso objetivo (kg)</span>
                <input
                  inputMode="decimal"
                  value={targetWeightKg}
                  onChange={(e) => setTargetWeightKg(e.target.value)}
                  disabled={savingMetrics || !isPreparador}
                />
              </label>
              <label className="field">
                <span>BF objetivo (%)</span>
                <input
                  inputMode="decimal"
                  value={targetBodyFatPct}
                  onChange={(e) => setTargetBodyFatPct(e.target.value)}
                  disabled={savingMetrics || !isPreparador}
                />
              </label>
            </div>
            <label className="field">
              <span>Massa magra objetivo (kg)</span>
              <input
                inputMode="decimal"
                value={targetLeanMassKg}
                onChange={(e) => setTargetLeanMassKg(e.target.value)}
                disabled={savingMetrics || !isPreparador}
              />
            </label>

            {isPreparador && (
              <button className="btn-primary" type="submit" disabled={savingMetrics}>
                {savingMetrics ? 'Salvando…' : 'Salvar informações físicas'}
              </button>
            )}
          </form>

          <div className="card stack">
            <h3>Resumo</h3>
            <p>
              <strong>Nome:</strong> {title}
            </p>
            <p>
              <strong>Cargo:</strong> {roleLabel(role)}
            </p>
            <p>
              <strong>Setores:</strong>{' '}
              {sectors.length ? sectors.join(' · ') : <span className="muted">—</span>}
            </p>
          </div>
        </>
      )}

      {tab === 'analises' && (
        <AthleteAnalyses
          uid={uid}
          coach={
            coachUid ? { uid: coachUid, name: profile?.displayName ?? '' } : null
          }
        />
      )}

      {tab === 'treinos' && <AthleteTrainings uid={uid} coachUid={coachUid} />}
    </div>
  )
}
