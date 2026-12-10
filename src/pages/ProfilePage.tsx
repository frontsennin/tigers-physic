import {
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithPopup,
  linkWithRedirect,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth'
import { useState, type FormEvent } from 'react'
import { GoogleGlyph } from '../components/GoogleGlyph'
import { useAuth } from '../contexts/useAuth'
import { getFirebaseAuth } from '../lib/firebase'
import { updateUserMetrics } from '../services/db'
import { roleLabel, type UserProfile } from '../types/models'
import { errorCode, friendlyError } from '../utils/errors'
import { hasInvalidDecimal, parseDecimal } from '../utils/numbers'

export function ProfilePage() {
  const { profile } = useAuth()
  return profile ? <ProfileContent profile={profile} /> : null
}

function ProfileContent({ profile }: { profile: UserProfile }) {
  const { user, refreshProfile, isPreparador } = useAuth()

  const authUser = user ?? getFirebaseAuth().currentUser
  const providerIds = authUser?.providerData?.map((p) => p.providerId) ?? []
  const hasPassword = providerIds.includes('password')
  const hasGoogle = providerIds.includes('google.com')

  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPassword2, setNewPassword2] = useState('')

  const [metricsBusy, setMetricsBusy] = useState(false)
  const [heightCm, setHeightCm] = useState(profile.heightCm?.toString() ?? '')
  const [weightKg, setWeightKg] = useState(profile.weightKg?.toString() ?? '')
  const [bodyFatPct, setBodyFatPct] = useState(
    profile.bodyFatPct?.toString() ?? '',
  )
  const [leanMassKg, setLeanMassKg] = useState(
    profile.leanMassKg?.toString() ?? '',
  )
  const [avgSpeed, setAvgSpeed] = useState(profile.avgSpeed?.toString() ?? '')
  const [maxSpeed, setMaxSpeed] = useState(profile.maxSpeed?.toString() ?? '')
  const [targetWeightKg, setTargetWeightKg] = useState(
    profile.targetWeightKg?.toString() ?? '',
  )
  const [targetBodyFatPct, setTargetBodyFatPct] = useState(
    profile.targetBodyFatPct?.toString() ?? '',
  )
  const [targetLeanMassKg, setTargetLeanMassKg] = useState(
    profile.targetLeanMassKg?.toString() ?? '',
  )

  const prefersRedirect =
    typeof navigator !== 'undefined' &&
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    )

  function setSuccess(message: string) {
    setOk(message)
    setErr(null)
  }

  function setFailure(message: string) {
    setErr(message)
    setOk(null)
  }

  async function onLinkGoogle() {
    if (!authUser) {
      setFailure('Sessão não encontrada. Recarregue a página e tente novamente.')
      return
    }
    setErr(null)
    setOk(null)
    setBusy(true)
    try {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })

      if (prefersRedirect) {
        await linkWithRedirect(authUser, provider)
        return
      }

      try {
        await linkWithPopup(authUser, provider)
      } catch (e) {
        const code = errorCode(e)
        if (
          code === 'auth/popup-blocked' ||
          code === 'auth/popup-closed-by-user' ||
          code === 'auth/operation-not-supported-in-this-environment' ||
          code === 'auth/unauthorized-domain'
        ) {
          await linkWithRedirect(authUser, provider)
          return
        }
        throw e
      }

      setSuccess('Google vinculado com sucesso.')
      await refreshProfile()
    } catch (e) {
      setFailure(friendlyError(e, 'Não foi possível vincular o Google.'))
    } finally {
      setBusy(false)
    }
  }

  async function onChangePassword(e: FormEvent) {
    e.preventDefault()
    if (!authUser) {
      setFailure('Sessão não encontrada. Recarregue a página e tente novamente.')
      return
    }
    if (!authUser.email) {
      setFailure('Esta conta não possui e-mail. Troca de senha indisponível.')
      return
    }
    if (newPassword.trim().length < 6) {
      setFailure('A senha nova precisa ter pelo menos 6 caracteres.')
      return
    }
    if (newPassword !== newPassword2) {
      setFailure('A confirmação da senha nova não confere.')
      return
    }
    setErr(null)
    setOk(null)
    setBusy(true)
    try {
      const cred = EmailAuthProvider.credential(
        authUser.email,
        currentPassword,
      )
      await reauthenticateWithCredential(authUser, cred)
      await updatePassword(authUser, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setNewPassword2('')
      setSuccess('Senha atualizada com sucesso.')
    } catch (e) {
      setFailure(
        ['auth/wrong-password', 'auth/invalid-credential'].includes(errorCode(e))
          ? 'Senha atual incorreta.'
          : friendlyError(e, 'Não foi possível atualizar a senha.'),
      )
    } finally {
      setBusy(false)
    }
  }

  async function onSaveMetrics(e: FormEvent) {
    e.preventDefault()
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
      setFailure('Há um valor inválido. Use apenas números, ex.: 84,5.')
      return
    }
    setMetricsBusy(true)
    try {
      await updateUserMetrics(profile.uid, {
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
      await refreshProfile()
      setSuccess('Informações físicas atualizadas.')
    } catch (e) {
      setFailure(friendlyError(e, 'Erro ao salvar informações.'))
    } finally {
      setMetricsBusy(false)
    }
  }

  return (
    <div className="page-padding stack-lg">
      <h2>Perfil</h2>
      {(err || ok) && (
        <p
          className={err ? 'flash error-text' : 'flash'}
          role={err ? 'alert' : 'status'}
        >
          {err ?? ok}
        </p>
      )}
      <div className="card stack">
        <p>
          <strong>Nome:</strong> {profile.displayName}
        </p>
        <p>
          <strong>E-mail:</strong> {profile.email}
        </p>
        <p>
          <strong>Cargo:</strong> {roleLabel(profile.role)}
        </p>
        <div>
          <strong>Setores:</strong>{' '}
          {profile.sectors?.length ? (
            <span>{profile.sectors.join(', ')}</span>
          ) : (
            <span className="muted">nenhum setor definido</span>
          )}
        </div>
        <p className="muted small">
          Admin altera cargos. Admin e preparador ajustam setores dos jogadores
          na ficha do atleta.
        </p>
      </div>

      <form className="card stack" onSubmit={onSaveMetrics}>
        <h3>Informações físicas</h3>
        <div className="two-col">
          <label className="field">
            <span>Altura (cm)</span>
            <input
              inputMode="decimal"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="Ex.: 178"
              disabled={metricsBusy}
            />
          </label>
          <label className="field">
            <span>Peso (kg)</span>
            <input
              inputMode="decimal"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="Ex.: 84.5"
              disabled={metricsBusy}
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
              placeholder="Ex.: 15"
              disabled={metricsBusy}
            />
          </label>
          <label className="field">
            <span>Massa magra (kg)</span>
            <input
              inputMode="decimal"
              value={leanMassKg}
              onChange={(e) => setLeanMassKg(e.target.value)}
              placeholder="Ex.: 72"
              disabled={metricsBusy}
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
              placeholder="Ex.: 6.4"
              disabled={metricsBusy}
            />
          </label>
          <label className="field">
            <span>Velocidade máxima (m/s)</span>
            <input
              inputMode="decimal"
              value={maxSpeed}
              onChange={(e) => setMaxSpeed(e.target.value)}
              placeholder="Ex.: 8.2"
              disabled={metricsBusy}
            />
          </label>
        </div>

        <div className="auth-divider" aria-hidden>
          Objetivos (preparador)
        </div>

        <div className="two-col">
          <label className="field">
            <span>Peso objetivo (kg)</span>
            <input
              inputMode="decimal"
              value={targetWeightKg}
              onChange={(e) => setTargetWeightKg(e.target.value)}
              placeholder="Ex.: 82"
              disabled={metricsBusy || !isPreparador}
            />
          </label>
          <label className="field">
            <span>BF objetivo (%)</span>
            <input
              inputMode="decimal"
              value={targetBodyFatPct}
              onChange={(e) => setTargetBodyFatPct(e.target.value)}
              placeholder="Ex.: 12"
              disabled={metricsBusy || !isPreparador}
            />
          </label>
        </div>
        <label className="field">
          <span>Massa magra objetivo (kg)</span>
          <input
            inputMode="decimal"
            value={targetLeanMassKg}
            onChange={(e) => setTargetLeanMassKg(e.target.value)}
            placeholder="Ex.: 74"
            disabled={metricsBusy || !isPreparador}
          />
        </label>
        {!isPreparador && (
          <p className="muted small">
            Objetivos podem ser definidos apenas pelo <strong>preparador</strong>, mas
            ficam visíveis aqui para você acompanhar.
          </p>
        )}

        <button className="btn-primary" type="submit" disabled={metricsBusy}>
          {metricsBusy ? 'Salvando…' : 'Salvar informações físicas'}
        </button>
      </form>

      <div className="card stack">
        <h3>Segurança</h3>

        <p className="muted small">
          <strong>Métodos de login:</strong>{' '}
          {[
            hasGoogle ? 'Google' : null,
            hasPassword ? 'E-mail e senha' : null,
          ]
            .filter(Boolean)
            .join(' · ') || '—'}
        </p>

        {!hasGoogle && (
          <button
            type="button"
            className="btn-google"
            disabled={busy}
            onClick={() => void onLinkGoogle()}
          >
            <GoogleGlyph />
            {busy ? 'Aguarde…' : 'Vincular Google'}
          </button>
        )}

        {hasPassword && (
          <form className="stack" onSubmit={onChangePassword}>
            <div className="auth-divider" aria-hidden>
              Trocar senha
            </div>
            <label className="field">
              <span>Senha atual</span>
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(x) => setCurrentPassword(x.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Nova senha</span>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(x) => setNewPassword(x.target.value)}
                minLength={6}
                required
              />
            </label>
            <label className="field">
              <span>Confirmar nova senha</span>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword2}
                onChange={(x) => setNewPassword2(x.target.value)}
                minLength={6}
                required
              />
            </label>
            <button className="btn-primary" type="submit" disabled={busy}>
              {busy ? 'Salvando…' : 'Atualizar senha'}
            </button>
          </form>
        )}

        {!hasPassword && (
          <p className="muted small">
            Troca de senha disponível apenas para contas que usam{' '}
            <strong>e-mail e senha</strong>.
          </p>
        )}

      </div>
    </div>
  )
}
