import { type FormEvent, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { GoogleGlyph } from '../components/GoogleGlyph'
import { useAuth } from '../contexts/useAuth'
import { friendlyError } from '../utils/errors'

const authErrorMessage = (e: unknown) =>
  friendlyError(e, 'Não foi possível autenticar. Tente novamente.')

export function LoginPage() {
  const { user, login, register, signInWithGoogle, resetPassword, error } =
    useAuth()
  const loc = useLocation()
  const from = (loc.state as { from?: string } | null)?.from ?? '/'

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [localErr, setLocalErr] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  if (user) {
    return <Navigate to={from} replace />
  }

  async function onGoogle() {
    setLocalErr(null)
    setGoogleBusy(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      setLocalErr(authErrorMessage(err))
    } finally {
      setGoogleBusy(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLocalErr(null)
    setInfo(null)
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email.trim(), password)
      } else {
        await register(email.trim(), password, name.trim())
      }
    } catch (err) {
      setLocalErr(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onResetPassword() {
    setInfo(null)
    setLocalErr(null)
    const target = email.trim()
    if (!target) {
      setLocalErr('Digite seu e-mail acima para receber o link.')
      return
    }
    setBusy(true)
    try {
      await resetPassword(target)
      setInfo(
        'Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha. Confira também o spam.',
      )
    } catch (err) {
      setLocalErr(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function changeMode(next: 'login' | 'register') {
    setMode(next)
    setLocalErr(null)
    setInfo(null)
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <img
            className="brand-mark brand-mark--lg"
            src="/tiggers.jpg"
            alt="Tigers"
            width={44}
            height={44}
            loading="eager"
            decoding="async"
          />
          <div>
            <h1>Tigers Physic</h1>
            <p className="muted small">Flag Football — preparação física</p>
          </div>
        </div>

        <div className="auth-oauth-row">
          <button
            type="button"
            className="btn-google"
            disabled={googleBusy || busy}
            onClick={() => void onGoogle()}
          >
            <GoogleGlyph />
            {googleBusy ? 'A abrir Google…' : 'Entrar com Google'}
          </button>
        </div>

        <div className="auth-divider" aria-hidden>
          ou e-mail
        </div>

        <div className="segmented">
          <button
            type="button"
            className={mode === 'login' ? 'seg seg--on' : 'seg'}
            onClick={() => changeMode('login')}
          >
            Entrar
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'seg seg--on' : 'seg'}
            onClick={() => changeMode('register')}
          >
            Cadastro
          </button>
        </div>

        <form className="stack" onSubmit={onSubmit}>
          {mode === 'register' && (
            <label className="field">
              <span>Nome</span>
              <input
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Como aparece no time"
              />
            </label>
          )}
          <label className="field">
            <span>E-mail</span>
            <input
              autoComplete="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Senha</span>
            <input
              autoComplete={
                mode === 'login' ? 'current-password' : 'new-password'
              }
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {(localErr || error) && (
            <p className="error-text" role="alert">
              {localErr || error}
            </p>
          )}

          {info && (
            <p className="muted small" role="status">
              {info}
            </p>
          )}

          <button className="btn-primary" type="submit" disabled={busy || googleBusy}>
            {busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar conta'}
          </button>
          {mode === 'login' && (
            <button
              type="button"
              className="btn-ghost"
              disabled={busy || googleBusy}
              onClick={() => void onResetPassword()}
            >
              Esqueci minha senha
            </button>
          )}
        </form>

        {mode === 'register' && (
          <p className="muted small">
            Novos cadastros entram como <strong>Atleta</strong>. Preparadores e
            coordenadores são promovidos por um administrador.
          </p>
        )}
      </div>
    </div>
  )
}
