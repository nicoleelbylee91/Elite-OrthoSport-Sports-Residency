import test from "node:test";
import assert from "node:assert/strict";
import { recurDates } from "./recur.js";
import { parseDelimited, mapRows, parseTimeStr, CSV_SAMPLE } from "./csv.js";
import { phiScan } from "./phi.js";

test("monthly on the same weekday keeps the nth weekday", () => {
  const ds = recurDates(new Date(2027, 0, 12, 12), "mn", new Date(2027, 5, 30));
  assert.deepEqual(ds.map((d) => d.getDate()), [12, 9, 9, 13, 11, 8]);
  assert.ok(ds.every((d) => d.getDay() === 2));
});
test("weekdays skip Saturday and Sunday", () => {
  const ds = recurDates(new Date(2027, 0, 12, 12), "wd", new Date(2027, 0, 20, 23, 59));
  assert.equal(ds.length, 7);
  assert.ok(ds.every((d) => d.getDay() > 0 && d.getDay() < 6));
});
test("every 2 weeks", () => {
  assert.equal(recurDates(new Date(2027, 0, 12), "w2", new Date(2027, 2, 1)).length, 4);
});
test("monthly on the 31st skips short months", () => {
  const ds = recurDates(new Date(2027, 0, 31), "m1", new Date(2027, 4, 31));
  assert.deepEqual(ds.map((d) => d.getMonth()), [0, 2, 4]);
});
test("CSV and pasted tab rows import, bad rows are reported", () => {
  const r = mapRows(parseDelimited(CSV_SAMPLE + "Bad,13/40/2027,9,,,,,\n"));
  assert.equal(r.ok.length, 2);
  assert.equal(r.ok[1].type, "mentor");
  assert.equal(r.bad.length, 1);
  const t = mapRows(parseDelimited("Title\tDate\tStart\n\"Club, journal\"\t1/21/2027\t7:30 am"));
  assert.equal(t.ok[0].title, "Club, journal");
  assert.equal(new Date(t.ok[0].start).getHours(), 7);
});
test("times", () => {
  assert.deepEqual(parseTimeStr("12:00 PM"), [12, 0]);
  assert.deepEqual(parseTimeStr("12 am"), [0, 0]);
  assert.deepEqual(parseTimeStr("13:30"), [13, 30]);
  assert.equal(parseTimeStr("13 pm"), null);
});
test("identifier scan", () => {
  assert.deepEqual(phiScan("Seen 3/4/2026, MRN 12345678"), ["a date", "a long number (MRN or account number?)", "the word MRN"]);
  assert.deepEqual(phiScan("62-year-old with dyspnea"), []);
});
