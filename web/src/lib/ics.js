// Builds an iCalendar (RFC 5545) document. Used for the one-time calendar download.

export const TYPE_LABELS = {
  didactic: "Didactics",
  grand: "Grand rounds",
  journal: "Journal club",
  sim: "Simulation lab",
  exam: "Bedside exam session",
  mentor: "Mentor day",
  conf: "Conference",
  other: "Other",
};

export const icsDate = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export const icsEscape = (s) =>
  String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// Fold lines longer than 75 octets (RFC 5545 3.1). Counts UTF-8 bytes.
export function fold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/**
 * @param {Array<object>} events  {id,title,type,start,end,location,description,rev}
 * @param {object} opts {name, appUrl, now}
 */
export function buildIcs(events, { name = "Residency program", appUrl = "", now = new Date() } = {}) {
  const L = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Elite Orthosport Residency//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    fold("X-WR-CALNAME:" + icsEscape(name)),
    "X-PUBLISHED-TTL:PT1H",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
  ];
  const stamp = icsDate(now);
  for (const e of events) {
    if (!e.start) continue;
    const end = e.end || new Date(new Date(e.start).getTime() + 3600e3).toISOString();
    const details = [e.description, e.linkUrl ? (e.linkLabel || "Linked document") + ": " + e.linkUrl : "", appUrl ? "Materials: " + appUrl : ""]
      .filter(Boolean)
      .join("\n\n");
    L.push(
      "BEGIN:VEVENT",
      "UID:" + e.id + "@residency-app",
      "DTSTAMP:" + stamp,
      "SEQUENCE:" + (Number(e.rev) || 0),
      "DTSTART:" + icsDate(e.start),
      "DTEND:" + icsDate(end),
      fold("SUMMARY:" + icsEscape(e.title)),
    );
    if (e.location) L.push(fold("LOCATION:" + icsEscape(e.location)));
    if (details) L.push(fold("DESCRIPTION:" + icsEscape(details)));
    L.push("CATEGORIES:" + icsEscape(TYPE_LABELS[e.type] || "Other"), "END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.join("\r\n") + "\r\n";
}

// Which events a person may see. Mirrors firestore.rules.
export function visibleTo(event, user) {
  if (!user) return false;
  if (user.role === "faculty") return true;
  if (event.visibility === "everyone" || !event.visibility) return true;
  if (event.visibility === "people") return Array.isArray(event.audience) && event.audience.includes(user.uid);
  return false;
}
