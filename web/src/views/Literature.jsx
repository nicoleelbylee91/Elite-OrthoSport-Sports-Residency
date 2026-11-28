import { useState } from "react";
import { doc, setDoc, updateDoc, writeBatch, collection, Timestamp } from "firebase/firestore";
import { db } from "../firebase.js";
import { useData } from "../data.jsx";
import { Modal, DeleteButton, Field, Pill, ICON, useToast, errText } from "../components/ui.jsx";
import { normFolder, inFolder, safeUrl, releaseStatus, released, toDate, toLocalInput } from "../lib/util.js";
import { FolderNav, folderOfArticle, allFolders, linkedEventsLine, RenameFolder, releaseNow } from "./Library.jsx";

export default function Literature() {
  const d = useData();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState("");
  const [modal, setModal] = useState(null);
  const ql = q.toLowerCase();
  const matching = d.articles
    .filter((a) => !ql || [a.title, a.authors, a.journal, (a.tags || []).join(" "), a.summary].join(" ").toLowerCase().includes(ql))
    .sort((a, b) => (b.year || 0) - (a.year || 0) || String(a.title).localeCompare(b.title));
  const list = matching.filter((a) => inFolder(folderOfArticle(a), folder));
  const groups = {};
  list.forEach((a) => (groups[folderOfArticle(a)] = groups[folderOfArticle(a)] || []).push(a));
  const names = Object.keys(groups).sort((a, b) => (a === "Unfiled" ? 1 : b === "Unfiled" ? -1 : a.localeCompare(b)));
  const toggle = async (a) => {
    try { await updateDoc(doc(db, "articles", a.id), { hidden: !a.hidden }); toast(a.hidden ? "Now visible to residents" : "Hidden from residents"); }
    catch (e) { toast(errText(e, "Couldn't change visibility.")); }
  };
  return (
    <>
      <div className="viewhead">
        <div><h2>Literature review</h2><p>Assigned reading for journal club and didactics, newest first.</p></div>
        {d.faculty && <div className="actions"><button className="btn primary" onClick={() => setModal({ kind: "form", a: null })}>Add article</button></div>}
      </div>
      <div className="toolbar"><input className="search" type="search" placeholder="Search title, author, journal or tag" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search articles" /></div>
      <div className="libwrap">
        <FolderNav items={matching} folderOf={folderOfArticle} sel={folder} onSel={setFolder} onRename={d.faculty ? () => setModal({ kind: "rename" }) : null} />
        <div style={{ minWidth: 0 }}>
          {list.length ? names.map((g) => (
            <section className="series" key={g}>
              <header><h3 style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ color: "var(--muted)", display: "inline-flex", width: 18 }}>{ICON.folder}</span>{g}</h3><span className="small muted">{groups[g].length} article{groups[g].length > 1 ? "s" : ""}</span></header>
              {groups[g].map((a) => {
                const st = releaseStatus(a), doi = a.doi ? String(a.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "") : "";
                return (
                  <article key={a.id} className={"cite" + (a.hidden ? " is-hidden" : "")}>
                    <div className="row">{d.faculty && <Pill k={st.k}>{st.t}</Pill>}{(a.tags || []).map((t) => <span key={t} className="tag">{t}</span>)}</div>
                    <div className="ttl">{a.title}</div>
                    <div className="src">{a.authors}{a.journal && <>. <i>{a.journal}</i></>}{a.year ? " " + a.year : ""}{a.citation ? "; " + a.citation : ""}.</div>
                    {a.summary && <p className="sum">{a.summary}</p>}
                    {linkedEventsLine(d, "articleIds", a.id)}
                    <div className="row">
                      {doi && <a className="btn" target="_blank" rel="noopener noreferrer" href={"https://doi.org/" + encodeURI(doi)}>DOI <span className="mono small">{doi}</span></a>}
                      {a.pmid && /^\d+$/.test(a.pmid) && <a className="btn" target="_blank" rel="noopener noreferrer" href={"https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/"}>PubMed <span className="mono small">{a.pmid}</span></a>}
                      {safeUrl(a.url) && <a className="btn" target="_blank" rel="noopener noreferrer" href={safeUrl(a.url)}>Full text</a>}
                      {d.faculty && <><button className="btn ghost" onClick={() => setModal({ kind: "form", a })}>Edit</button><button className="btn ghost" onClick={() => toggle(a)}>{a.hidden ? "Show" : "Hide"}</button></>}
                    </div>
                  </article>
                );
              })}
            </section>
          )) : <div className="empty">{d.loaded.articles ? (q ? "No articles match that search." : d.faculty ? "No articles yet. Add one with its DOI or PubMed ID." : "No articles have been posted yet.") : "Loading articles…"}</div>}
        </div>
      </div>
      {modal?.kind === "form" && <ArticleForm a={modal.a} onClose={() => setModal(null)} />}
      {modal?.kind === "rename" && <RenameFolder onClose={() => setModal(null)} />}
    </>
  );
}

