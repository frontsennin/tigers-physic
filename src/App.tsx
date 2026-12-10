import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import {
  ManagementRoute,
  PreparadorRoute,
  ProtectedRoute,
} from './components/ProtectedRoute'
import { AuthProvider } from './contexts/AuthContext'

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const MyAnalysesPage = lazy(() =>
  import('./pages/MyAnalysesPage').then((m) => ({ default: m.MyAnalysesPage })),
)
const MyTrainingsPage = lazy(() =>
  import('./pages/MyTrainingsPage').then((m) => ({ default: m.MyTrainingsPage })),
)
const PlayerDetailPage = lazy(() =>
  import('./pages/PlayerDetailPage').then((m) => ({ default: m.PlayerDetailPage })),
)
const PlayersPage = lazy(() =>
  import('./pages/PlayersPage').then((m) => ({ default: m.PlayersPage })),
)
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const RankingPage = lazy(() =>
  import('./pages/RankingPage').then((m) => ({ default: m.RankingPage })),
)
const TrainingDetailPage = lazy(() =>
  import('./pages/TrainingDetailPage').then((m) => ({ default: m.TrainingDetailPage })),
)

export default function App() {
  return (
    <div className="app-root">
      <BrowserRouter>
        <AuthProvider>
          <div className="app-routes-shell">
            <Routes>
              <Route
                path="/login"
                element={
                  <Suspense fallback={<div className="screen-center muted">Carregando…</div>}>
                    <LoginPage />
                  </Suspense>
                }
              />
              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="treinos" element={<MyTrainingsPage />} />
                  <Route path="treinos/:id" element={<TrainingDetailPage />} />
                  <Route path="analises" element={<MyAnalysesPage />} />
                  <Route path="ranking" element={<RankingPage />} />
                  <Route path="perfil" element={<ProfilePage />} />
                  <Route element={<PreparadorRoute />}>
                    <Route
                      path="catalogo-treinos"
                      element={<Navigate to="/treinos" replace />}
                    />
                  </Route>
                  <Route element={<ManagementRoute />}>
                    <Route path="atletas" element={<PlayersPage />} />
                    <Route path="atletas/:uid" element={<PlayerDetailPage />} />
                  </Route>
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </AuthProvider>
      </BrowserRouter>
    </div>
  )
}
