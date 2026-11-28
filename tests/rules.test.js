// Security-rule tests. Run from the repo root with:  npm run test:rules
// (starts the Firestore emulator, then runs this file).
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, Timestamp, setLogLevel, writeBatch } from "firebase/firestore";

let env;

before(async () => {
  setLogLevel("error");
  env = await initializeTestEnvironment({
    projectId: "demo-residency",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const past = Timestamp.fromMillis(Date.now() - 864e5), future = Timestamp.fromMillis(Date.now() + 864e5);
    await setDoc(doc(db, "events/pub"), { title: "Didactics", start: "2027-01-07T17:00:00.000Z", end: "2027-01-07T18:00:00.000Z", visibility: "everyone", audience: [] });
    await setDoc(doc(db, "events/fac"), { title: "Faculty meeting", start: "2027-01-07T17:00:00.000Z", end: "2027-01-07T18:00:00.000Z", visibility: "faculty", audience: [] });
    await setDoc(doc(db, "events/r1only"), { title: "Mentor meeting", start: "2027-01-07T17:00:00.000Z", end: "2027-01-07T18:00:00.000Z", visibility: "people", audience: ["r1"] });
    await setDoc(doc(db, "events/r2own"), { title: "R2 study group", start: "2027-01-07T17:00:00.000Z", end: "2027-01-07T18:00:00.000Z", visibility: "everyone", audience: [], ownerId: "r2" });
    await setDoc(doc(db, "media/live"), { title: "Live", hidden: false, releaseAt: past });
    await setDoc(doc(db, "media/later"), { title: "Later", hidden: false, releaseAt: future });
    await setDoc(doc(db, "media/hid"), { title: "Hidden", hidden: true, releaseAt: past });
    await setDoc(doc(db, "writeups/w1"), { residentId: "r1", attested: true, title: "Knee" });
    await setDoc(doc(db, "writeups/w2"), { residentId: "r2", attested: true, title: "Shoulder" });
    await setDoc(doc(db, "feedback/w1"), { residentId: "r1", scores: { hx: 3 } });
    const person = (name, role, active = true) => ({ name, email: name.replace(/ /g, "").toLowerCase() + "@test.dev", role, active });
    await setDoc(doc(db, "users/f1"), person("Faculty One", "faculty"));
    await setDoc(doc(db, "users/r1"), person("Resident One", "resident"));
    await setDoc(doc(db, "users/r2"), person("Resident Two", "resident"));
    await setDoc(doc(db, "users/gone"), person("Graduated", "resident", false));
    await setDoc(doc(db, "settings/setup"), { owner: "f1" });
  });
});
const as = (uid) => env.authenticatedContext(uid).firestore();
const ev = (extra) => ({ title: "New", start: "2027-02-01T17:00:00.000Z", end: "2027-02-01T18:00:00.000Z", visibility: "everyone", audience: [], ...extra });

test("signed-out visitors, people without a profile, and turned-off accounts see nothing", async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "events/pub")));
  await assertFails(getDoc(doc(as("stranger"), "events/pub")));
  await assertFails(getDoc(doc(as("gone"), "events/pub")));
});

test("event visibility: everyone, faculty only, chosen people", async () => {
  const r1 = as("r1"), r2 = as("r2"), f = as("f1");
  await assertSucceeds(getDoc(doc(r1, "events/pub")));
  await assertFails(getDoc(doc(r1, "events/fac")));
  await assertSucceeds(getDoc(doc(r1, "events/r1only")));
  await assertFails(getDoc(doc(r2, "events/r1only")));
  await assertSucceeds(getDoc(doc(f, "events/fac")));
  await assertSucceeds(getDoc(doc(f, "events/r1only")));
  // The queries the app runs for residents are allowed and return the right events.
  const pub = await assertSucceeds(getDocs(query(collection(r2, "events"), where("visibility", "==", "everyone"))));
  assert.deepEqual(pub.docs.map((d) => d.id).sort(), ["pub", "r2own"]);
  const mine = await assertSucceeds(getDocs(query(collection(r1, "events"), where("visibility", "==", "people"), where("audience", "array-contains", "r1"))));
  assert.deepEqual(mine.docs.map((d) => d.id), ["r1only"]);
  await assertFails(getDocs(collection(r1, "events")));
});

test("residents add and change only their own events, never private ones", async () => {
  const r1 = as("r1"), r2 = as("r2");
  await assertSucceeds(setDoc(doc(r1, "events/n1"), ev({ ownerId: "r1" })));
  await assertFails(setDoc(doc(r1, "events/n2"), ev({ ownerId: "r2" })));
  await assertFails(setDoc(doc(r1, "events/n3"), ev({ ownerId: "r1", visibility: "faculty" })));
  await assertFails(setDoc(doc(r1, "events/n4"), ev({ ownerId: null })));
  await assertSucceeds(updateDoc(doc(r2, "events/r2own"), { title: "Renamed" }));
  await assertFails(updateDoc(doc(r1, "events/r2own"), { title: "Hijacked" }));
  await assertFails(updateDoc(doc(r1, "events/pub"), { title: "Hijacked" }));
  await assertFails(deleteDoc(doc(r1, "events/r2own")));
  await assertSucceeds(deleteDoc(doc(r2, "events/r2own")));
  await assertSucceeds(setDoc(doc(as("f1"), "events/n5"), ev({ visibility: "people", audience: ["r1"] })));
});

