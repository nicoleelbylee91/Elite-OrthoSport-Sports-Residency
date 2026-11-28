import { useMemo, useState } from "react";
import { doc, setDoc, deleteDoc, writeBatch, collection } from "firebase/firestore";
import { db } from "../firebase.js";
import { useData } from "../data.jsx";
import { Modal, DeleteButton, Field, Pill, ICON, useToast, errText } from "../components/ui.jsx";
import { TYPES, typeColor, typeLabel, dayKey, fmtDay, fmtDayLong, fmtTime, pad, safeUrl, isSheet, gcalLink, releaseStatus } from "../lib/util.js";
import { recurDates } from "../lib/recur.js";
import { parseDelimited, mapRows, CSV_HEAD, CSV_SAMPLE } from "../lib/csv.js";
import { buildIcs } from "../lib/ics.js";
import { openMedia } from "./Library.jsx";

const newId = () => doc(collection(db, "events")).id;

export function canEditEvent(e, me) {
  return me.role === "faculty" || (e.ownerId && e.ownerId === me.uid);
}

export function eventLink(e, links) {
  if (safeUrl(e.linkUrl)) return { url: e.linkUrl, label: e.linkLabel || (e.type === "mentor" ? "Mentor chart" : "Linked document") };
  if (e.type === "mentor" && safeUrl(links?.mentorChart)) return { url: links.mentorChart, label: "Mentor chart" };
  return null;
}

function visPill(e, me, users) {
  const v = e.visibility || "everyone";
  if (v === "everyone") return null;
  if (me.role !== "faculty") return <Pill k="sched">Private to you</Pill>;
  if (v === "faculty") return <Pill k="hidden">Faculty only</Pill>;
  const n = (e.audience || []).length;
  return <Pill k="sched">{n} {n === 1 ? "person" : "people"}</Pill>;
}

function EventCard({ e, onOpen }) {
  const d = useData();
  const m = (e.mediaIds || []).filter((id) => d.media.some((x) => x.id === id)).length;
  const a = (e.articleIds || []).filter((id) => d.articles.some((x) => x.id === id)).length;
  const lk = eventLink(e, d.links);
  return (
    <button className="ecard" style={{ "--tc": typeColor(e.type) }} onClick={() => onOpen(e)}>
      <span className="when">{fmtDay(e.start)} · {fmtTime(e.start)}{e.end ? "–" + fmtTime(e.end) : ""}</span>
      <span className="t">{e.title}</span>
      <span className="meta">
        <span>{typeLabel(e.type)}</span>
        {e.location && <span>· {e.location}</span>}
        {m > 0 && <span>· {m} slide/video</span>}
        {a > 0 && <span>· {a} article{a > 1 ? "s" : ""}</span>}
        {lk && <span>· {lk.label}</span>}
        {visPill(e, d.me, d.users)}
      </span>
    </button>
  );
}

