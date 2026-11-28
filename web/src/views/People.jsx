import { useState } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import { doc, setDoc, updateDoc } from "firebase/firestore";
import { auth, db, createLogin } from "../firebase.js";
import { useData } from "../data.jsx";
import { Modal, Field, Pill, useToast, errText } from "../components/ui.jsx";

const status = (u) => (u.requested && u.active === false ? <Pill k="sched">Asked for access</Pill> : u.active === false ? <Pill k="hidden">Access off</Pill> : <Pill k="live">Active</Pill>);

export default function People() {
  const d = useData();
  const [modal, setModal] = useState(null);
  if (!d.faculty) return <div className="empty">Only faculty can manage people.</div>;
  const waiting = d.users.filter((u) => u.requested && u.active === false);
  const sorted = [...d.users].sort((a, b) => (a.role === b.role ? (a.pgy || 0) - (b.pgy || 0) || String(a.name).localeCompare(b.name) : a.role === "faculty" ? -1 : 1));
  return (
    <>
      <div className="viewhead">
        <div><h2>People</h2><p>Create logins for residents and faculty. Each new person gets an email with a link to set their password.</p></div>
        <div className="actions"><button className="btn primary" onClick={() => setModal({ u: null })}>Add a person</button></div>
      </div>
      {waiting.length > 0 && <div className="banner warn" role="status"><p>{waiting.length === 1 ? waiting[0].name + " has" : waiting.length + " people have"} asked for access. Click Edit, check their details, and tick "Can sign in" to let them in.</p></div>}
      <div className="tablebox"><table className="list"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
        {sorted.map((u) => (
          <tr key={u.id}>
            <td>{u.name}{u.id === d.me.uid && <span className="muted small"> (you)</span>}</td>
            <td className="small">{u.email}</td>
            <td>{u.role === "faculty" ? "Faculty" : "Resident" + (u.pgy ? ", PGY-" + u.pgy : "")}</td>
            <td>{status(u)}</td>
            <td><button className="btn ghost" onClick={() => setModal({ u })}>Edit</button></td>
          </tr>
        ))}
      </tbody></table></div>
      {modal && <PersonForm u={modal.u} onClose={() => setModal(null)} />}
    </>
  );
}

function PersonForm({ u, onClose }) {
  const d = useData();
  const toast = useToast();
  const isNew = !u;
  const self = u?.id === d.me.uid;
  const [f, setF] = useState({ name: u?.name || "", email: u?.email || "", role: u?.role || "resident", pgy: u?.pgy ?? 1, active: u ? u.active !== false && !u.requested : true });
  const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const submit = async () => {
    const name = f.name.trim(), email = f.email.trim().toLowerCase();
    const pgy = f.role === "resident" ? Number(f.pgy) : null;
    if (!name) return toast("Add their name.");
    setBusy(true);
    try {
      if (isNew) {
        if (d.users.some((x) => String(x.email).toLowerCase() === email)) { setBusy(false); return toast("Someone with that email is already on the list."); }
        let uid;
        try { uid = await createLogin(email); }
        catch (e) {
          setBusy(false);
          if (e?.code === "auth/email-already-in-use") return toast("That email already has a login. Ask them to sign in and click \"Ask faculty for access\", then turn their access on here.");
          if (e?.code === "auth/invalid-email") return toast("Check the email address.");
          throw e;
        }
        await setDoc(doc(db, "users", uid), { name, email, role: f.role, pgy, active: true, createdAt: new Date().toISOString(), createdBy: d.me.uid });
        await sendPasswordResetEmail(auth, email, { url: location.origin });
        toast("Login created. " + name + " will get an email to set a password.");
      } else {
        const data = { name, role: self ? u.role : f.role, pgy: (self ? u.role : f.role) === "resident" ? pgy : null, updatedAt: new Date().toISOString(), updatedBy: d.me.uid };
        if (!self) Object.assign(data, { active: f.active, requested: false });
        await updateDoc(doc(db, "users", u.id), data);
        toast("Saved");
      }
      onClose();
    } catch (e) { setBusy(false); toast(errText(e, "Couldn't save. Try again.")); }
  };
  const resend = async () => {
    try { await sendPasswordResetEmail(auth, u.email, { url: location.origin }); toast("Password email sent to " + u.email); }
    catch (e) { toast(errText(e, "Couldn't send the email.")); }
  };
  return (
    <Modal eyebrow={isNew ? "New login" : "Edit person"} title={isNew ? "Add a person" : u.name} onClose={onClose} onSubmit={submit}
      footer={<><div>{!isNew && <button type="button" className="btn" onClick={resend}>Send password email</button>}</div><div className="actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}>{busy ? "Saving…" : isNew ? "Create login" : "Save"}</button></div></>}>
      <Field label="Full name" htmlFor="pf-n"><input type="text" id="pf-n" required value={f.name} onChange={up("name")} /></Field>
      <Field label="Email" htmlFor="pf-e" hint={isNew ? "They sign in with this address." : "To change an email, add the person again with the new address and turn off this login."}>
        <input type="email" id="pf-e" required value={f.email} onChange={up("email")} disabled={!isNew} />
      </Field>
      <div className="row2">
        <Field label="Role" htmlFor="pf-r"><select id="pf-r" value={f.role} onChange={up("role")} disabled={self}><option value="resident">Resident</option><option value="faculty">Faculty</option></select></Field>
        {f.role === "resident" && <Field label="PGY year" htmlFor="pf-p"><select id="pf-p" value={f.pgy || 1} onChange={up("pgy")}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>PGY-{n}</option>)}</select></Field>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>{f.role === "faculty" ? "Faculty see every event, write-up and feedback, manage the library, and can add people." : "Residents see the shared calendar and library, can add their own events, and see only their own write-ups and feedback."}</p>
      {!isNew && !self && <label className="inline"><input type="checkbox" checked={f.active} onChange={up("active")} /> <span>Can sign in (untick to turn off access, for example after graduation)</span></label>}
    </Modal>
  );
}
