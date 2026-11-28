export const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d) => { d = new Date(d); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
export const fmtDay = (d) => new Date(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
export const fmtDayLong = (d) => new Date(d).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
export const fmtTime = (d) => new Date(d).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export const fmtShort = (d) => new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" }) + ", " + fmtTime(d);
export const toLocalInput = (d) => { d = new Date(d); return dayKey(d) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
export const safeUrl = (u) => { u = String(u || "").trim(); return /^https:\/\//i.test(u) ? u : ""; };
export const isDrive = (u) => /^https:\/\/(drive|docs)\.google\.com\//i.test(String(u || ""));
export const isSheet = (u) => /^https:\/\/docs\.google\.com\/spreadsheets\//i.test(String(u || ""));
export const normFolder = (f) => String(f || "").split("/").map((x) => x.trim()).filter(Boolean).join(" / ");
export const inFolder = (f, sel) => !sel || f === sel || f.startsWith(sel + " / ");
export const toDate = (v) => (v == null ? null : typeof v.toDate === "function" ? v.toDate() : new Date(v));

export const TYPES = {
  didactic: { label: "Didactics", c: "--t-didactic" },
  grand: { label: "Grand rounds", c: "--t-grand" },
  journal: { label: "Journal club", c: "--t-journal" },
  sim: { label: "Simulation lab", c: "--t-sim" },
  exam: { label: "Bedside exam session", c: "--t-exam" },
  mentor: { label: "Mentor day", c: "--t-mentor" },
  conf: { label: "Conference", c: "--t-conf" },
  other: { label: "Other", c: "--t-other" },
};
export const typeColor = (t) => "var(" + (TYPES[t] || TYPES.other).c + ")";
export const typeLabel = (t) => (TYPES[t] || TYPES.other).label;

export const DEFAULT_RUBRIC = {
  criteria: [
    { id: "hx", name: "History taking", desc: "Focused, complete HPI with pertinent positives and negatives" },
    { id: "tech", name: "Exam technique", desc: "Correct sequence and technique; patient comfort and draping" },
    { id: "find", name: "Accuracy of findings", desc: "Findings described precisely in standard terminology" },
    { id: "ddx", name: "Clinical reasoning", desc: "Prioritized differential that ties findings to likely diagnoses" },
    { id: "plan", name: "Assessment and plan", desc: "Plan follows from the assessment; next tests and management fit" },
    { id: "comm", name: "Written communication", desc: "Organized, concise, uses an accepted note format" },
  ],
  scale: ["Not yet", "Developing", "Meets expectations", "Exceeds", "Exemplary"],
};

export const released = (x, now = new Date()) => { const r = toDate(x.releaseAt); return !r || r <= now; };
export function releaseStatus(x) {
  if (x.hidden) return { k: "hidden", t: "Hidden" };
  if (!released(x)) return { k: "sched", t: "Releases " + fmtShort(toDate(x.releaseAt)) };
  return { k: "live", t: "Live" };
}
export const avgScore = (fb) => {
  if (!fb || !fb.scores) return null;
  const v = Object.values(fb.scores).filter((n) => typeof n === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
export const gcalLink = (e, details) => {
  const icsDate = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = e.end || new Date(new Date(e.start).getTime() + 3600e3).toISOString();
  const p = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: icsDate(e.start) + "/" + icsDate(end), details: details || e.description || "", location: e.location || "" });
  return "https://calendar.google.com/calendar/render?" + p.toString();
};
