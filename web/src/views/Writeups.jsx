import { useState } from "react";
import { doc, setDoc, collection, Timestamp } from "firebase/firestore";
import { db } from "../firebase.js";
import { useData } from "../data.jsx";
import { Modal, Field, Pill, useToast, errText } from "../components/ui.jsx";
import { fmtDay, fmtDayLong, avgScore, toDate } from "../lib/util.js";
import { phiScan } from "../lib/phi.js";

const PHI = (
  <div className="banner phi"><p><b>No patient identifiers.</b> Write-ups must be de-identified before you submit: no names, initials, MRNs, dates of birth, visit or exam dates, phone numbers, addresses, room numbers or photos. Give age as a range. This app is a teaching tool, not a medical record.</p></div>
);
const when = (x) => toDate(x.submittedAt) || new Date(0);

export default function Writeups() {
  const d = useData();
  const [modal, setModal] = useState(null);
  const [who, setWho] = useState("");
  const r = d.rubric;
  let main;
  if (d.faculty) {
    const rows = d.writeups.map((it) => ({ it, fb: d.feedback[it.id] }))
      .sort((a, b) => (!!a.fb - !!b.fb) || when(b.it) - when(a.it));
    const residents = [...new Set(rows.map((x) => x.it.residentId))];
    const shown = who ? rows.filter((x) => x.it.residentId === who) : rows;
    const pending = rows.filter((x) => !x.fb).length;
    main = (
      <>
        <div className="viewhead">
          <div><h2>Exam write-ups</h2><p>{rows.length ? `${pending} waiting for feedback, ${rows.length - pending} reviewed.` : "Residents submit de-identified write-ups of live patient exams here. You score each one against the rubric."}</p></div>
          <div className="actions">
            {residents.length > 0 && <select className="search" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Show write-ups from"><option value="">All residents</option>{residents.map((u) => <option key={u} value={u}>{d.nameOf(u)}</option>)}</select>}
          </div>
        </div>
        {PHI}
        <p className="small muted" style={{ margin: "-6px 0 12px" }}>Each resident sees only their own write-ups and feedback. Faculty see all of them here.</p>
        {shown.length ? (
          <div className="tablebox"><table className="list"><thead><tr><th>Submitted</th><th>Resident</th><th>Write-up</th><th>Status</th><th>Avg</th></tr></thead><tbody>
            {shown.map(({ it, fb }) => { const a = avgScore(fb); return (
              <tr key={it.id} className="click" tabIndex={0} onClick={() => setModal({ kind: "review", it })} onKeyDown={(e) => e.key === "Enter" && setModal({ kind: "review", it })}>
                <td className="mono small">{fmtDay(when(it))}</td><td>{d.nameOf(it.residentId)}</td>
                <td>{it.title}<div className="small muted">{it.focus}{it.setting ? " · " + it.setting : ""}</div></td>
                <td>{fb ? <Pill k="live">Reviewed</Pill> : <Pill k="sched">Needs feedback</Pill>}</td><td className="score">{a != null ? a.toFixed(1) : "–"}</td>
              </tr>); })}
          </tbody></table></div>
        ) : <div className="empty">{d.loaded.writeups ? "No write-ups have been submitted yet." : "Loading write-ups…"}</div>}
      </>
    );
  } else {
    const rows = [...d.writeups].sort((a, b) => when(b) - when(a));
    main = (
      <>
        <div className="viewhead">
          <div><h2>My exam write-ups</h2><p>Submit a de-identified write-up after a live patient exam. Faculty score it against the rubric and leave comments.</p></div>
          <div className="actions"><button className="btn primary" onClick={() => setModal({ kind: "new" })}>New write-up</button></div>
        </div>
        {PHI}
        {rows.length ? (
          <div className="tablebox"><table className="list"><thead><tr><th>Submitted</th><th>Write-up</th><th>Status</th><th>Avg</th></tr></thead><tbody>
            {rows.map((it) => { const fb = d.feedback[it.id], a = avgScore(fb); return (
              <tr key={it.id} className="click" tabIndex={0} onClick={() => setModal({ kind: "mine", it })} onKeyDown={(e) => e.key === "Enter" && setModal({ kind: "mine", it })}>
                <td className="mono small">{fmtDay(when(it))}</td><td>{it.title}<div className="small muted">{it.focus}</div></td>
                <td>{fb ? <Pill k="live">Feedback ready</Pill> : <Pill k="sched">Awaiting review</Pill>}</td><td className="score">{a != null ? a.toFixed(1) : "–"}</td>
              </tr>); })}
          </tbody></table></div>
        ) : <div className="empty">{d.loaded.writeups ? "You haven't submitted a write-up yet. Use New write-up after your next exam session." : "Loading…"}</div>}
      </>
    );
  }
  return (
    <div className="wgrid">
      <div style={{ minWidth: 0 }}>{main}</div>
      <aside className="panel">
        <h3>Feedback rubric</h3>
        <ol>{r.criteria.map((c) => <li key={c.id}>{c.name}<span>{c.desc}</span></li>)}</ol>
        <div className="scale">{r.scale.map((l, i) => <span key={i}><b>{i + 1}</b> {l}</span>)}</div>
        {d.faculty && <div style={{ marginTop: 12 }}><button className="btn" onClick={() => setModal({ kind: "rubric" })}>Edit rubric</button></div>}
      </aside>
      {modal?.kind === "new" && <WriteupForm onClose={() => setModal(null)} />}
      {modal?.kind === "mine" && <ShowMine it={modal.it} onClose={() => setModal(null)} />}
      {modal?.kind === "review" && <ReviewForm it={modal.it} onClose={() => setModal(null)} />}
      {modal?.kind === "rubric" && <RubricForm onClose={() => setModal(null)} />}
    </div>
  );
}

function WriteupForm({ onClose }) {
  const d = useData();
  const toast = useToast();
  const exams = d.events.filter((e) => e.type === "exam").sort((a, b) => b.start.localeCompare(a.start)).slice(0, 20);
  const [f, setF] = useState({ title: "", focus: "Musculoskeletal", setting: "Outpatient clinic", ageBand: "18–39", eventId: "", chiefComplaint: "", history: "", exam: "", assessment: "", plan: "", reflection: "", ok: false });
  const [warned, setWarned] = useState(null);
  const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const submit = async () => {
    const hits = phiScan([f.title, f.chiefComplaint, f.history, f.exam, f.assessment, f.plan, f.reflection].join("\n"));
    if (hits.length && !warned) { setWarned(hits); return; }
    if (!f.ok) return toast("Confirm the write-up has no identifiers.");
    setBusy(true);
    try {
      const { ok, ...rest } = f;
      await setDoc(doc(collection(db, "writeups")), { ...rest, eventId: f.eventId || null, residentId: d.me.uid, attested: true, submittedAt: Timestamp.now() });
      toast("Write-up submitted"); onClose();
    } catch (e) { setBusy(false); toast(errText(e, "Couldn't submit. Try again.")); }
  };
  return (
    <Modal wide eyebrow="New write-up" title="Live patient exam write-up" onClose={onClose} onSubmit={submit}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}>Submit for feedback</button></>}>
      {PHI}
      <Field label="Title" htmlFor="wf-t"><input type="text" id="wf-t" required value={f.title} onChange={up("title")} placeholder="e.g. Knee exam: suspected meniscal tear" /></Field>
      <div className="row2">
        <Field label="Exam focus" htmlFor="wf-f"><select id="wf-f" value={f.focus} onChange={up("focus")}>{["Musculoskeletal", "Shoulder", "Knee", "Hip", "Spine", "Hand and wrist", "Foot and ankle", "Neurologic", "Cardiac", "Pulmonary", "Comprehensive"].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Setting" htmlFor="wf-st"><select id="wf-st" value={f.setting} onChange={up("setting")}>{["Outpatient clinic", "Sports medicine event", "Training room", "Inpatient", "Emergency department", "Simulated patient"].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Age range" htmlFor="wf-ag"><select id="wf-ag" value={f.ageBand} onChange={up("ageBand")}>{["Under 18", "18–39", "40–64", "65–89", "90 or older"].map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      {exams.length > 0 && <Field label="Exam session (optional)" htmlFor="wf-ev"><select id="wf-ev" value={f.eventId} onChange={up("eventId")}><option value="">None</option>{exams.map((e) => <option key={e.id} value={e.id}>{fmtDay(e.start)} · {e.title}</option>)}</select></Field>}
      <Field label="Chief complaint" htmlFor="wf-cc"><input type="text" id="wf-cc" value={f.chiefComplaint} onChange={up("chiefComplaint")} placeholder="Right knee pain for 2 weeks after a pivoting injury" /></Field>
      <Field label="History" htmlFor="wf-h"><textarea id="wf-h" value={f.history} onChange={up("history")} placeholder="HPI, pertinent history, medications, activity level" /></Field>
      <Field label="Physical exam" htmlFor="wf-x"><textarea id="wf-x" required value={f.exam} onChange={up("exam")} placeholder="Inspection, palpation, range of motion, strength, special tests" /></Field>
      <Field label="Assessment and differential" htmlFor="wf-a"><textarea id="wf-a" required value={f.assessment} onChange={up("assessment")} /></Field>
      <Field label="Plan" htmlFor="wf-p"><textarea id="wf-p" value={f.plan} onChange={up("plan")} /></Field>
      <Field label="Reflection or questions for faculty" htmlFor="wf-q"><textarea id="wf-q" value={f.reflection} onChange={up("reflection")} placeholder="What was hard about this exam? What would you like feedback on?" /></Field>
      {warned && <div className="banner phi"><p><b>Check for identifiers.</b> This looks like it may contain {warned.join(", ")}. Remove it, or submit again if it is not about the patient.</p></div>}
      <label className="inline"><input type="checkbox" checked={f.ok} onChange={up("ok")} required /> <span>I confirm this write-up contains no patient identifiers.</span></label>
    </Modal>
  );
}

function WriteupBody({ it }) {
  const d = useData();
  const ev = it.eventId && d.events.find((e) => e.id === it.eventId);
  const sec = (h, t) => t ? <div className="wu-sec"><h4>{h}</h4><p>{t}</p></div> : null;
  return (
    <>
      <dl className="kv">
        <dt>Focus</dt><dd>{it.focus}</dd><dt>Setting</dt><dd>{it.setting}</dd><dt>Age range</dt><dd>{it.ageBand}</dd>
        {ev && <><dt>Session</dt><dd>{ev.title}</dd></>}
        <dt>Submitted</dt><dd>{fmtDayLong(when(it))}</dd>
      </dl>
      {sec("Chief complaint", it.chiefComplaint)}{sec("History", it.history)}{sec("Physical exam", it.exam)}
      {sec("Assessment and differential", it.assessment)}{sec("Plan", it.plan)}{sec("Reflection", it.reflection)}
    </>
  );
}

function FeedbackView({ fb }) {
  const { rubric: r } = useData();
  return (
    <>
      <div className="rub">{r.criteria.map((c) => { const s = fb.scores?.[c.id]; return (
        <div className="c" key={c.id}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span className="nm">{c.name}</span><span className="score">{s ? s + " · " + (r.scale[s - 1] || "") : "–"}</span></div><div className="ds">{c.desc}</div></div>
      ); })}</div>
      {fb.strengths && <div className="wu-sec"><h4>Strengths</h4><p>{fb.strengths}</p></div>}
      {fb.improve && <div className="wu-sec"><h4>To work on</h4><p>{fb.improve}</p></div>}
      {fb.comments && <div className="wu-sec"><h4>Comments</h4><p>{fb.comments}</p></div>}
    </>
  );
}

function ShowMine({ it, onClose }) {
  const d = useData();
  const fb = d.feedback[it.id];
  return (
    <Modal wide eyebrow="My write-up" title={it.title} onClose={onClose} footer={<><span /><button className="btn" onClick={onClose}>Close</button></>}>
      <WriteupBody it={it} />
      <h3>Feedback</h3>
      {fb ? <FeedbackView fb={fb} /> : <p className="muted" style={{ margin: 0 }}>Faculty haven't reviewed this one yet.</p>}
    </Modal>
  );
}

function ReviewForm({ it, onClose }) {
  const d = useData();
  const toast = useToast();
  const r = d.rubric;
  const fb0 = d.feedback[it.id] || {};
  const [scores, setScores] = useState(fb0.scores || {});
  const [f, setF] = useState({ strengths: fb0.strengths || "", improve: fb0.improve || "", comments: fb0.comments || "" });
  const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = async () => {
    if (!Object.keys(scores).length) return toast("Score at least one rubric item.");
    setBusy(true);
    try {
      await setDoc(doc(db, "feedback", it.id), { ...f, scores, residentId: it.residentId, reviewerId: d.me.uid, reviewedAt: Timestamp.now() });
      toast("Feedback saved"); onClose();
    } catch (e) { setBusy(false); toast(errText(e, "Couldn't save. Try again.")); }
  };
  return (
    <Modal wide eyebrow={d.nameOf(it.residentId) + " · write-up"} title={it.title} onClose={onClose} onSubmit={submit}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}>{fb0.scores ? "Update feedback" : "Send feedback"}</button></>}>
      <WriteupBody it={it} />
      <h3>Score against the rubric</h3>
      <div className="rub">{r.criteria.map((c) => (
        <fieldset className="c" key={c.id} style={{ margin: 0 }}>
          <legend className="nm">{c.name}</legend><div className="ds">{c.desc}</div>
          <div className="opts5">{r.scale.map((l, i) => (
            <label key={i}><input type="radio" name={"sc-" + c.id} checked={scores[c.id] === i + 1} onChange={() => setScores((s) => ({ ...s, [c.id]: i + 1 }))} /> {i + 1} {l}</label>
          ))}</div>
        </fieldset>
      ))}</div>
      <Field label="Strengths" htmlFor="rf-s"><textarea id="rf-s" value={f.strengths} onChange={up("strengths")} /></Field>
      <Field label="To work on" htmlFor="rf-i"><textarea id="rf-i" value={f.improve} onChange={up("improve")} /></Field>
      <Field label="Other comments" htmlFor="rf-c"><textarea id="rf-c" value={f.comments} onChange={up("comments")} /></Field>
    </Modal>
  );
}