export default function Calendar() {
  const d = useData();
  const toast = useToast();
  const now = new Date();
  const [month, setMonth] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const [sel, setSel] = useState(dayKey(now));
  const [modal, setModal] = useState(null);

  const byDay = useMemo(() => {
    const m = {};
    for (const e of d.events) (m[dayKey(e.start)] = m[dayKey(e.start)] || []).push(e);
    return m;
  }, [d.events]);

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first); start.setDate(1 - first.getDay());
  const weeks = Math.ceil((first.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7);
  const today = dayKey(now);
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) { const c = new Date(start); c.setDate(start.getDate() + i); cells.push(c); }
  const selEvs = byDay[sel] || [];
  const upcoming = d.events.filter((e) => new Date(e.end || e.start) >= now).slice(0, 6);
  const open = (e) => setModal({ kind: "detail", e });
  const goTo = (iso) => { const s = new Date(iso); setSel(dayKey(s)); setMonth(new Date(s.getFullYear(), s.getMonth(), 1)); };

  return (
    <>
      <div className="viewhead">
        <div><h2>Program calendar</h2><p>Conferences, didactics, mentor days and exam sessions. Open an event to see its slides, videos and reading.</p></div>
        <div className="actions">
          {d.faculty && <button className="btn" onClick={() => setModal({ kind: "import" })}>Import events</button>}
          <button className="btn primary" onClick={() => setModal({ kind: "form", e: null, day: sel })}>Add event</button>
          <a className="btn" href="#account">Add to Google Calendar</a>
        </div>
      </div>
      <div className="cal">
        <section className="month" aria-label="Month">
          <div className="mhead">
            <button className="btn" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
            <h3>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3>
            <div className="actions">
              <button className="btn" onClick={() => { setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSel(today); }}>Today</button>
              <button className="btn" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
            </div>
          </div>
          <div className="dow">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((x) => <div key={x}>{x}</div>)}</div>
          <div className="grid">
            {cells.map((c) => {
              const k = dayKey(c), evs = byDay[k] || [];
              return (
                <button key={k} className={"day" + (c.getMonth() !== month.getMonth() ? " out" : "") + (k === today ? " today" : "") + (k === sel ? " sel" : "")}
                  aria-label={fmtDayLong(c) + ", " + evs.length + " events"} onClick={() => { setSel(k); if (c.getMonth() !== month.getMonth()) setMonth(new Date(c.getFullYear(), c.getMonth(), 1)); }}>
                  <span className="n">{c.getDate()}</span>
                  {evs.slice(0, 3).map((e) => <span key={e.id} className="ev" style={{ "--tc": typeColor(e.type) }}><span className="mono">{fmtTime(e.start)}</span> {e.title}</span>)}
                  {evs.length > 3 && <span className="small muted">+{evs.length - 3} more</span>}
                  <span className="dots">{evs.map((e) => <i key={e.id} style={{ "--tc": typeColor(e.type) }} />)}</span>
                </button>
              );
            })}
          </div>
          <div className="legend">{Object.values(TYPES).map((t) => <span key={t.label} style={{ "--tc": "var(" + t.c + ")" }}><i />{t.label}</span>)}</div>
        </section>
        <aside className="agenda">
          <h3><span>{fmtDayLong(sel + "T12:00")}</span></h3>
          {selEvs.length ? selEvs.map((e) => <EventCard key={e.id} e={e} onOpen={open} />) : (
            <div className="empty">Nothing scheduled this day.<br /><button className="btn ghost" onClick={() => setModal({ kind: "form", e: null, day: sel })}>Add an event on this day</button></div>
          )}
          <h3 style={{ marginTop: 10 }}>Coming up</h3>
          {upcoming.length ? upcoming.map((e) => <EventCard key={e.id} e={e} onOpen={open} />) : <div className="empty">{d.loaded.events ? "No upcoming events yet." : "Loading events…"}</div>}
        </aside>
      </div>
      {modal?.kind === "detail" && <EventDetail e={d.events.find((x) => x.id === modal.e.id) || modal.e} onClose={() => setModal(null)} onEdit={(e) => setModal({ kind: "form", e })} />}
      {modal?.kind === "form" && <EventForm e={modal.e} day={modal.day} onClose={() => setModal(null)} onSaved={(iso) => { setModal(null); goTo(iso); }} />}
      {modal?.kind === "import" && <ImportEvents onClose={() => setModal(null)} onDone={(iso) => { setModal(null); goTo(iso); toast("Events imported"); }} />}
    </>
  );
}

