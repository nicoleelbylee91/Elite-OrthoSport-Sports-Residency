import { useEffect, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "firebase/auth";
import { doc, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { auth, db, configured } from "./firebase.js";
import { DataProvider } from "./data.jsx";
import { ToastProvider, errText } from "./components/ui.jsx";
import Calendar from "./views/Calendar.jsx";
import Library from "./views/Library.jsx";
import Literature from "./views/Literature.jsx";
import Writeups from "./views/Writeups.jsx";
import People from "./views/People.jsx";
import Account from "./views/Account.jsx";

const ROUTES = { calendar: Calendar, library: Library, literature: Literature, writeups: Writeups, people: People, account: Account };

function useHashRoute() {
  const get = () => { const h = location.hash.replace("#", ""); return ROUTES[h] ? h : "calendar"; };
  const [r, setR] = useState(get);
  useEffect(() => { const f = () => setR(get()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return r;
}

const Logo = () => (<><img className="logo l" src="/logo.png" alt="Elite Orthosport" width="145" height="40" /><img className="logo d" src="/logo-dark.png" alt="Elite Orthosport" width="145" height="40" /></>);

function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { await signInWithEmailAndPassword(auth, email.trim(), pw); }
    catch (x) { setErr(x.code === "auth/too-many-requests" ? "Too many attempts. Wait a few minutes or reset your password." : x.code === "auth/user-disabled" ? "Your access has been turned off. Contact the program director." : "That email and password don't match."); setBusy(false); }
  };
  const forgot = async () => {
    if (!email.trim()) { setErr("Enter your email first, then click Forgot password."); return; }
    try { await sendPasswordResetEmail(auth, email.trim(), { url: location.origin }); } catch { /* same message either way */ }
    setErr(""); setNote("If that email has an account, a reset link is on its way.");
  };
  return (
    <div className="login"><form className="card" onSubmit={submit}>
      <span className="brand" style={{ display: "contents" }}><Logo /></span>
      <h2>Residency Program</h2>
      <div className="field"><label htmlFor="li-e">Email</label><input type="email" id="li-e" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="field"><label htmlFor="li-p">Password</label><input type="password" id="li-p" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      {err && <p className="err" role="alert">{err}</p>}
      {note && <p className="small muted" style={{ margin: 0 }}>{note}</p>}
      <button className="btn primary" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <button className="btn ghost" type="button" onClick={forgot}>Forgot password</button>
      <p className="small muted" style={{ margin: 0 }}>New residents and faculty get a login from the program. Ask your program director.</p>
    </form></div>
  );
}

function NoRole({ user, inactive, requested }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const claim = async () => {
    setBusy(true);
    try {
      const b = writeBatch(db);
      b.set(doc(db, "users", user.uid), { name: user.displayName || user.email, email: user.email || "", role: "faculty", pgy: null, active: true, createdAt: new Date().toISOString() });
      b.set(doc(db, "settings", "setup"), { owner: user.uid, at: new Date().toISOString() });
      await b.commit();
    } catch (e) { setMsg(e?.code?.includes("permission-denied") ? "This program is already set up. Ask faculty to add you." : errText(e, "Couldn't finish setup.")); setBusy(false); }
  };
  const ask = async () => {
    setBusy(true);
    try {
      await setDoc(doc(db, "users", user.uid), { name: user.displayName || user.email, email: user.email || "", role: "resident", pgy: null, active: false, requested: true, createdAt: new Date().toISOString() });
    } catch (e) { setMsg(errText(e, "Couldn't send the request.")); setBusy(false); }
  };
  return (
    <div className="login"><div className="card">
      <span className="brand" style={{ display: "contents" }}><Logo /></span>
      <h2>Almost there</h2>
      {requested ? <p style={{ margin: 0 }}>Your request has been sent. Faculty will see it on the People page and turn on your access. This page updates by itself.</p>
      : inactive ? <p style={{ margin: 0 }}>Your access to the program has been turned off. Contact the program director if this is a mistake.</p> : <>
        <p style={{ margin: 0 }}>You're signed in as {user.email}, but this account isn't part of the program yet. Ask faculty for access, and they'll turn it on from the People page.</p>
        {msg && <p className="err">{msg}</p>}
        <button className="btn primary" disabled={busy} onClick={ask}>Ask faculty for access</button>
        <p className="small muted" style={{ margin: 0 }}>Setting up the app for the first time? The first person can make themselves faculty.</p>
        <button className="btn" disabled={busy} onClick={claim}>Set up program as faculty</button>
      </>}
      <button className="btn" onClick={() => signOut(auth)}>Sign out</button>
    </div></div>
  );
}

function Shell({ me }) {
  const route = useHashRoute();
  const View = ROUTES[route];
  const tabs = [["calendar", "Calendar"], ["library", "Slides & videos"], ["literature", "Literature"], ["writeups", "Exam write-ups"], ...(me.role === "faculty" ? [["people", "People"]] : []), ["account", "My account"]];
  return (
    <DataProvider me={me}>
      <header className="top"><div className="wrap">
        <div className="brand">
          <h1><Logo /><span className="sep" aria-hidden="true" /><span>Residency Program</span></h1>
          <div className="role"><span className="chip-role">{me.role === "faculty" ? "Faculty" : "Resident"}</span><span className="userbox">{me.name}<a href="#" onClick={(e) => { e.preventDefault(); signOut(auth); }}>Sign out</a></span></div>
        </div>
        <nav className="tabs" aria-label="Sections">{tabs.map(([k, l]) => <a key={k} href={"#" + k} aria-current={route === k ? "page" : "false"}>{l}</a>)}</nav>
      </div></header>
      <main className="wrap"><View /></main>
    </DataProvider>
  );
}

export default function App() {
  const [state, setState] = useState({ loading: true, user: null, profile: null });
  useEffect(() => {
    if (!configured) return;
    let unsubProfile = () => {};
    const unsub = onAuthStateChanged(auth, (u) => {
      unsubProfile();
      if (!u) return setState({ loading: false, user: null, profile: null });
      setState((s) => ({ ...s, loading: true }));
      // The role comes from the person's profile document; the database rules read the same document.
      // Wait for the server to confirm a profile write (first-time setup, access request) before using it,
      // so the app doesn't start listening with a role the security rules haven't seen yet.
      unsubProfile = onSnapshot(doc(db, "users", u.uid), { includeMetadataChanges: true },
        (d) => { if (!d.metadata.hasPendingWrites) setState({ loading: false, user: u, profile: d.exists() ? d.data() : null }); },
        () => setState({ loading: false, user: u, profile: null }));
    });
    return () => { unsub(); unsubProfile(); };
  }, []);
  const role = state.profile && state.profile.active !== false ? state.profile.role : null;
  if (!configured) return <div className="login"><div className="card"><h2>Setup needed</h2><p>Firebase settings are missing. Copy web/.env.example to web/.env.local and fill it in (see docs/SETUP.md).</p></div></div>;
  if (state.loading) return <div className="loading">Loading…</div>;
  return (
    <ToastProvider>
      {!state.user ? <Login /> : !role ? <NoRole user={state.user} inactive={state.profile?.active === false} requested={state.profile?.requested === true && state.profile?.active === false} /> :
        <Shell me={{ uid: state.user.uid, email: state.user.email, name: state.profile.name || state.user.email, role }} />}
    </ToastProvider>
  );
}
