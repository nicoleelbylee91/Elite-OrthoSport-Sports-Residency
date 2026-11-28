import { useMemo, useState } from "react";
import { doc, setDoc, updateDoc, deleteDoc, writeBatch, collection, Timestamp } from "firebase/firestore";
import { db } from "../firebase.js";
import { useData } from "../data.jsx";
import { Modal, DeleteButton, Field, Pill, ICON, useToast, errText } from "../components/ui.jsx";
import { fmtDay, fmtShort, normFolder, inFolder, isDrive, safeUrl, releaseStatus, released, toDate, toLocalInput } from "../lib/util.js";

/** "Available now" is stamped a little in the past so residents' release queries pick it up right away. */
export const releaseNow = () => Timestamp.fromMillis(Date.now() - 10 * 60 * 1000);

/** Opens a library item's link (Google Drive, YouTube and so on) in a new tab. */
export function openMedia(x, toast) {
  const u = safeUrl(x.url);
  if (u) window.open(u, "_blank", "noopener"); else toast && toast("This item doesn't have a working link.");
}

export function FolderNav({ items, folderOf, sel, onSel, onRename }) {
  const counts = {};
  items.forEach((x) => { const parts = folderOf(x).split(" / "); for (let i = 1; i <= parts.length; i++) { const k = parts.slice(0, i).join(" / "); counts[k] = (counts[k] || 0) + 1; } });
  const names = Object.keys(counts).sort((a, b) => (a === "Unfiled" ? 1 : b === "Unfiled" ? -1 : a.localeCompare(b)));
  return (
    <nav className="fnav" aria-label="Folders">
      <div className="fh">Folders</div>
      <button aria-pressed={!sel} onClick={() => onSel("")}><span className="n">{ICON.folder}All</span><span className="c">{items.length}</span></button>
      {names.map((n) => (
        <button key={n} aria-pressed={sel === n} onClick={() => onSel(n)} style={{ paddingLeft: 8 + (n.split(" / ").length - 1) * 14 }}>
          <span className="n">{ICON.folder}{n.split(" / ").pop()}</span><span className="c">{counts[n]}</span>
        </button>
      ))}
      {onRename && names.some((n) => n !== "Unfiled") && <button type="button" onClick={onRename} style={{ color: "var(--accent)", marginTop: 6 }}>Rename a folder…</button>}
    </nav>
  );
}

export const folderOfMedia = (x) => normFolder(x.folder) || "Unfiled";
export const folderOfArticle = (x) => normFolder(x.folder) || "Unfiled";
export const allFolders = (d) => [...new Set([...d.media, ...d.articles].map((x) => normFolder(x.folder)).filter(Boolean))].sort();

export function linkedEventsLine(d, kind, id) {
  const evs = d.events.filter((e) => (e[kind] || []).includes(id));
  if (!evs.length) return null;
  return <div className="links">On the calendar: {evs.map((e, i) => <span key={e.id}>{i ? ", " : ""}<b>{e.title}</b> ({fmtDay(e.start)})</span>)}</div>;
}

export function RenameFolder({ onClose }) {
  const d = useData();
  const toast = useToast();
  const fs = allFolders(d);
  const [o, setO] = useState(fs[0] || "");
  const [n, setN] = useState(fs[0] || "");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const nn = normFolder(n);
    if (!nn || nn === o) return onClose();
    const mv = (f) => (f === o ? nn : nn + f.slice(o.length));
    setBusy(true);
    try {
      const b = writeBatch(db); let c = 0;
      for (const [col, list] of [["media", d.media], ["articles", d.articles]])
        for (const x of list) { const f = normFolder(x.folder); if (f && inFolder(f, o)) { b.update(doc(db, col, x.id), { folder: mv(f) }); c++; } }
      await b.commit();
      toast(c + " item" + (c === 1 ? "" : "s") + " moved"); onClose();
    } catch (e) { setBusy(false); toast(errText(e, "Couldn't rename. Try again.")); }
  };
  return (
    <Modal eyebrow="Folders" title="Rename a folder" onClose={onClose} onSubmit={submit}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}>Rename</button></>}>
      <Field label="Folder" htmlFor="rn-o"><select id="rn-o" value={o} onChange={(e) => { setO(e.target.value); setN(e.target.value); }}>{fs.map((f) => <option key={f}>{f}</option>)}</select></Field>
      <Field label="New name" htmlFor="rn-n" hint="Use a slash for a subfolder, like Cardiology / Heart failure. Moves every slide, video and article in it, including subfolders.">
        <input type="text" id="rn-n" required value={n} onChange={(e) => setN(e.target.value)} />
      </Field>
    </Modal>
  );
}

