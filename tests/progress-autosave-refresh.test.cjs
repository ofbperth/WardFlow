/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const read = file => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
const loaded = { exports: {} };
const compiled = ts.transpileModule(read("src/lib/progress-autosave.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
new Function("module", "exports", compiled)(loaded, loaded.exports);
const { isNewerProgressSnapshot } = loaded.exports;

const at = (fraction, zone = "Z") => `2026-12-16T10:00:00.${fraction}${zone}`;
const snap = (note, updatedAt, id = "request") => ({ id, updatedAt, note });
const absent = { id: null, updatedAt: null, note: "" };

test("first version accepted; absence, invalid version and equal instant ignored after acknowledgement", () => {
  const saved = snap("ab", at("000002"));
  assert.equal(isNewerProgressSnapshot(saved, absent), true);
  for (const incoming of [absent, snap("abc", "invalid"), snap("abc", null), snap("abc", at("000002"), "other")]) {
    assert.equal(isNewerProgressSnapshot(incoming, saved), false);
  }
  assert.equal(isNewerProgressSnapshot(snap("new", "2026-12-16T17:00:00.000003+07:00"), saved), true);
  assert.equal(isNewerProgressSnapshot(snap("same", at("000002", "+00")), saved), false);
});

test("24 delayed-refresh cases preserve Backspace, even within the same millisecond", () => {
  // Exercise the actual acceptRemote body so changes to the wiring are covered.
  const body = read("src/components/progress-note-autosave.tsx")
    .match(/const acceptRemote = useEffectEvent\(\(\) => \{([\s\S]*?)\n  \}\);/)[1];
  const accept = new Function("restored", "sending", "request", "current", "saved", "initial", "setValue", "isNewerProgressSnapshot", body);
  for (const [before, after] of [["abc", "ab"], ["• abc", "• ab"], ["ทดส", "ทด"], ["• ทดส", "• ทด"]]) {
    for (let i = 1; i <= 6; i++) {
      const ts = n => at(String(n).padStart(6, "0"));
      const prior = snap(before, ts(i), "old");
      const confirmed = snap(after, ts(i + 1), "delete");
      const later = snap("", ts(i + 2), "different-author-clear");
      const saved = { current: confirmed };
      const current = { current: after };
      let visible = after;
      const deliver = (remote, inFlight = false) => accept(true, { current: inFlight },
        { current: inFlight ? {} : null }, current, saved, remote,
        next => { visible = next; }, isNewerProgressSnapshot);
      deliver(prior, true);
      deliver(prior);
      assert.equal(visible, after);
      assert.equal(saved.current, confirmed);
      deliver(later);
      assert.equal(visible, "");
      deliver(confirmed);
      assert.equal(visible, "");
    }
  }
});
