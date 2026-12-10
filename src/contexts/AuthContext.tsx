import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { getDb, getFirebaseAuth } from '../lib/firebase'
import { getProfile } from '../services/db'
import type { UserProfile } from '../types/models'
import { isManagementRole, normalizeUserRole } from '../types/models'
import { errorCode, friendlyError } from '../utils/errors'
import { AuthContext, type AuthContextValue } from './useAuth'

function prefersGoogleRedirect(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  )
}

async function fetchProfile(uid: string): Promise<UserProfile | null> {
  return getProfile(uid)
}

/** Cadastros em andamento: login e listener não podem criar o perfil em dobro. */
const pendingProfiles = new Map<string, Promise<UserProfile>>()

function ensureProfile(user: User): Promise<UserProfile> {
  let pending = pendingProfiles.get(user.uid)
  if (!pending) {
    pending = createProfile(user).finally(() => pendingProfiles.delete(user.uid))
    pendingProfiles.set(user.uid, pending)
  }
  return pending
}

async function createProfile(user: User): Promise<UserProfile> {
  const ref = doc(getDb(), 'profiles', user.uid)
  const snap = await getDoc(ref)
  if (snap.exists()) {
    const d = snap.data() as Omit<UserProfile, 'uid'>
    return { uid: user.uid, ...d, role: normalizeUserRole(d.role) }
  }

  // As regras do Firestore só aceitam novos perfis como jogador; um admin
  // promove depois, na ficha do atleta.
  const profile: UserProfile = {
    uid: user.uid,
    email: user.email ?? '',
    displayName:
      user.displayName ||
      user.email?.split('@')[0] ||
      user.phoneNumber ||
      'Atleta',
    role: 'jogador',
    sectors: [],
    heightCm: null,
    weightKg: null,
    bodyFatPct: null,
    leanMassKg: null,
    avgSpeed: null,
    maxSpeed: null,
    targetWeightKg: null,
    targetBodyFatPct: null,
    targetLeanMassKg: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }

  await setDoc(ref, {
    email: profile.email,
    displayName: profile.displayName,
    role: profile.role,
    sectors: profile.sectors,
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    bodyFatPct: profile.bodyFatPct,
    leanMassKg: profile.leanMassKg,
    avgSpeed: profile.avgSpeed,
    maxSpeed: profile.maxSpeed,
    targetWeightKg: profile.targetWeightKg,
    targetBodyFatPct: profile.targetBodyFatPct,
    targetLeanMassKg: profile.targetLeanMassKg,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  return { ...profile, createdAt: Date.now(), updatedAt: Date.now() }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const registering = useRef(false)

  const loadProfile = useCallback(async (u: User) => {
    const p = await fetchProfile(u.uid)
    if (p) {
      setProfile(p)
      return
    }
    setProfile(await ensureProfile(u))
  }, [])

  useEffect(() => {
    const auth = getFirebaseAuth()
    let active = true
    const unsub = onAuthStateChanged(auth, async (u) => {
      // Durante o cadastro, `register` cria o perfil depois de gravar o nome.
      if (!active || registering.current) return
      setError(null)
      setUser(u)
      if (u) {
        try {
          await loadProfile(u)
        } catch (e) {
          console.error(e)
          setError(friendlyError(e, 'Erro ao carregar perfil.'))
          setProfile(null)
        }
      } else {
        setProfile(null)
      }
      setLoading(false)
    })

    // Processa o retorno do redirect em paralelo, mas sem bloquear o listener.
    // IMPORTANTE: em alguns hosts/domínios o retorno pode demorar; NÃO usamos timeout aqui.
    void (async () => {
      try {
        const cred = await getRedirectResult(auth)

        if (!active || !cred?.user) return
        setError(null)
        setUser(cred.user)
        try {
          await loadProfile(cred.user)
        } catch (e) {
          console.error(e)
          setError(friendlyError(e, 'Erro ao carregar perfil.'))
          setProfile(null)
        }
        setLoading(false)
      } catch {
        // Sem redirect pendente ou ambiente não suportado — ignorar.
      }
    })()

    return () => {
      active = false
      unsub()
    }
  }, [loadProfile])

  const login = useCallback(async (email: string, password: string) => {
    setError(null)
    await signInWithEmailAndPassword(getFirebaseAuth(), email, password)
  }, [])

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      setError(null)
      const auth = getFirebaseAuth()
      registering.current = true
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password)
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() })
        }
        await loadProfile(cred.user)
      } finally {
        registering.current = false
        setUser(auth.currentUser)
      }
    },
    [loadProfile],
  )

  const signInWithGoogle = useCallback(async () => {
    setError(null)
    const auth = getFirebaseAuth()
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    if (prefersGoogleRedirect()) {
      await signInWithRedirect(auth, provider)
      return
    }
    try {
      const cred = await signInWithPopup(auth, provider)
      // Em alguns ambientes o onAuthStateChanged pode demorar/não refletir;
      // garantimos a atualização do estado logo após o popup.
      setUser(cred.user)
      try {
        await loadProfile(cred.user)
      } catch (e) {
        console.error(e)
        setError(friendlyError(e, 'Erro ao carregar perfil.'))
        setProfile(null)
      }
    } catch (e) {
      const code = errorCode(e)
      // Em alguns browsers/hosts (ou com blockers), popup falha.
      // Redirect é o fluxo mais compatível — tentamos como fallback.
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/unauthorized-domain'
      ) {
        await signInWithRedirect(auth, provider)
        return
      }
      throw e
    }
  }, [loadProfile])

  const resetPassword = useCallback(async (email: string) => {
    const auth = getFirebaseAuth()
    auth.languageCode = 'pt-BR'
    try {
      await sendPasswordResetEmail(auth, email)
    } catch (e) {
      // Não revelamos se o e-mail tem conta ou não.
      if (errorCode(e) !== 'auth/user-not-found') throw e
    }
  }, [])

  const logout = useCallback(async () => {
    setError(null)
    await signOut(getFirebaseAuth())
  }, [])

  const refreshProfile = useCallback(async () => {
    const u = getFirebaseAuth().currentUser
    if (!u) return
    const p = await fetchProfile(u.uid)
    setProfile(p)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      error,
      login,
      register,
      signInWithGoogle,
      resetPassword,
      logout,
      refreshProfile,
      isManagement: profile ? isManagementRole(profile.role) : false,
      isPreparador: profile?.role === 'preparador',
    }),
    [
      user,
      profile,
      loading,
      error,
      login,
      register,
      signInWithGoogle,
      resetPassword,
      logout,
      refreshProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