export default function Library() {
  const d = useData();
  const toast = useToast();
  const [kind, setKind] = useState("all");
  const [folder, setFolder] = useState("");
  const [modal, setModal] = useState(null);
  const byKind = d.media.filter((x) => kind === "all" || x.kind === kind);
  const items = byKind.filter((x) => inFolder(folderOfMedia(x), folder));
  const groups = useMemo(() => {
    const g = {};
    items.forEach((x) => (g[folderOfMedia(x)] = g[folderOfMedia(x)] || []).push(x));
    return Object.entries(g).sort(([a], [b]) => (a === "Unfiled" ? 1 : b === "Unfiled" ? -1 : a.localeCompare(b)));
  }, [items]);
  const toggleHidden = async (x) => {
    try { await updateDoc(doc(db, "media", x.id), { hidden: !x.hidden }); toast(x.hidden ? "Now visible to residents" : "Hidden from residents"); }
    catch (e) { toast(errText(e, "Couldn't change visibility.")); }
  };
  return (
    <>
      <div className="viewhead">
        <div><h2>Slides &amp; videos</h2><p>Lecture decks and recorded sessions. {d.faculty ? "Items release on their scheduled date. Hidden items stay invisible to residents until you show them." : "New items appear here as they are released."}</p></div>
        {d.faculty && <div className="actions"><button className="btn" onClick={() => setModal({ kind: "sched" })}>Schedule a folder</button><button className="btn primary" onClick={() => setModal({ kind: "form", x: null })}>Add slides or video</button></div>}
      </div>
      <div className="toolbar"><div className="seg" role="group" aria-label="Filter">
        {[["all", "All"], ["slides", "Slides"], ["video", "Videos"]].map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}
      </div></div>
      <div className="libwrap">
        <FolderNav items={byKind} folderOf={folderOfMedia} sel={folder} onSel={setFolder} onRename={d.faculty ? () => setModal({ kind: "rename" }) : null} />
        <div style={{ minWidth: 0 }}>
          {groups.length ? groups.map(([g, list]) => {
            list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (toDate(a.releaseAt) || 0) - (toDate(b.releaseAt) || 0));
            const next = list.filter((x) => !x.hidden && !released(x)).sort((a, b) => toDate(a.releaseAt) - toDate(b.releaseAt))[0];
            return (
              <section className="series" key={g}>
                <header><h3 style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ color: "var(--muted)", display: "inline-flex", width: 18 }}>{ICON.folder}</span>{g}</h3>
                  <span className="small muted">{list.length} item{list.length > 1 ? "s" : ""}{d.faculty && next ? " · next release " + fmtShort(toDate(next.releaseAt)) : ""}</span></header>
                <div className="cards">{list.map((x) => {
                  const st = releaseStatus(x);
                  return (
                    <article key={x.id} className={"mcard" + (x.hidden ? " is-hidden" : "")}>
                      <div className="row"><span className="kind">{ICON[x.kind === "video" ? "video" : "slides"]}{x.kind === "video" ? "Video" : "Slides"}{isDrive(x.url) ? " · Google Drive" : " · link"}</span>{d.faculty && <Pill k={st.k}>{st.t}</Pill>}</div>
                      <div className="t">{x.title}</div>
                      {x.notes && <div className="small muted">{x.notes}</div>}
                      {linkedEventsLine(d, "mediaIds", x.id)}
                      <div className="foot">
                        <button className="btn" onClick={() => openMedia(x, toast)}>{x.kind === "video" ? "Watch" : "Open"}</button>
                        {d.faculty && <><button className="btn ghost" onClick={() => setModal({ kind: "form", x })}>Edit</button><button className="btn ghost" onClick={() => toggleHidden(x)}>{x.hidden ? "Show" : "Hide"}</button></>}
                      </div>
                    </article>
                  );
                })}</div>
              </section>
            );
          }) : <div className="empty">{d.loaded.media ? (d.faculty ? "No slides or videos yet. Add one with a Google Drive link." : "No slides or videos have been released yet.") : "Loading the library…"}</div>}
        </div>
      </div>
      {modal?.kind === "form" && <MediaForm x={modal.x} onClose={() => setModal(null)} />}
      {modal?.kind === "sched" && <ScheduleFolder onClose={() => setModal(null)} />}
      {modal?.kind === "rename" && <RenameFolder onClose={() => setModal(null)} />}
    </>
  );
}