function ArticleForm({ a, onClose }) {
  const d = useData();
  const toast = useToast();
  const isNew = !a;
  const [f, setF] = useState({
    title: a?.title || "", authors: a?.authors || "", journal: a?.journal || "", year: a?.year || "", citation: a?.citation || "",
    doi: a?.doi || "", pmid: a?.pmid || "", url: a?.url || "", summary: a?.summary || "", folder: a?.folder || "",
    tags: (a?.tags || []).join(", "), releaseAt: a?.releaseAt && !released(a) ? toLocalInput(toDate(a.releaseAt)) : "", hidden: !!a?.hidden,
  });
  const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const submit = async () => {
    if (f.url && !safeUrl(f.url)) return toast("The full-text link must start with https://");
    const r = f.releaseAt ? new Date(f.releaseAt) : null;
    if (r && isNaN(r)) return toast("Check the release date.");
    const data = {
      title: f.title.trim(), authors: f.authors.trim(), journal: f.journal.trim(), year: Number(f.year) || null, citation: f.citation.trim(),
      doi: f.doi.trim(), pmid: String(f.pmid).replace(/\D/g, ""), url: f.url.trim(), summary: f.summary.trim(), folder: normFolder(f.folder),
      tags: f.tags.split(",").map((s) => s.trim()).filter(Boolean),
      releaseAt: r ? Timestamp.fromDate(r) : a?.releaseAt && released(a) ? a.releaseAt : releaseNow(),
      hidden: f.hidden, updatedAt: Timestamp.now(), updatedBy: d.me.uid,
    };
    if (!data.title) return toast("Add a title.");
    setBusy(true);
    try {
      await setDoc(doc(db, "articles", a?.id || doc(collection(db, "articles")).id), { ...data, createdAt: a?.createdAt || Timestamp.now() }, { merge: true });
      toast(isNew ? "Article added" : "Saved"); onClose();
    } catch (e) { setBusy(false); toast(errText(e, "Couldn't save. Try again.")); }
  };
  const remove = async () => {
    try {
      const b = writeBatch(db);
      d.events.filter((e) => (e.articleIds || []).includes(a.id)).forEach((e) => b.update(doc(db, "events", e.id), { articleIds: e.articleIds.filter((i) => i !== a.id) }));
      b.delete(doc(db, "articles", a.id));
      await b.commit(); toast("Article deleted"); onClose();
    } catch (e) { toast(errText(e, "Couldn't delete. Try again.")); }
  };
  return (
    <Modal wide eyebrow={isNew ? "New article" : "Edit article"} title={isNew ? "Add an article" : a.title} onClose={onClose} onSubmit={submit}
      footer={<><div>{!isNew && <DeleteButton onConfirm={remove} />}</div><div className="actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}>{isNew ? "Add article" : "Save changes"}</button></div></>}>
      <Field label="Title" htmlFor="af-t"><input type="text" id="af-t" required value={f.title} onChange={up("title")} /></Field>
      <Field label="Authors" htmlFor="af-a"><input type="text" id="af-a" value={f.authors} onChange={up("authors")} placeholder="Last AB, Last CD, et al" /></Field>
      <div className="row2">
        <Field label="Journal" htmlFor="af-j"><input type="text" id="af-j" value={f.journal} onChange={up("journal")} placeholder="Am J Sports Med" /></Field>
        <Field label="Year" htmlFor="af-y"><input type="number" id="af-y" value={f.year} onChange={up("year")} /></Field>
        <Field label="Volume(issue):pages" htmlFor="af-c"><input type="text" id="af-c" value={f.citation} onChange={up("citation")} /></Field>
      </div>
      <div className="row2">
        <Field label="DOI" htmlFor="af-d"><input type="text" id="af-d" value={f.doi} onChange={up("doi")} placeholder="10.1177/…" /></Field>
        <Field label="PubMed ID" htmlFor="af-p"><input type="text" id="af-p" inputMode="numeric" value={f.pmid} onChange={up("pmid")} /></Field>
      </div>
      <Field label="Full-text link" htmlFor="af-u"><input type="url" id="af-u" value={f.url} onChange={up("url")} placeholder="https:// (a Google Drive PDF or library link works too)" /></Field>
      <Field label="Why we're reading it" htmlFor="af-s"><textarea id="af-s" value={f.summary} onChange={up("summary")} /></Field>
      <div className="row2">
        <Field label="Folder" htmlFor="af-fo" hint="Use a slash for a subfolder."><input type="text" id="af-fo" list="af-fl" value={f.folder} onChange={up("folder")} placeholder="e.g. Journal club / 2027" />
          <datalist id="af-fl">{allFolders(d).map((s) => <option key={s} value={s} />)}</datalist></Field>
        <Field label="Tags" htmlFor="af-g" hint="Separate with commas."><input type="text" id="af-g" value={f.tags} onChange={up("tags")} placeholder="ACL, return to sport" /></Field>
      </div>
      <Field label="Release date (optional)" htmlFor="af-r" hint="Leave empty to make it available now."><input type="datetime-local" id="af-r" value={f.releaseAt} onChange={up("releaseAt")} /></Field>
      <label className="inline"><input type="checkbox" checked={f.hidden} onChange={up("hidden")} /> <span>Hide from residents</span></label>
    </Modal>
  );
}
