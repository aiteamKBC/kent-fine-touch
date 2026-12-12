import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rmdir,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { createJsonCheckpoint } from "../migration/shopify/checkpoint";
import { protectedDirs, runtimeDir, runtimeEntries } from "./support/isolated";
import { prepareRuntime } from "./support/safe-fs";

async function fixture(t: { after: (cleanup: () => Promise<void>) => void }) {
  // Temporary files live only inside the dedicated, marked test runtime.
  await prepareRuntime(runtimeDir, protectedDirs, runtimeEntries);
  const parent = path.join(runtimeDir, "unit");
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(path.join(parent, "checkpoint-"));
  const filename = path.join(directory, "media.json");
  t.after(async () => {
    for (const file of [filename, filename + ".tmp"]) {
      await unlink(file).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
    await rmdir(directory);
  });
  return filename;
}

test("media checkpoint retries a temporary Windows lock and preserves valid JSON", async (t) => {
  const filename = await fixture(t);
  await writeFile(filename, JSON.stringify({ existing: true }));
  let calls = 0;
  const checkpoint = createJsonCheckpoint(
    filename,
    async (source, destination) => {
      if (++calls < 3) {
        assert.deepEqual(JSON.parse(await readFile(filename, "utf8")), {
          existing: true,
        });
        throw Object.assign(new Error("Temporary Windows lock"), {
          code: "EPERM",
        });
      }
      await rename(source, destination);
    },
  );
  await checkpoint({ existing: true, downloaded: "/media/photo.webp" });
  assert.equal(calls, 3);
  assert.deepEqual(JSON.parse(await readFile(filename, "utf8")), {
    existing: true,
    downloaded: "/media/photo.webp",
  });
});

test("a failed media checkpoint preserves the previous manifest and allows a later save", async (t) => {
  const filename = await fixture(t);
  await writeFile(filename, JSON.stringify({ count: 1 }));
  let locked = true;
  const checkpoint = createJsonCheckpoint(
    filename,
    async (source, destination) => {
      if (locked) throw Object.assign(new Error("Locked"), { code: "EPERM" });
      await rename(source, destination);
    },
  );
  await assert.rejects(checkpoint({ count: 2 }), { code: "EPERM" });
  assert.deepEqual(JSON.parse(await readFile(filename, "utf8")), { count: 1 });
  locked = false;
  await checkpoint({ count: 3 });
  assert.deepEqual(JSON.parse(await readFile(filename, "utf8")), { count: 3 });
});

test("concurrent media checkpoints serialize their snapshots without dropping newer entries", async (t) => {
  const filename = await fixture(t);
  const checkpoint = createJsonCheckpoint(filename);
  const manifest: Record<string, string> = { one: "/media/one.webp" };
  const first = checkpoint(manifest);
  manifest.two = "/media/two.webp";
  const second = checkpoint(manifest);
  await Promise.all([first, second]);
  assert.deepEqual(JSON.parse(await readFile(filename, "utf8")), manifest);
});
