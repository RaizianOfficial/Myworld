import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  inMemoryPersistence,
  signInAnonymously,
} from 'firebase/auth'
import {
  getDatabase,
  ref,
  set,
  remove,
  onValue,
  onDisconnect,
  serverTimestamp,
} from 'firebase/database'
const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim()
if (!apiKey) {
  throw new Error('Firebase rooms need VITE_FIREBASE_API_KEY. Set it before building or use the relay deployment.')
}
const app = initializeApp({
  apiKey,
  authDomain: 'my-world-e2be4.firebaseapp.com',
  projectId: 'my-world-e2be4',
  databaseURL: 'https://my-world-e2be4-default-rtdb.firebaseio.com',
  storageBucket: 'my-world-e2be4.firebasestorage.app',
  messagingSenderId: '278603443128',
  appId: '1:278603443128:web:fd48fc9fbc5ddf70e1fd4d',
})
const auth = initializeAuth(app, { persistence: inMemoryPersistence })
export async function connect(
  code: string,
  host: boolean,
  receive: (x: any) => void,
  lost: () => void,
) {
  const { user } = await signInAnonymously(auth)
  const db = getDatabase(app),
    at = (s = '') => ref(db, 'village/' + code + s)
  const slot = at(host ? '' : '/guest'),
    us = host ? '/a' : '/b',
    them = host ? '/b' : '/a'
  await set(
    slot,
    host ? { host: user.uid, created: serverTimestamp() } : user.uid,
  )
  await onDisconnect(slot).remove()
  const offs = [
    onValue(
      at(host ? '/guest' : '/host'),
      (s) => receive({ online: s.exists() }),
      lost,
    ),
    onValue(at(them + 's'), (s) => receive({ signal: s.val() }), lost),
    onValue(at(them + 'f'), (s) => receive({ frame: s.val() }), lost),
  ]
  return {
    send: (f: string, s: string) => set(at(us + f), s).catch(lost),
    close: () => {
      offs.forEach((off) => off())
      remove(slot).catch(() => {})
    },
  }
}
