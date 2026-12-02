// Cloud sync with Firebase (email/password auth + one Firestore document per user).
// The whole app state is stored as JSON; the newest copy (by updatedAt) wins.
import { firebaseConfig } from './firebase-config.js';
import { S, replaceState, onChange, isBlank } from './store.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const sync = { enabled: !!firebaseConfig, ready: false, user: null, status: 'off', last: null, error: null, conflict: null };
const subs = new Set();
export const onSync = (f) => subs.add(f);
const emit = () => subs.forEach((f) => f());

const DEVICE = (() => {
  try {
    let d = localStorage.getItem('taahud.device');
    if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('taahud.device', d); }
    return d;
  } catch (e) { return 'dev'; }
})();
const linkedKey = 'taahud.syncUid';
const getLinked = () => { try { return localStorage.getItem(linkedKey); } catch (e) { return null; } };
const setLinked = (v) => { try { v ? localStorage.setItem(linkedKey, v) : localStorage.removeItem(linkedKey); } catch (e) { /* ignore */ } };

let fb = null, ref = null, unsub = null, pushTimer = null, onRemoteCb = () => {};

export async function initSync(onRemote) {
  onRemoteCb = onRemote;
  if (!firebaseConfig) return;
  try {
    const [app, auth, fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
    const a = app.initializeApp(firebaseConfig);
    fb = { auth: auth.getAuth(a), db: fs.getFirestore(a), A: auth, F: fs };
    sync.ready = true;
    auth.onAuthStateChanged(fb.auth, (u) => {
      sync.user = u ? { email: u.email, uid: u.uid } : null;
      if (u) attach(u.uid); else detach();
      emit();
    });
  } catch (e) {
    sync.status = 'error'; sync.error = 'تعذّر تحميل خدمة المزامنة. تحقق من الاتصال.'; emit();
  }
  onChange((opts) => { if (!opts.remote && ref && !sync.conflict) schedulePush(); });
}

function attach(uid) {
  detach();
  ref = fb.F.doc(fb.db, 'users', uid);
  sync.status = 'syncing'; emit();
  unsub = fb.F.onSnapshot(ref, (snap) => {
    const firstTime = getLinked() !== uid;
    if (!snap.exists()) { setLinked(uid); push(); return; }
    const d = snap.data();
    if (firstTime) {
      if (isBlank()) { take(d); setLinked(uid); return; }
      // both this device and the account hold data: let the user choose
      sync.conflict = { remoteAt: d.updatedAt, data: d };
      sync.status = 'conflict'; emit();
      return;
    }
    if (d.device === DEVICE && d.updatedAt === S.updatedAt) { done(); return; }
    if ((d.updatedAt || 0) > (S.updatedAt || 0)) take(d);
    else if ((d.updatedAt || 0) < (S.updatedAt || 0)) push();
    else done();
  }, (e) => { sync.status = 'error'; sync.error = errText(e); emit(); });
}
function detach() {
  if (unsub) unsub();
  unsub = null; ref = null;
  sync.status = 'off'; sync.conflict = null;
}
function take(d) {
  try { replaceState(JSON.parse(d.data), { remote: true }); } catch (e) { sync.status = 'error'; sync.error = 'بيانات الحساب غير صالحة'; emit(); return; }
  done();
  onRemoteCb();
}
function done() { sync.status = 'ok'; sync.last = Date.now(); sync.error = null; emit(); }
function schedulePush() {
  clearTimeout(pushTimer);
  sync.status = 'pending'; emit();
  pushTimer = setTimeout(push, 1200);
}
async function push() {
  if (!ref) return;
  clearTimeout(pushTimer);
  try {
    sync.status = 'syncing'; emit();
    await fb.F.setDoc(ref, { data: JSON.stringify(S), updatedAt: S.updatedAt || Date.now(), device: DEVICE, at: fb.F.serverTimestamp() });
    done();
  } catch (e) { sync.status = 'error'; sync.error = errText(e); emit(); }
}

// conflict on first link: 'local' keeps this device's data, 'remote' uses the account's
export function resolveConflict(choice) {
  const c = sync.conflict;
  if (!c || !sync.user) return;
  sync.conflict = null;
  setLinked(sync.user.uid);
  if (choice === 'remote') take(c.data); else push();
}
export const syncNow = () => push();

const ERR = {
  'auth/invalid-email': 'البريد الإلكتروني غير صحيح',
  'auth/missing-password': 'اكتب كلمة المرور',
  'auth/weak-password': 'كلمة المرور قصيرة (٦ أحرف على الأقل)',
  'auth/email-already-in-use': 'هذا البريد مسجّل بالفعل، سجّل الدخول',
  'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة',
  'auth/wrong-password': 'البريد أو كلمة المرور غير صحيحة',
  'auth/user-not-found': 'لا يوجد حساب بهذا البريد',
  'auth/too-many-requests': 'محاولات كثيرة، حاول بعد قليل',
  'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت',
  'permission-denied': 'لا تملك صلاحية الوصول (تحقق من قواعد Firestore)',
  unavailable: 'لا يوجد اتصال بالإنترنت، ستتم المزامنة عند عودته',
};
const errText = (e) => ERR[e?.code] || e?.message || 'حدث خطأ';

export async function signIn(email, pw) {
  try { await fb.A.signInWithEmailAndPassword(fb.auth, email, pw); return null; } catch (e) { return errText(e); }
}
export async function signUp(email, pw) {
  try { await fb.A.createUserWithEmailAndPassword(fb.auth, email, pw); return null; } catch (e) { return errText(e); }
}
export async function resetPassword(email) {
  try { await fb.A.sendPasswordResetEmail(fb.auth, email); return null; } catch (e) { return errText(e); }
}
export async function signOutSync() {
  clearTimeout(pushTimer);
  if (ref && sync.status === 'pending') await push();
  setLinked(null);
  await fb.A.signOut(fb.auth);
}