test("library: residents only read released, unhidden items and can't edit", async () => {
  const r1 = as("r1");
  await assertSucceeds(getDoc(doc(r1, "media/live")));
  await assertFails(getDoc(doc(r1, "media/later")));
  await assertFails(getDoc(doc(r1, "media/hid")));
  const q = await assertSucceeds(getDocs(query(collection(r1, "media"), where("hidden", "==", false), where("releaseAt", "<=", Timestamp.fromMillis(Date.now() - 60e3)))));
  assert.deepEqual(q.docs.map((d) => d.id), ["live"]);
  await assertFails(updateDoc(doc(r1, "media/live"), { hidden: true }));
  await assertSucceeds(getDoc(doc(as("f1"), "media/hid")));
  await assertSucceeds(updateDoc(doc(as("f1"), "media/hid"), { hidden: false }));
});

test("write-ups and feedback stay private to each resident", async () => {
  const r1 = as("r1"), r2 = as("r2"), f = as("f1");
  await assertSucceeds(getDoc(doc(r1, "writeups/w1")));
  await assertFails(getDoc(doc(r1, "writeups/w2")));
  await assertSucceeds(getDoc(doc(r1, "feedback/w1")));
  await assertFails(getDoc(doc(r2, "feedback/w1")));
  await assertFails(getDocs(collection(r1, "writeups")));
  await assertSucceeds(getDocs(query(collection(r1, "writeups"), where("residentId", "==", "r1"))));
  await assertSucceeds(getDocs(collection(f, "writeups")));
  await assertSucceeds(setDoc(doc(r2, "writeups/w3"), { residentId: "r2", attested: true, title: "Hip" }));
  await assertFails(setDoc(doc(r2, "writeups/w4"), { residentId: "r1", attested: true }));
  await assertFails(setDoc(doc(r2, "writeups/w5"), { residentId: "r2", attested: false }));
  await assertFails(setDoc(doc(r1, "feedback/w1"), { residentId: "r1", scores: { hx: 5 } }));
  await assertFails(updateDoc(doc(r1, "writeups/w1"), { title: "Edited after feedback" }));
  await assertSucceeds(setDoc(doc(f, "feedback/w2"), { residentId: "r2", scores: { hx: 4 } }));
});

test("people: faculty manage logins; nobody changes their own role", async () => {
  const r1 = as("r1"), f = as("f1");
  const p = (role, active = true) => ({ name: "New Person", email: "new@test.dev", role, active });
  await assertSucceeds(getDoc(doc(as("r2"), "users/r1")));
  await assertSucceeds(getDoc(doc(as("stranger"), "users/stranger")));
  await assertFails(updateDoc(doc(r1, "users/r1"), { role: "faculty" }));
  await assertFails(setDoc(doc(r1, "users/r9"), p("resident")));
  await assertSucceeds(setDoc(doc(f, "users/r9"), p("resident")));
  await assertSucceeds(updateDoc(doc(f, "users/r1"), { active: false }));
  await assertFails(updateDoc(doc(f, "users/f1"), { active: false }));
  await assertFails(updateDoc(doc(f, "users/f1"), { role: "resident" }));
  await assertFails(setDoc(doc(f, "users/bad"), { name: "x", email: "x", role: "admin", active: true }));
  const ask = (uid) => env.authenticatedContext(uid, { email: uid + "@test.dev" }).firestore();
  const req = (uid, o = {}) => ({ name: uid, email: uid + "@test.dev", role: "resident", active: false, requested: true, ...o });
  await assertSucceeds(setDoc(doc(ask("asker"), "users/asker"), req("asker")));
  await assertFails(getDoc(doc(ask("asker"), "events/pub")));
  await assertFails(setDoc(doc(ask("sneaky"), "users/sneaky"), req("sneaky", { active: true })));
  await assertFails(setDoc(doc(ask("sneaky"), "users/sneaky"), req("sneaky", { role: "faculty" })));
  await assertFails(setDoc(doc(ask("sneaky"), "users/sneaky"), req("sneaky", { email: "someone@else.dev" })));
  await assertFails(updateDoc(doc(ask("asker"), "users/asker"), { active: true }));
  await assertSucceeds(updateDoc(doc(f, "users/asker"), { active: true, requested: false }));
  await assertFails(setDoc(doc(r1, "settings/rubric"), { criteria: [] }));
  await assertSucceeds(setDoc(doc(f, "settings/rubric"), { criteria: [] }));
  await assertFails(setDoc(doc(f, "settings/setup"), { owner: "someone" }));
});

test("first-time setup: the first person can become faculty once", async () => {
  await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), "settings/setup")));
  const claim = (who) => { const db = as(who); const b = writeBatch(db);
    b.set(doc(db, "users/" + who), { name: who, email: who + "@test.dev", role: "faculty", active: true });
    b.set(doc(db, "settings/setup"), { owner: who }); return b.commit(); };
  await assertFails(setDoc(doc(as("first"), "users/first"), { name: "x", email: "x", role: "faculty", active: true }));
  await assertSucceeds(claim("first"));
  await assertFails(claim("second"));
  await assertSucceeds(getDoc(doc(as("first"), "events/fac")));
});
