// Dates for a repeating event, from the first start through `until` (inclusive).
// rp: d1 daily, wd weekdays, w1/w2/w4 every N weeks, m1 monthly same date, mn monthly same weekday (e.g. 2nd Tuesday)
export function recurDates(st, rp, until, max = 200) {
  const out = [];
  if (isNaN(st) || isNaN(until)) return out;
  const nth = Math.floor((st.getDate() - 1) / 7), wd = st.getDay();
  for (let i = 0; out.length <= max && i < 3000; i++) {
    let d = new Date(st);
    if (rp === "d1") d.setDate(st.getDate() + i);
    else if (rp === "wd") { d.setDate(st.getDate() + i); if (d > until) break; if (d.getDay() === 0 || d.getDay() === 6) continue; }
    else if (rp[0] === "w") d.setDate(st.getDate() + i * 7 * Number(rp.slice(1)));
    else if (rp === "m1") {
      d = new Date(st.getFullYear(), st.getMonth() + i, 1, st.getHours(), st.getMinutes());
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      if (st.getDate() > last) { if (d > until) break; continue; }
      d.setDate(st.getDate());
    } else if (rp === "mn") {
      d = new Date(st.getFullYear(), st.getMonth() + i, 1, st.getHours(), st.getMinutes());
      const mo = d.getMonth();
      d.setDate(1 + ((wd - d.getDay() + 7) % 7) + nth * 7);
      if (d.getMonth() !== mo) { if (d > until) break; continue; }
    } else return [st];
    if (d > until) break;
    out.push(d);
  }
  return out;
}
