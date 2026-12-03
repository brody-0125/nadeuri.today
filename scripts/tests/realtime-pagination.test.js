import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../", import.meta.url));
const fixture = fileURLToPath(new URL("./fixtures/realtime-fetch.js", import.meta.url));
const sharedTypes = ["elevator", "escalator", "wheelchair-lift"];
const oldTime = "2026-01-01T00:00:00.000Z";

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "nadeuri-realtime-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = join(root, "scripts");
  const realtime = join(root, "data", "realtime");
  mkdirSync(scripts);
  mkdirSync(realtime, { recursive: true });
  for (const name of ["collect.js", "package.json", "api", "config", "lib"]) {
    cpSync(join(source, name), join(scripts, name), { recursive: true });
  }
  symlinkSync(join(source, "node_modules"), join(scripts, "node_modules"), "junction");
  const paths = Object.fromEntries(sharedTypes.map(type => [type, join(realtime, `${type}.json`)]));
  const original = JSON.stringify({ collected_at: oldTime, facilities: [{ facility_id: "last-known" }] });
  for (const file of Object.values(paths)) writeFileSync(file, original);
  const hashes = join(root, "data", ".last-hashes.json");
  writeFileSync(hashes, JSON.stringify(Object.fromEntries(sharedTypes.map(type => [type, `old-${type}`]))));

  function run(mode, status = 0) {
    const result = spawnSync(process.execPath, ["--import", fixture, "collect.js", "--all-realtime"], {
      cwd: scripts,
      env: { ...process.env, GITHUB_ENV: "", SEOUL_API_KEY: "fixture", TEST_REALTIME_RESPONSE: mode },
      encoding: "utf8",
      timeout: 12000,
    });
    assert.ifError(result.error);
    const logs = result.stdout + result.stderr;
    assert.equal(result.status, status, logs);
    return logs;
  }

  function assertPreserved() {
    const saved = JSON.parse(readFileSync(hashes, "utf8"));
    for (const type of sharedTypes) {
      assert.equal(readFileSync(paths[type], "utf8"), original, `${type}: data and timestamp must not change`);
      assert.equal(saved[type], `old-${type}`);
    }
  }

  return { run, assertPreserved, read: type => JSON.parse(readFileSync(join(realtime, `${type}.json`), "utf8")) };
}

for (const [mode, pageTwoAttempts] of [
  ["timeout", 3], ["body-error", 1], ["nested-error", 1], ["changed-total", 1],
  ["invalid-rows", 1], ["short", 0], ["bad-total", 0], ["beyond-cap", 0],
]) {
  test(`${mode}: shared snapshots stay intact while an independent source refreshes`, t => {
    const lab = setup(t);
    const logs = lab.run(mode);
    lab.assertPreserved();
    assert.equal(lab.read("moving-walk").facilities[0].facility_id, "independent");
    assert.notEqual(lab.read("moving-walk").collected_at, oldTime);
    assert.equal((logs.match(/fixture page 1-1000/g) ?? []).length, 1);
    assert.equal((logs.match(/fixture page 1001-2000/g) ?? []).length, pageTwoAttempts);
  });
}

test("incomplete shared source with no independent refresh fails the CLI", t => {
  const lab = setup(t);
  assert.match(lab.run("no-success", 1), /No realtime facility source was successfully refreshed/);
  lab.assertPreserved();
});

test("valid zero rows cannot overwrite existing snapshots", t => {
  const lab = setup(t);
  lab.run("empty");
  lab.assertPreserved();
});

test("exact page boundary does not fetch an unnecessary second page", t => {
  const lab = setup(t);
  assert.doesNotMatch(lab.run("exact"), /fixture page 1001-2000/);
  assert.equal(lab.read("elevator").total_count, 998);
});

test("a full next run publishes the page-two fault and refreshes all shared sources", t => {
  const lab = setup(t);
  lab.run("body-error");
  lab.assertPreserved();
  assert.match(lab.run("complete"), /fixture page 1001-2000/);
  const elevators = lab.read("elevator");
  assert.equal(elevators.total_count, 999);
  assert.equal(elevators.fault_count, 1);
  assert.ok(elevators.facilities.some(item => item.facility_id === "page-two-fault" && item.status === "FAULT"));
  for (const type of sharedTypes) assert.notEqual(lab.read(type).collected_at, oldTime);
});