function EventDetail({ e, onClose, onEdit }) {
  const d = useData();
  const toast = useToast();
  const m = (e.mediaIds || []).map((i) => d.media.find((x) => x.id === i)).filter(Boolean);
  const a = (e.articleIds || []).map((i) => d.articles.find((x) => x.id === i)).filter(Boolean);
  const missing = (e.mediaIds || []).length + (e.articleIds || []).length - m.length - a.length;
  const lk = eventLink(e, d.links);
  const editable = canEditEvent(e, d.me);
  const series = e.seriesId ? d.events.filter((x) => x.seriesId === e.seriesId) : [];
  const later = series.filter((x) => x.start >= e.start);
  const details = [e.description, lk ? lk.label + ": " + lk.url : ""].filter(Boolean).join("\n\n");
  const del = async (list) => {
    try { const b = writeBatch(db); list.forEach((x) => b.delete(doc(db, "events", x.id))); await b.commit(); toast(list.length > 1 ? list.length + " events deleted" : "Event deleted"); onClose(); }
    catch (err) { toast(errText(err, "Couldn't delete. Try again.")); }
  };
  return (
    <Modal eyebrow={typeLabel(e.type)} title={e.title} onClose={onClose} footer={<>
      <a className="btn" target="_blank" rel="noopener noreferrer" href={gcalLink(e, details)}>Add to Google Calendar</a>
      <div className="actions">
        {editable ? <>
          {e.seriesId && later.length > 1 && <DeleteButton label={"Delete this and " + (later.length - 1) + " later"} confirmLabel={"Click again to delete " + later.length} onConfirm={() => del(later)} />}
          <DeleteButton onConfirm={() => del([e])} />
          <button className="btn primary" onClick={() => onEdit(e)}>Edit event</button>
        </> : <button className="btn" onClick={onClose}>Close</button>}
      </div>
    </>}>
      <dl className="kv">
        {e.seriesId && d.faculty && <><dt>Series</dt><dd>Repeating event, {series.length} in series</dd></>}
        {d.faculty && e.visibility && e.visibility !== "everyone" && <><dt>Visible to</dt><dd>{e.visibility === "faculty" ? "Faculty only" : (e.audience || []).map(d.nameOf).join(", ") + " and faculty"}</dd></>}
        {e.ownerId && <><dt>Added by</dt><dd>{e.ownerId === d.me.uid ? "You" : d.nameOf(e.ownerId)}</dd></>}
        <dt>When</dt><dd>{fmtDayLong(e.start)}, {fmtTime(e.start)}{e.end ? "–" + fmtTime(e.end) : ""}</dd>
        {e.location && <><dt>Where</dt><dd>{e.location}</dd></>}
        {e.description && <><dt>Details</dt><dd>{e.description}</dd></>}
      </dl>
      {lk && <Field label={isSheet(lk.url) ? "Google Sheet" : "Linked document"}><div className="attach"><a target="_blank" rel="noopener noreferrer" href={lk.url}>{ICON.link}<span>{lk.label}</span></a></div></Field>}
      {(m.length > 0 || a.length > 0) && (
        <Field label="Materials"><div className="attach">
          {m.map((x) => <button key={x.id} className="alink" onClick={() => openMedia(x, toast)}>{ICON[x.kind === "video" ? "video" : "slides"]}<span>{x.title}</span>{d.faculty && <Pill k={releaseStatus(x).k}>{releaseStatus(x).t}</Pill>}</button>)}
          {a.map((x) => <a key={x.id} href="#literature" onClick={onClose}>{ICON.article}<span>{x.title} <span className="muted small">{x.journal} {x.year}</span></span></a>)}
        </div></Field>
      )}
      {!d.faculty && missing > 0 && <p className="small muted" style={{ margin: 0 }}>More materials for this session will appear as they are released.</p>}
    </Modal>
  );
}

