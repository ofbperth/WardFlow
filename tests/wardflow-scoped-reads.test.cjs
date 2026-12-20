/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const src = readFileSync(path.join(__dirname, "../src/lib/wardflow.ts"), "utf8");
const block = src.slice(src.indexOf("type LiveReadScope"), src.indexOf("const getStoreForSessionCached"));
const compiled = ts.transpileModule(block, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

function fakeReader(rows = {}, liveClient) {
  const calls = [];
  const connection = liveClient ?? {
    from(table) {
      const spec = { table, columns: null, filters: [], order: [] };
      return {
        select(columns) { spec.columns = columns; return this; },
        eq(column, value) { spec.filters.push([column, value]); return this; },
        in(column, values) { spec.filters.push([column, values]); return this; },
        order(column) { spec.order.push(column); return this; },
        then(resolve) {
          calls.push(spec);
          return resolve({ data: rows[table] ?? [], error: null });
        },
      };
    },
  };
  const passthrough = row => row;
  const overrides = {
    measureServerTiming: (_, run) => run(), getLiveClient: async () => connection,
    canViewAllWards: session => session.profile.role === "admin",
    assignedWardIds: profile => profile.role === "resident"
      ? profile.residentWardIds : profile.wardAssignment ? [profile.wardAssignment] : [],
    ensureNoError: (result, label) => { if (result.error) throw Error(label); },
    isRecoverableStudentAssignmentReadError: () => false,
    isRecoverableTaskUpdatesReadError: () => false,
    mapResidentWardAssignmentRow: row => ({ residentId: row.resident_id, wardId: row.ward_id }),
    mapProfileRow: passthrough, mapProblemRow: passthrough, mapProblemProgressEntryRow: passthrough,
    mapWardRow: passthrough, mapPatientRow: passthrough, mapTaskRow: passthrough,
    mapTaskUpdateRow: passthrough, mapHandoverRow: passthrough, mapActivityRow: passthrough,
    mapTemplateRow: passthrough, mapDischargeSummaryRow: passthrough, mapStudentWardAssignmentRow: passthrough,
  };
  const load = new Function(...Object.keys(overrides), compiled + "\nreturn loadLiveStore")(...Object.values(overrides));
  return { load, calls };
}

const resident = { mode: "live", profile: { role: "resident", residentWardIds: ["w1", "w2"] } };
const student = { mode: "live", profile: { role: "student", wardAssignment: "w2" } };
const admin = { mode: "live", profile: { role: "admin" } };

test("ward census loads only five data sources, restricts active patients to both assigned wards", async () => {
  const { load, calls } = fakeReader({
    profiles: [{ id: "staff" }],
    resident_ward_assignments: [{ ward_id: "w1", resident_id: "staff" }, { ward_id: "w2", resident_id: "staff" }],
  });
  const store = await load(resident, { kind: "ward-overview" });
  assert.deepEqual(calls.map(x => x.table).sort(), ["patients", "profiles", "resident_ward_assignments", "ward_tasks", "wards"]);
  assert.deepEqual(calls.find(x => x.table === "wards").filters, [["id", ["w1", "w2"]]]);
  assert.deepEqual(calls.find(x => x.table === "patients").filters, [["ward_id", ["w1", "w2"]], ["lifecycle", "active"]]);
  assert.deepEqual(calls.find(x => x.table === "ward_tasks").filters, [["patients.ward_id", ["w1", "w2"]], ["patients.lifecycle", "active"]]);
  assert.deepEqual(store.profiles[0].residentWardIds, ["w1", "w2"]);
  assert(!calls.find(x => x.table === "patients").columns.includes("underlying_disease"));
  assert(!calls.find(x => x.table === "ward_tasks").columns.includes("note"));
});

test("unassigned roles do not query clinical tables or construct an empty IN filter", async () => {
  for (const profile of [{ ...student.profile, wardAssignment: null }, { ...resident.profile, residentWardIds: [] }]) {
    const { load, calls } = fakeReader();
    for (const scope of [{ kind: "ward-overview" }, { kind: "patient-page", patientId: "p" }]) {
      calls.length = 0;
      await load({ mode: "live", profile }, scope);
      assert.deepEqual(calls.map(x => x.table).sort(), ["profiles", "resident_ward_assignments"]);
    }
  }
});

test("patient page scopes each clinical read and excludes activity and discharge summaries", async () => {
  const { load, calls } = fakeReader();
  await load(student, { kind: "patient-page", patientId: "p" });
  const by = (name) => calls.find(x => x.table === name);
  assert.equal(calls.length, 10);
  assert.deepEqual(by("patients").filters, [["ward_id", ["w2"]], ["id", "p"]]);
  for (const table of ["problems", "ward_tasks", "handover_notes"]) {
    assert.deepEqual(by(table).filters, [["patient_id", "p"]]);
  }
  assert.deepEqual(by("task_updates").filters, [["ward_tasks.patient_id", "p"]]);
  assert.deepEqual(by("problem_progress_entries").filters, [["problems.patient_id", "p"]]);
  assert.equal(by("activity_logs"), undefined);
  assert.equal(by("discharge_summaries"), undefined);
});

test("admin census preserves all ward rows without a forced assignment or active-ward filter", async () => {
  const { load, calls } = fakeReader();
  await load(admin, { kind: "ward-overview" });
  assert.deepEqual(calls.find(x => x.table === "wards").filters, []);
  assert.deepEqual(calls.find(x => x.table === "patients").filters, [["lifecycle", "active"]]);
});

test("real PostgREST query builder emits embedded relationship filters", async () => {
  const { createClient } = require("@supabase/supabase-js");
  const requests = [];
  const client = createClient("https://wardflow.invalid", "synthetic-test-key", { auth: { persistSession: false }, global: {
    fetch: async input => {
      requests.push(new URL(typeof input === "string" ? input : input.url));
      return new Response("[]", { headers: { "Content-Type": "application/json" } });
    },
  }});
  const { load } = fakeReader({}, client);
  await load(resident, { kind: "patient-page", patientId: "demo-patient" });
  const requestFor = table => requests.find(url => url.pathname.endsWith("/" + table));
  assert.match(requestFor("problem_progress_entries").searchParams.get("select"), /problems!inner\(patient_id\)/);
  assert.equal(requestFor("problem_progress_entries").searchParams.get("problems.patient_id"), "eq.demo-patient");
  assert.equal(requestFor("task_updates").searchParams.get("ward_tasks.patient_id"), "eq.demo-patient");
  requests.length = 0;
  await load(resident, { kind: "ward-overview" });
  assert.equal(requestFor("ward_tasks").searchParams.get("patients.lifecycle"), "eq.active");
  assert.equal(requestFor("ward_tasks").searchParams.get("patients.ward_id"), "in.(w1,w2)");
});
