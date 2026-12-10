import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'
import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage'

const required = (key: string) => {
  const v = import.meta.env[key as keyof ImportMetaEnv] as string | undefined
  if (!v) throw new Error(`Variável de ambiente ausente: ${key}`)
  return v
}

const useEmulators =
  import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true'

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null
let storage: FirebaseStorage | null = null

export function getFirebaseApp(): FirebaseApp {
  if (app) return app
  const config = {
    apiKey: required('VITE_FIREBASE_API_KEY'),
    authDomain: required('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: required('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: required('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: required('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: required('VITE_FIREBASE_APP_ID'),
  }
  app = initializeApp(config)
  return app
}

export function getFirebaseAuth(): Auth {
  if (auth) return auth
  auth = getAuth(getFirebaseApp())
  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  }
  return auth
}

export function getDb(): Firestore {
  if (db) return db
  db = getFirestore(getFirebaseApp())
  if (useEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8080)
  return db
}

export function getFirebaseStorage(): FirebaseStorage {
  if (storage) return storage
  storage = getStorage(getFirebaseApp())
  // Limite para novas tentativas (o padrão é 10 min); não corta envio lento em andamento.
  storage.maxUploadRetryTime = 60_000
  if (useEmulators) connectStorageEmulator(storage, '127.0.0.1', 9199)
  return storage
}