function PeoplePicker({ value, onChange }) {
  const d = useData();
  const [q, setQ] = useState("");
  const people = d.users.filter((u) => u.id !== d.me.uid && u.active !== false && (!q || (u.name || "").toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (a.role === b.role ? String(a.name).localeCompare(b.name) : a.role === "resident" ? -1 : 1));
  return (
    <Field label="People who can see it" hint="Only the people you pick, and faculty, will see this event.">
      <input type="text" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people"
        style={{ border: "1px solid var(--line)", background: "var(--bg)", borderRadius: 6, padding: "7px 9px" }} />
      <div className="checks">
        {people.length ? people.map((u) => (
          <label key={u.id}><input type="checkbox" checked={value.includes(u.id)} onChange={(e) => onChange(e.target.checked ? [...new Set([...value, u.id])] : value.filter((x) => x !== u.id))} />
            <span>{u.name} <span className="muted small">{u.role === "resident" ? (u.pgy ? "PGY-" + u.pgy : "Resident") : "Faculty"}</span></span></label>
        )) : <span className="muted small">No matches.</span>}
      </div>
    </Field>
  );
}

function EventForm({ e, day, onClose, onSaved }) {
  const d = useData();
  const toast = useToast();
  const isNew = !e;
  const ownedByResident = isNew ? !d.faculty : !!e.ownerId;
  const s0 = e ? new Date(e.start) : new Date((day || dayKey(new Date())) + "T12:00");
  const e0 = e?.end ? new Date(e.end) : new Date(s0.getTime() + 3600e3);
  const [f, setF] = useState({
    title: e?.title || "", type: e?.type || (d.faculty ? "didactic" : "other"), location: e?.location || "", description: e?.description || "",
    date: dayKey(s0), st: pad(s0.getHours()) + ":" + pad(s0.getMinutes()), et: pad(e0.getHours()) + ":" + pad(e0.getMinutes()),
    linkUrl: e?.linkUrl || "", linkLabel: e?.linkLabel || "", visibility: e?.visibility || "everyone", audience: e?.audience || [],
    mediaIds: e?.mediaIds || [], articleIds: e?.articleIds || [], repeat: "", until: "", applyAll: false, makeDefault: false,
  });
  const [busy, setBusy] = useState("");
  const up = (k) => (ev) => setF((p) => ({ ...p, [k]: ev.target.type === "checkbox" ? ev.target.checked : ev.target.value }));
  const toggle = (k, id) => setF((p) => ({ ...p, [k]: p[k].includes(id) ? p[k].filter((x) => x !== id) : [...p[k], id] }));
  const st = new Date(f.date + "T" + f.st), et = new Date(f.date + "T" + f.et);
  const plan = f.repeat && f.until ? recurDates(st, f.repeat, new Date(f.until + "T23:59")) : [];

  const submit = async () => {
    if (isNaN(st) || isNaN(et)) return toast("Check the date and times.");
    if (et <= st) return toast("The end time must be after the start time.");
    if (f.linkUrl && !safeUrl(f.linkUrl)) return toast("The linked document must start with https://");
    if (f.visibility === "people" && !f.audience.length) return toast("Pick at least one person, or change who can see it.");
    if (f.repeat && !f.until) return toast("Pick the date the series ends.");
    if (plan.length > 200) return toast("That makes " + plan.length + " events. Keep a series to 200 or fewer.");
    const vis = ownedByResident ? "everyone" : f.visibility;
    const base = {
      title: f.title.trim(), type: f.type, location: f.location.trim(), description: f.description.trim(),
      linkUrl: f.linkUrl.trim(), linkLabel: f.linkLabel.trim(), visibility: vis, audience: vis === "people" ? f.audience : [],
      mediaIds: f.mediaIds, articleIds: f.articleIds, ownerId: ownedByResident ? (e?.ownerId || d.me.uid) : null,
      updatedAt: new Date().toISOString(), updatedBy: d.me.uid,
    };
    if (!base.title) return toast("Add a title.");
    try {
      if (d.faculty && f.makeDefault && f.type === "mentor" && base.linkUrl) await setDoc(doc(db, "settings", "links"), { mentorChart: base.linkUrl }, { merge: true });
      const dur = et - st;
      if (isNew && f.repeat) {
        const seriesId = newId();
        for (let i = 0; i < plan.length; i += 400) {
          const b = writeBatch(db);
          plan.slice(i, i + 400).forEach((dt) => b.set(doc(db, "events", newId()), { ...base, seriesId, rev: 0, createdBy: d.me.uid, start: dt.toISOString(), end: new Date(dt.getTime() + dur).toISOString() }));
          setBusy("Adding " + Math.min(i + 400, plan.length) + " of " + plan.length + "…");
          await b.commit();
        }
        toast(plan.length + " events added");
        return onSaved(st.toISOString());
      }
      setBusy("Saving…");
      const b = writeBatch(db);
      const id = e?.id || newId();
      b.set(doc(db, "events", id), { ...base, seriesId: e?.seriesId || null, rev: (e?.rev || 0) + (isNew ? 0 : 1), createdBy: e?.createdBy || d.me.uid, start: st.toISOString(), end: et.toISOString() });
      if (!isNew && e.seriesId && f.applyAll) {
        d.events.filter((x) => x.seriesId === e.seriesId && x.id !== e.id && x.start >= e.start).forEach((x) => {
          const xs = new Date(x.start); xs.setHours(st.getHours(), st.getMinutes(), 0, 0);
          const { id: _xid, ...rest } = x;
          b.set(doc(db, "events", x.id), { ...rest, ...base, seriesId: e.seriesId, rev: (x.rev || 0) + 1, start: xs.toISOString(), end: new Date(xs.getTime() + dur).toISOString() });
        });
      }
      await b.commit();
      toast(isNew ? "Event added" : "Event updated");
      onSaved(st.toISOString());
    } catch (err) { setBusy(""); toast(errText(err, "Couldn't save. Try again.")); }
  };

  return (
    <Modal wide eyebrow={isNew ? "New event" : "Edit event"} title={isNew ? "Add to the calendar" : e.title} onClose={onClose} onSubmit={submit}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={!!busy}>{busy || (isNew ? "Add event" : "Save changes")}</button></>}>
      <Field label="Title" htmlFor="ef-t"><input type="text" id="ef-t" required value={f.title} onChange={up("title")} placeholder="e.g. Cardiology didactics: heart failure" /></Field>
      <div className="row2">
        <Field label="Type" htmlFor="ef-ty"><select id="ef-ty" value={f.type} onChange={up("type")}>{Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></Field>
        <Field label="Location" htmlFor="ef-l"><input type="text" id="ef-l" value={f.location} onChange={up("location")} placeholder="Room, building or video link" /></Field>
      </div>
      <div className="row2">
        <Field label="Date" htmlFor="ef-d"><input type="date" id="ef-d" required value={f.date} onChange={up("date")} /></Field>
        <Field label="Starts" htmlFor="ef-s"><input type="time" id="ef-s" required value={f.st} onChange={up("st")} /></Field>
        <Field label="Ends" htmlFor="ef-e"><input type="time" id="ef-e" required value={f.et} onChange={up("et")} /></Field>
      </div>
      {isNew ? (
        <>
          <div className="row2">
            <Field label="Repeats" htmlFor="ef-r"><select id="ef-r" value={f.repeat} onChange={up("repeat")}>
              <option value="">Does not repeat</option><option value="d1">Every day</option><option value="wd">Every weekday (Mon–Fri)</option>
              <option value="w1">Every week</option><option value="w2">Every 2 weeks</option><option value="w4">Every 4 weeks</option>
              <option value="m1">Every month, same date</option><option value="mn">Every month, same weekday (e.g. 2nd Tuesday)</option></select></Field>
            {f.repeat && <Field label="Repeat until" htmlFor="ef-ru"><input type="date" id="ef-ru" value={f.until} onChange={up("until")} /></Field>}
          </div>
          {f.repeat && f.until && <span className="hint">{plan.length ? plan.length + " events, " + fmtDay(plan[0]) + " to " + fmtDay(plan[plan.length - 1]) + (plan.length > 200 ? ". That's over the 200 limit." : "") : "The end date is before the first event."}</span>}
        </>
      ) : e.seriesId && (
        <label className="inline"><input type="checkbox" checked={f.applyAll} onChange={up("applyAll")} /> <span>Apply these changes to this and all later events in the series (each keeps its own date)</span></label>
      )}
      {!ownedByResident && (
        <Field label="Who can see this event" htmlFor="ef-vis"><select id="ef-vis" value={f.visibility} onChange={up("visibility")}>
          <option value="everyone">Everyone in the program</option><option value="faculty">Faculty only</option><option value="people">Only the people I choose (plus faculty)</option></select></Field>
      )}
      {!ownedByResident && f.visibility === "people" && <PeoplePicker value={f.audience} onChange={(a) => setF((p) => ({ ...p, audience: a }))} />}
      <div className="row2">
        <Field label="Linked Google Sheet or doc" htmlFor="ef-lu"><input type="url" id="ef-lu" value={f.linkUrl} onChange={up("linkUrl")} placeholder="https://docs.google.com/spreadsheets/…" /></Field>
        <Field label="Link name" htmlFor="ef-ll"><input type="text" id="ef-ll" value={f.linkLabel} onChange={up("linkLabel")} placeholder="Mentor chart" /></Field>
      </div>
      {d.faculty && f.type === "mentor" && (
        <div>
          <label className="inline"><input type="checkbox" checked={f.makeDefault} onChange={up("makeDefault")} /> <span>Use this link for every mentor day that has no link of its own</span></label>
          <span className="hint">{safeUrl(d.links.mentorChart) ? "A default mentor chart is set. Mentor days without a link show it automatically." : "No default mentor chart yet."}</span>
        </div>
      )}
      <Field label="Details" htmlFor="ef-ds"><textarea id="ef-ds" value={f.description} onChange={up("description")} placeholder="What to prepare, who presents" /></Field>
      <Field label="Attach slides and videos" hint={d.faculty ? "Residents see an attachment only once it is released and not hidden." : null}>
        <div className="checks">{d.media.length ? d.media.map((x) => (
          <label key={x.id}><input type="checkbox" checked={f.mediaIds.includes(x.id)} onChange={() => toggle("mediaIds", x.id)} /> <span>{x.title} <span className="muted small">{x.kind === "video" ? "video" : "slides"}{d.faculty && releaseStatus(x).k !== "live" ? ", " + releaseStatus(x).t.toLowerCase() : ""}</span></span></label>
        )) : <span className="muted small">No slides or videos in the library yet.</span>}</div>
      </Field>
      <Field label="Attach articles">
        <div className="checks">{d.articles.length ? d.articles.map((x) => (
          <label key={x.id}><input type="checkbox" checked={f.articleIds.includes(x.id)} onChange={() => toggle("articleIds", x.id)} /> <span>{x.title}</span></label>
        )) : <span className="muted small">No articles yet.</span>}</div>
      </Field>
    </Modal>
  );
}

function ImportEvents({ onClose, onDone }) {
  const d = useData();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const parsed = useMemo(() => mapRows(parseDelimited(text)), [text]);
  const readFile = (file) => { if (!file) return; const r = new FileReader(); r.onload = () => setText(String(r.result)); r.readAsText(file); };
  const downloadTemplate = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([CSV_SAMPLE], { type: "text/csv" }));
    a.download = "events-template.csv"; a.click(); URL.revokeObjectURL(a.href);
  };
  const run = async () => {
    const importId = newId();
    try {
      for (let i = 0; i < parsed.ok.length; i += 400) {
        const b = writeBatch(db);
        parsed.ok.slice(i, i + 400).forEach((e) => b.set(doc(db, "events", newId()), { ...e, visibility: "everyone", audience: [], mediaIds: [], articleIds: [], ownerId: null, seriesId: null, importId, rev: 0, createdBy: d.me.uid, updatedAt: new Date().toISOString() }));
        setBusy("Importing " + Math.min(i + 400, parsed.ok.length) + " of " + parsed.ok.length + "…");
        await b.commit();
      }
      onDone(parsed.ok[0].start);
    } catch (err) { setBusy(""); toast(errText(err, "Import failed. Nothing after the last saved batch was added.")); }
  };
  return (
    <Modal wide eyebrow="Bulk import" title="Import events from a spreadsheet" onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!parsed.ok.length || !!busy} onClick={run}>{busy || (parsed.ok.length ? "Import " + parsed.ok.length + " event" + (parsed.ok.length > 1 ? "s" : "") : "Import")}</button></>}>
      <p style={{ margin: 0 }}>Make a sheet with these columns, in any order. Title, Date and Start are required.</p>
      <div className="preview"><span>{CSV_HEAD}</span></div>
      <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
        <li>Dates like 2027-01-07 or 1/7/2027. Times like 12:00 PM or 13:00.</li>
        <li>Type is one of: {Object.values(TYPES).map((t) => t.label).join(", ")}. Anything else becomes Other.</li>
        <li>From Google Sheets: select the rows including the header, copy, and paste below. Or download the sheet as CSV and choose the file.</li>
      </ul>
      <div className="actions"><button type="button" className="btn" onClick={downloadTemplate}>Download template</button></div>
      <Field label="CSV file" htmlFor="im-f"><input type="file" id="im-f" accept=".csv,text/csv,.tsv,.txt" onChange={(e) => readFile(e.target.files[0])} /></Field>
      <Field label="Or paste rows" htmlFor="im-t"><textarea id="im-t" value={text} onChange={(e) => setText(e.target.value)} placeholder={CSV_HEAD} /></Field>
      {parsed.ok.length > 0 && (
        <div className="tablebox"><table className="list"><thead><tr><th>Date</th><th>Time</th><th>Title</th><th>Type</th></tr></thead><tbody>
          {parsed.ok.slice(0, 50).map((e, i) => <tr key={i}><td className="mono small">{fmtDay(e.start)}</td><td className="mono small">{fmtTime(e.start)}–{fmtTime(e.end)}</td><td>{e.title}</td><td>{typeLabel(e.type)}</td></tr>)}
        </tbody></table></div>
      )}
      {parsed.ok.length > 50 && <p className="small muted">and {parsed.ok.length - 50} more</p>}
      {parsed.bad.length > 0 && <div className="banner warn"><p><b>{parsed.bad.length} row{parsed.bad.length > 1 ? "s" : ""} skipped.</b> {parsed.bad.slice(0, 8).map((b) => "Row " + b.line + ": " + b.why).join("; ")}{parsed.bad.length > 8 ? "; …" : ""}</p></div>}
    </Modal>
  );
}

export function downloadIcs(events) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buildIcs(events, { name: "Elite Orthosport Residency", appUrl: location.origin })], { type: "text/calendar" }));
  a.download = "residency-calendar.ics"; a.click(); URL.revokeObjectURL(a.href);
}