function MediaForm({ x, onClose }) {
  const d = useData();
  const toast = useToast();
  const isNew = !x;
  const later = x && !released(x);
  const [f, setF] = useState({
    title: x?.title || "", kind: x?.kind || "slides", url: x?.url || "", folder: x?.folder || "",
    order: x?.order ?? d.media.length + 1, release: later ? "later" : "now", releaseAt: x?.releaseAt ? toLocalInput(toDate(x.releaseAt)) : "",
    hidden: !!x?.hidden, notes: x?.notes || "",
  });
  const [busy, setBusy] = useState("");
  const up = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = async () => {
    const id = x?.id || doc(collection(db, "media")).id;
    let releaseAt;
    if (f.release === "later") { const r = new Date(f.releaseAt); if (isNaN(r)) return toast("Pick a release date and time."); releaseAt = Timestamp.fromDate(r); }
    else releaseAt = later || !x?.releaseAt ? releaseNow() : x.releaseAt;
    const data = { title: f.title.trim(), kind: f.kind, source: "link", folder: normFolder(f.folder), order: Number(f.order) || 0, releaseAt, hidden: f.hidden, notes: f.notes.trim(), updatedAt: Timestamp.now(), updatedBy: d.me.uid };
    if (!data.title) return toast("Add a title.");
    if (!safeUrl(f.url)) return toast("Enter a link that starts with https://");
    data.url = f.url.trim();
    try {
      setBusy("Saving…");
      await setDoc(doc(db, "media", id), { ...data, createdAt: x?.createdAt || Timestamp.now() }, { merge: true });
      toast(isNew ? "Added to the library" : "Saved"); onClose();
    } catch (e) { setBusy(""); toast(errText(e, "Couldn't save. Try again.")); }
  };
  const remove = async () => {
    try {
      const b = writeBatch(db);
      d.events.filter((e) => (e.mediaIds || []).includes(x.id)).forEach((e) => b.update(doc(db, "events", e.id), { mediaIds: e.mediaIds.filter((i) => i !== x.id) }));
      b.delete(doc(db, "media", x.id));
      await b.commit();
      toast("Item deleted"); onClose();
    } catch (e) { toast(errText(e, "Couldn't delete. Try again.")); }
  };

  return (
    <Modal wide eyebrow={isNew ? "New item" : "Edit item"} title={isNew ? "Add slides or a video" : x.title} onClose={onClose} onSubmit={submit}
      footer={<><div>{!isNew && <DeleteButton onConfirm={remove} />}</div><div className="actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={!!busy}>{busy || (isNew ? "Add to library" : "Save changes")}</button></div></>}>
      <Field label="Title" htmlFor="mf-t"><input type="text" id="mf-t" required value={f.title} onChange={up("title")} placeholder="e.g. Nutrition for the athlete" /></Field>
      <div className="row2">
        <Field label="Kind" htmlFor="mf-k"><select id="mf-k" value={f.kind} onChange={up("kind")}><option value="slides">Slides (PowerPoint or PDF)</option><option value="video">Video</option></select></Field>
      </div>
      <Field label="Link" htmlFor="mf-u" hint={isDrive(f.url) ? "Google Drive link recognized. In Drive, set sharing so residents can open it." : "In Google Drive, right-click the file, choose Share, set access so residents can open it, then Copy link and paste it here. YouTube, OneDrive and Box links work too."}>
        <input type="url" id="mf-u" required value={f.url} onChange={up("url")} placeholder="https://drive.google.com/file/d/…/view" />
      </Field>
      <div className="row2">
        <Field label="Folder" htmlFor="mf-s" hint="Use a slash for a subfolder."><input type="text" id="mf-s" list="mf-sl" value={f.folder} onChange={up("folder")} placeholder="e.g. Sports medicine / Nutrition" />
          <datalist id="mf-sl">{allFolders(d).map((s) => <option key={s} value={s} />)}</datalist></Field>
        <Field label="Order in folder" htmlFor="mf-o"><input type="number" id="mf-o" min="0" value={f.order} onChange={up("order")} /></Field>
      </div>
      <div className="row2">
        <Field label="Release" htmlFor="mf-r"><select id="mf-r" value={f.release} onChange={up("release")}><option value="now">Available now</option><option value="later">On a date</option></select></Field>
        {f.release === "later" && <Field label="Release date and time" htmlFor="mf-rd"><input type="datetime-local" id="mf-rd" value={f.releaseAt} onChange={up("releaseAt")} /></Field>}
      </div>
      <label className="inline"><input type="checkbox" checked={f.hidden} onChange={up("hidden")} /> <span>Hide from residents, even after the release date</span></label>
      <Field label="Notes for residents" htmlFor="mf-n"><textarea id="mf-n" value={f.notes} onChange={up("notes")} placeholder="Watch before Thursday's session" /></Field>
    </Modal>
  );
}

function ScheduleFolder({ onClose }) {
  const d = useData();
  const toast = useToast();
  const folders = [...new Set(d.media.map(folderOfMedia))].sort();
  const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(7, 0, 0, 0);
  const [f, setF] = useState({ folder: folders[0] || "", start: toLocalInput(t), n: 1, unit: "w", unhide: true });
  const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const plan = useMemo(() => {
    const n = Math.max(1, Number(f.n) || 1), d0 = new Date(f.start);
    if (isNaN(d0)) return [];
    return d.media.filter((m) => folderOfMedia(m) === f.folder).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((m, i) => {
      const dt = new Date(d0);
      if (f.unit === "d") dt.setDate(dt.getDate() + i * n); else if (f.unit === "w") dt.setDate(dt.getDate() + i * n * 7); else dt.setMonth(dt.getMonth() + i * n);
      return { m, dt };
    });
  }, [f, d.media]);
  if (!folders.length) return <Modal eyebrow="Release schedule" title="Schedule a folder" onClose={onClose}><p>Add some slides or videos first.</p></Modal>;
  const submit = async () => {
    if (!plan.length) return toast("Pick a start date.");
    setBusy(true);
    try {
      const b = writeBatch(db);
      plan.forEach(({ m, dt }) => b.update(doc(db, "media", m.id), f.unhide ? { releaseAt: Timestamp.fromDate(dt), hidden: false } : { releaseAt: Timestamp.fromDate(dt) }));
      await b.commit();
      toast(plan.length + " items scheduled"); onClose();
    } catch (e) { setBusy(false); toast(errText(e, "Couldn't schedule. Try again.")); }
  };
  return (
    <Modal eyebrow="Release schedule" title="Schedule a folder" onClose={onClose} onSubmit={submit}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}>Apply schedule</button></>}>
      <p className="muted" style={{ margin: 0 }}>Releases each item in the folder in order, one at a time, on a fixed rhythm. Residents see an item from its release time onward.</p>
      <div className="row2">
        <Field label="Folder" htmlFor="sf-s"><select id="sf-s" value={f.folder} onChange={up("folder")}>{folders.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="First release" htmlFor="sf-d"><input type="datetime-local" id="sf-d" value={f.start} onChange={up("start")} /></Field>
      </div>
      <div className="row2">
        <Field label="Every" htmlFor="sf-n"><input type="number" id="sf-n" min="1" value={f.n} onChange={up("n")} /></Field>
        <Field label="Unit" htmlFor="sf-u"><select id="sf-u" value={f.unit} onChange={up("unit")}><option value="d">day(s)</option><option value="w">week(s)</option><option value="m">month(s)</option></select></Field>
      </div>
      <label className="inline"><input type="checkbox" checked={f.unhide} onChange={up("unhide")} /> <span>Unhide these items so they appear on schedule</span></label>
      <Field label="Preview"><div className="preview">{plan.length ? plan.map(({ m, dt }) => <span key={m.id}>{fmtShort(dt)}  {m.title}</span>) : "Pick a start date."}</div></Field>
    </Modal>
  );
}