function RubricForm({ onClose }) {
  const d = useData();
  const toast = useToast();
  const [r, setR] = useState(() => JSON.parse(JSON.stringify(d.rubric)));
  const [busy, setBusy] = useState(false);
  const setC = (i, k, v) => setR((p) => ({ ...p, criteria: p.criteria.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }));
  const submit = async () => {
    const criteria = r.criteria.filter((c) => c.name.trim());
    if (!criteria.length) return toast("Keep at least one criterion.");
    setBusy(true);
    try { await setDoc(doc(db, "settings", "rubric"), { criteria, scale: r.scale.map((l, i) => l.trim() || d.rubric.scale[i]) }); toast("Rubric saved"); onClose(); }
    catch (e) { setBusy(false); toast(errText(e, "Couldn't save. Try again.")); }
  };
  return (
    <Modal wide eyebrow="Rubric" title="Edit the feedback rubric" onClose={onClose} onSubmit={submit}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}>Save rubric</button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {r.criteria.map((c, i) => (
          <div className="row2" style={{ alignItems: "end" }} key={c.id}>
            <Field label={"Criterion " + (i + 1)} htmlFor={"rb-n" + i}><input type="text" id={"rb-n" + i} value={c.name} onChange={(e) => setC(i, "name", e.target.value)} /></Field>
            <Field label="What good looks like" htmlFor={"rb-d" + i}><input type="text" id={"rb-d" + i} value={c.desc} onChange={(e) => setC(i, "desc", e.target.value)} /></Field>
            <button type="button" className="btn ghost" onClick={() => setR((p) => ({ ...p, criteria: p.criteria.filter((_, j) => j !== i) }))}>Remove</button>
          </div>
        ))}
      </div>
      <div><button type="button" className="btn" onClick={() => setR((p) => ({ ...p, criteria: [...p.criteria, { id: doc(collection(db, "settings")).id, name: "", desc: "" }] }))}>Add criterion</button></div>
      <Field label="Scale (1 to 5)" hint="Renaming a criterion keeps past scores. Removing one hides its past scores.">
        <div className="row2">{r.scale.map((l, i) => (
          <Field key={i} label={String(i + 1)} htmlFor={"rb-s" + i}><input type="text" id={"rb-s" + i} value={l} onChange={(e) => setR((p) => ({ ...p, scale: p.scale.map((x, j) => (j === i ? e.target.value : x)) }))} /></Field>
        ))}</div>
      </Field>
    </Modal>
  );
}
