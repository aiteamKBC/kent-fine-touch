import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  assertIsolated,
  protectedDirs,
  realDataDir,
  runtimeDir,
  runtimeEntries,
} from "./support/isolated";
import {
  assertRemovable,
  markerName,
  prepareRuntime,
  safeRemove,
} from "./support/safe-fs";

// Each case gets its own marked runtime and a sibling "outside" directory that
// stands in for real project data. Both live under .test-runtime/unit.
async function sandbox(t: { after: (fn: () => Promise<void>) => void }) {
  await prepareRuntime(runtimeDir, protectedDirs, runtimeEntries);
  const unit = path.join(runtimeDir, "unit");
  await mkdir(unit, { recursive: true });
  const box = await mkdtemp(path.join(unit, "isolation-"));
  const runtime = path.join(box, "runtime");
  const outside = path.join(box, "outside");
  await prepareRuntime(runtime, []);
  await mkdir(outside);
  await writeFile(path.join(outside, "keep.txt"), "real data");
  t.after(() => safeRemove(box, runtimeDir));
  return { runtime, outside, keep: path.join(outside, "keep.txt") };
}

test("cleanup refuses paths outside the runtime, the runtime itself and traversal", async (t) => {
  const { runtime, outside, keep } = await sandbox(t);
  await assert.rejects(
    safeRemove(outside, runtime),
    /outside the test runtime/,
  );
  await assert.rejects(safeRemove(keep, runtime), /outside the test runtime/);
  await assert.rejects(
    safeRemove(runtime, runtime),
    /outside the test runtime/,
  );
  await assert.rejects(
    safeRemove(path.join(runtime, "..", "outside"), runtime),
    /outside the test runtime/,
  );
  assert.throws(() => assertRemovable(realDataDir, runtimeDir));
  assert.equal(await readFile(keep, "utf8"), "real data");
});

test("cleanup requires the runtime marker", async (t) => {
  const { runtime } = await sandbox(t);
  const unmarked = path.join(path.dirname(runtime), "unmarked");
  await mkdir(path.join(unmarked, "child"), { recursive: true });
  await assert.rejects(
    safeRemove(path.join(unmarked, "child"), unmarked),
    new RegExp(markerName),
  );
  assert.ok(existsSync(path.join(unmarked, "child")));
});

test("links are unlinked, never followed, and deletes cannot pass through them", async (t) => {
  const { runtime, outside, keep } = await sandbox(t);
  const link = path.join(runtime, "link");
  await symlink(outside, link, "junction");
  await assert.rejects(
    safeRemove(path.join(link, "keep.txt"), runtime),
    /through a link/,
  );
  await safeRemove(link, runtime);
  assert.equal(existsSync(link), false);
  assert.equal(await readFile(keep, "utf8"), "real data");
  // A real directory that contains a junction: only the link inside is removed.
  const folder = path.join(runtime, "folder");
  await mkdir(folder);
  await symlink(outside, path.join(folder, "nested-link"), "junction");
  await safeRemove(folder, runtime);
  assert.equal(existsSync(folder), false);
  assert.equal(await readFile(keep, "utf8"), "real data");
});

test("runtime preparation refuses protected overlaps, links and foreign folders", async (t) => {
  const { runtime, outside } = await sandbox(t);
  await assert.rejects(prepareRuntime(realDataDir, protectedDirs), /protected/);
  await assert.rejects(
    prepareRuntime(path.join(realDataDir, "x"), protectedDirs),
    /protected/,
  );
  await assert.rejects(
    prepareRuntime(path.dirname(realDataDir), protectedDirs),
    /protected/,
  );
  const linked = path.join(runtime, "linked-runtime");
  await symlink(outside, linked, "junction");
  await assert.rejects(prepareRuntime(linked, []), /must not be a link/);
  // `outside` has files but no marker: it is not adopted.
  await assert.rejects(prepareRuntime(outside, []), /without/);
  assert.equal(existsSync(path.join(outside, markerName)), false);
});

test("test data location cannot be redirected", () => {
  process.env.KENT_TEST_DATA_DIR = realDataDir;
  try {
    assert.throws(() => assertIsolated(), /no longer supported/);
  } finally {
    delete process.env.KENT_TEST_DATA_DIR;
  }
  assert.doesNotThrow(() => assertIsolated());
});
