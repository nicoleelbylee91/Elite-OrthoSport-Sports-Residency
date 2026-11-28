import { TYPES, safeUrl } from "./util.js";

export const CSV_HEAD = "Title,Date,Start,End,Type,Location,Details,Link";
export const CSV_SAMPLE = CSV_HEAD + "\nCardiology didactics,2027-01-07,12:00 PM,1:00 PM,Didactics,Conference room A,Heart failure,\nMentor day,2027-01-14,8:00 AM,12:00 PM,Mentor day,,,https://docs.google.com/spreadsheets/d/your-sheet-id\n";

// Parses CSV or tab-separated text (what Google Sheets puts on the clipboard).
export function parseDelimited(text) {
  text = String(text || "").replace(/^﻿/, "");
  const first = text.split(/\r?\n/)[0] || "";
  const sep = first.includes("\t") ? "\t" : ",";
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === "") q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

function parseDateRaw(v) {
  v = String(v || "").trim(); let m;
  if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return [+m[1], +m[2], +m[3]];
  if ((m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))) { let y = +m[3]; if (y < 100) y += 2000; return [y, +m[1], +m[2]]; }
  const d = new Date(v); return isNaN(d) ? null : [d.getFullYear(), d.getMonth() + 1, d.getDate()];
}
export function parseDateStr(v) {
  const r = parseDateRaw(v); if (!r) return null;
  const d = new Date(r[0], r[1] - 1, r[2]);
  return d.getMonth() === r[1] - 1 && d.getDate() === r[2] ? r : null;
}
export function parseTimeStr(v) {
  v = String(v || "").trim().toLowerCase().replace(/\./g, "");
  const m = v.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm|a|p)?$/); if (!m) return null;
  let h = +m[1]; const mi = +(m[2] || 0); const ap = m[3];
  if (ap) { if (h > 12 || h === 0) return null; if (h === 12) h = 0; if (ap[0] === "p") h += 12; }
  if (h > 23 || mi > 59) return null; return [h, mi];
}
export function matchType(v) {
  v = String(v || "").trim().toLowerCase(); if (!v) return "other";
  for (const [k, t] of Object.entries(TYPES)) if (k === v || t.label.toLowerCase() === v) return k;
  for (const [k, t] of Object.entries(TYPES)) if (t.label.toLowerCase().includes(v) || v.includes(t.label.toLowerCase().split(" ")[0])) return k;
  return "other";
}
export function mapRows(rows) {
  if (!rows.length) return { ok: [], bad: [] };
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const col = (...names) => h.findIndex((x) => names.some((n) => x === n || x.startsWith(n)));
  const ix = { t: col("title", "event", "name", "session"), d: col("date", "day"), s: col("start"), e: col("end"), ty: col("type", "category"), l: col("location", "where", "room"), ds: col("details", "description", "notes"), lk: col("link", "url", "sheet") };
  const ok = [], bad = [];
  if (ix.t < 0 || ix.d < 0 || ix.s < 0) return { ok, bad: [{ line: 1, why: "The first row must be headers, including Title, Date and Start." }] };
  rows.slice(1).forEach((r, i) => {
    const g = (k) => (ix[k] >= 0 ? String(r[ix[k]] || "").trim() : ""); const line = i + 2;
    const title = g("t"), dd = parseDateStr(g("d")), ts = parseTimeStr(g("s")), te = g("e") ? parseTimeStr(g("e")) : null;
    if (!title) return bad.push({ line, why: "no title" });
    if (!dd) return bad.push({ line, why: `date "${g("d")}" not recognized` });
    if (!ts) return bad.push({ line, why: `start time "${g("s")}" not recognized` });
    if (g("e") && !te) return bad.push({ line, why: `end time "${g("e")}" not recognized` });
    const st = new Date(dd[0], dd[1] - 1, dd[2], ts[0], ts[1]);
    const en = te ? new Date(dd[0], dd[1] - 1, dd[2], te[0], te[1]) : new Date(st.getTime() + 3600e3);
    if (en <= st) return bad.push({ line, why: "ends before it starts" });
    const link = g("lk"); if (link && !safeUrl(link)) return bad.push({ line, why: "link must start with https://" });
    ok.push({ title: title.slice(0, 300), type: matchType(g("ty")), location: g("l"), description: g("ds"), linkUrl: link, linkLabel: "", start: st.toISOString(), end: en.toISOString() });
  });
  return { ok, bad };
}
