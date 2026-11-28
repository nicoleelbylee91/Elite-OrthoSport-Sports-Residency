import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, where, Timestamp } from "firebase/firestore";
import { db } from "./firebase.js";
import { DEFAULT_RUBRIC } from "./lib/util.js";

const Ctx = createContext(null);
export const useData = () => useContext(Ctx);

const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

// Subscribes to everything the signed-in person may read. Queries are shaped so the
// database rules can prove every result is allowed (see firestore.rules).
export function DataProvider({ me, children }) {
  const faculty = me.role === "faculty";
  const [st, setSt] = useState({ events: {}, media: [], articles: [], users: [], writeups: [], feedback: {}, settings: {}, loaded: {} });
  const set = (patch) => setSt((s) => ({ ...s, ...patch(s) }));
  const [tick, setTick] = useState(0);

  // Residents only see released items; re-query every 5 minutes so new releases appear.
  useEffect(() => { if (faculty) return; const t = setInterval(() => setTick((n) => n + 1), 5 * 60e3); return () => clearInterval(t); }, [faculty]);

  useEffect(() => {
    const unsubs = [];
    const loaded = (k) => set((s) => ({ loaded: { ...s.loaded, [k]: true } }));
    const onErr = (k) => (e) => { console.warn(k, e.code); loaded(k); };
    const evQ = faculty
      ? [["all", collection(db, "events")]]
      : [["pub", query(collection(db, "events"), where("visibility", "==", "everyone"))],
         ["mine", query(collection(db, "events"), where("visibility", "==", "people"), where("audience", "array-contains", me.uid))]];
    for (const [k, q] of evQ) unsubs.push(onSnapshot(q, (s) => { set((p) => ({ events: { ...p.events, [k]: rows(s) } })); loaded("events"); }, onErr("events")));
    unsubs.push(onSnapshot(collection(db, "users"), (s) => { set(() => ({ users: rows(s) })); loaded("users"); }, onErr("users")));
    for (const k of ["rubric", "links"]) unsubs.push(onSnapshot(doc(db, "settings", k), (d) => set((p) => ({ settings: { ...p.settings, [k]: d.exists() ? d.data() : null } })), () => {}));
    const wq = faculty ? collection(db, "writeups") : query(collection(db, "writeups"), where("residentId", "==", me.uid));
    unsubs.push(onSnapshot(wq, (s) => { set(() => ({ writeups: rows(s) })); loaded("writeups"); }, onErr("writeups")));
    const fq = faculty ? collection(db, "feedback") : query(collection(db, "feedback"), where("residentId", "==", me.uid));
    unsubs.push(onSnapshot(fq, (s) => set(() => ({ feedback: Object.fromEntries(s.docs.map((d) => [d.id, d.data()])) })), () => {}));
    return () => unsubs.forEach((u) => u());
  }, [me.uid, faculty]);

  useEffect(() => {
    const unsubs = [];
    const cutoff = Timestamp.fromMillis(Date.now() - 60e3);
    for (const k of ["media", "articles"]) {
      const q = faculty ? collection(db, k) : query(collection(db, k), where("hidden", "==", false), where("releaseAt", "<=", cutoff));
      unsubs.push(onSnapshot(q, (s) => set((p) => ({ [k]: rows(s), loaded: { ...p.loaded, [k]: true } })), (e) => { console.warn(k, e.code); set((p) => ({ loaded: { ...p.loaded, [k]: true } })); }));
    }
    return () => unsubs.forEach((u) => u());
  }, [faculty, tick]);

  const value = useMemo(() => {
    const seen = new Set();
    const events = Object.values(st.events).flat().filter((e) => !seen.has(e.id) && seen.add(e.id)).sort((a, b) => String(a.start).localeCompare(b.start));
    const r = st.settings.rubric;
    const rubric = r && Array.isArray(r.criteria) && r.criteria.length ? r : DEFAULT_RUBRIC;
    const nameOf = (uid) => (st.users.find((u) => u.id === uid) || {}).name || "Someone";
    return { ...st, events, rubric, links: st.settings.links || {}, nameOf, me, faculty };
  }, [st, me, faculty]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
