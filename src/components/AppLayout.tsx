import { Suspense } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import { showAnalysesInOwnNav } from '../types/models'
import { NavIcon } from './NavIcon'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `nav-link${isActive ? ' nav-link--active' : ''}`

export function AppLayout() {
  const { profile, logout, isManagement } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="app-shell">
      <header className="top-bar">
        <button
          type="button"
          className="brand"
          onClick={() => navigate('/')}
          aria-label="Início Tigers Physic"
        >
          <img
            className="brand-mark"
            src="/tiggers.jpg"
            alt="Tigers"
            width={28}
            height={28}
            loading="eager"
            decoding="async"
          />
          <span className="brand-text">
            <strong>Tigers</strong>
            <small>Physic</small>
          </span>
        </button>
        {profile && (
          <div className="top-meta">
            <span className="pill pill-role">{roleLabel(profile.role)}</span>
            <button type="button" className="btn-ghost" onClick={() => logout()}>
              Sair
            </button>
          </div>
        )}
      </header>

      <main className="main-scroll">
        <Suspense
          fallback={
            <div className="page-padding muted" aria-busy="true">
              Carregando…
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <nav className="bottom-nav" aria-label="Principal">
        <NavLink to="/" end className={linkClass}>
          <NavIcon name="home" />
          Início
        </NavLink>
        <NavLink to="/treinos" className={linkClass}>
          <NavIcon name="training" />
          Treinos
        </NavLink>
        {profile && showAnalysesInOwnNav(profile.role) && (
          <NavLink to="/analises" className={linkClass}>
            <NavIcon name="chart" />
            Análises
          </NavLink>
        )}
        {isManagement && (
          <NavLink to="/atletas" className={linkClass}>
            <NavIcon name="team" />
            Atletas
          </NavLink>
        )}
        <NavLink to="/perfil" className={linkClass}>
          <NavIcon name="profile" />
          Perfil
        </NavLink>
      </nav>
    </div>
  )
}

function roleLabel(role: string): string {
  switch (role) {
    case 'admin':
      return 'Admin'
    case 'coordenador':
      return 'Coord.'
    case 'preparador':
      return 'Prep.'
    case 'jogador':
      return 'Atleta'
    default:
      return role
  }
}
