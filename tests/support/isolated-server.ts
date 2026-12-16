// Started by Playwright's webServer. Builds an isolated fixture and serves it.
// 1. Regenerates a temporary data directory from the canonical CSV (read-only).
// 2. Builds the React app (frontend/) into .test-runtime/web, never into frontend/dist.
// 3. Runs Django on the test port with that build, a fresh SQLite database and
//    KENT_DATA_DIR pointing at the fixture: Django serves the pages, the API
//    and the files, as on the live server.
import { spawn, execFileSync } from "node:child_process";
import { copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  assertIsolated,
  dataDir,
  port,
  backendEnv,
  python,
  protectedDirs,
  realDataDir,
  root,
  runtimeDir,
  runtimeEntries,
  webDir,
} from "./isolated";
import { prepareRuntime, safeRemove } from "./safe-fs";

assertIsolated();
// Every delete below goes through safeRemove, which only accepts paths whose
// real location is inside the marked .test-runtime directory.
await prepareRuntime(runtimeDir, protectedDirs, runtimeEntries);
const remove = (target: string) => safeRemove(target, runtimeDir);

// Fresh fixture data: imported snapshot only, no editorial overrides or audit.
await remove(dataDir);
await mkdir(dataDir, { recursive: true });
execFileSync(
  process.execPath,
  [
    path.join(root, "node_modules/tsx/dist/cli.mjs"),
    "migration/shopify/import.ts",
  ],
  {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, KENT_DATA_DIR: dataDir },
  },
);
// The media mapping is copied (never linked) so the fixture can only read it.
if (existsSync(path.join(realDataDir, "media.json")))
  await copyFile(
    path.join(realDataDir, "media.json"),
    path.join(dataDir, "media.json"),
  );

// A fresh build of the interface, inside the runtime directory.
await remove(webDir);
execFileSync(
  process.execPath,
  [
    path.join(root, "node_modules/vite/bin/vite.js"),
    "build",
    "--outDir",
    webDir,
    "--emptyOutDir",
    "--logLevel",
    "warn",
  ],
  { cwd: path.join(root, "frontend"), stdio: "inherit" },
);

// Fresh test database, filled from the fixture files exactly as the
// developer database was. Django serves the build itself (no OpenLiteSpeed
// in tests).
const env = {
  ...backendEnv(),
  KENT_DATA_DIR: dataDir,
  KENT_WEB_DIST: webDir,
  KENT_SERVE_WEB_BUILD: "1",
};
const manage = (...args: string[]) =>
  execFileSync(python, [path.join(root, "backend/manage.py"), ...args], {
    cwd: path.join(root, "backend"),
    stdio: "inherit",
    env,
  });
manage("migrate", "--no-input", "-v", "0");
manage("import_local_data", "--data-dir", dataDir);
const django = spawn(
  python,
  [
    path.join(root, "backend/manage.py"),
    "runserver",
    `127.0.0.1:${port}`,
    "--noreload",
  ],
  { cwd: path.join(root, "backend"), stdio: "inherit", env },
);

const stop = () => django.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
django.on("exit", (code) => process.exit(code ?? 0));
