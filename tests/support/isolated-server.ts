// Started by Playwright's webServer. Builds an isolated fixture and serves it.
// 1. Regenerates a temporary data directory from the canonical CSV (read-only).
// 2. Mirrors frontend/ into .test-runtime/ so Next.js writes its lockfile,
//    build cache, tsconfig and next-env.d.ts there, never into tracked files.
// 3. Runs `next dev` (or, with --production, `next build` + `next start`) on the
//    test port with KENT_DATA_DIR pointing at the fixture.
import { spawn, execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, readdir, stat, symlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  assertIsolated,
  dataDir,
  mirrorDir,
  port,
  backendEnv,
  backendPort,
  backendUrl,
  python,
  serviceToken,
  protectedDirs,
  realDataDir,
  root,
  runtimeDir,
  runtimeEntries,
} from "./isolated";
import { prepareRuntime, safeRemove } from "./safe-fs";

assertIsolated();
const frontend = path.join(root, "frontend");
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

// Fresh test database for the Django backend, inside the fixture directory,
// filled from the fixture files exactly as the developer database was.
const manage = (...args: string[]) =>
  execFileSync(python, [path.join(root, "backend/manage.py"), ...args], {
    cwd: path.join(root, "backend"),
    stdio: "inherit",
    env: backendEnv(),
  });
manage("migrate", "--no-input", "-v", "0");
manage("import_local_data", "--data-dir", dataDir);
const django = spawn(
  python,
  [
    path.join(root, "backend/manage.py"),
    "runserver",
    `127.0.0.1:${backendPort}`,
    "--noreload",
  ],
  { cwd: path.join(root, "backend"), stdio: "inherit", env: backendEnv() },
);

// Mirror the application source. The mirror keeps its own .next cache.
await mkdir(mirrorDir, { recursive: true });
// The media junction is unlinked as a link; the real photos are never entered.
await remove(path.join(mirrorDir, "public", "media"));
for (const entry of await readdir(mirrorDir))
  if (entry !== ".next") await remove(path.join(mirrorDir, entry));
for (const entry of await readdir(frontend)) {
  if (
    [".next", "node_modules", "public", "tsconfig.tsbuildinfo"].includes(entry)
  )
    continue;
  await cp(path.join(frontend, entry), path.join(mirrorDir, entry), {
    recursive: true,
  });
}
await mkdir(path.join(mirrorDir, "public"), { recursive: true });
for (const entry of await readdir(path.join(frontend, "public"))) {
  const source = path.join(frontend, "public", entry);
  const target = path.join(mirrorDir, "public", entry);
  if (entry === "media" && (await stat(source)).isDirectory()) {
    // Downloaded photos are served read-only through a directory junction.
    await symlink(source, target, "junction");
  } else {
    await cp(source, target, { recursive: true });
  }
}

// `--production` builds the mirror and serves it with `next start` (used for
// production-build verification and performance measurement). The default is
// `next dev`, which the browser tests need for the development role preview.
const production = process.argv.includes("--production");
const next = path.join(root, "node_modules/next/dist/bin/next");
// Next.js types require NODE_ENV on process environments; `next build` and
// `next start` set it themselves, so production mode removes the inherited one.
const env: NodeJS.ProcessEnv = {
  ...process.env,
  KENT_DATA_DIR: dataDir,
  KENT_BACKEND_URL: backendUrl,
  KENT_SERVICE_TOKEN: serviceToken,
};
delete (env as Record<string, string | undefined>).NODE_ENV;
if (production)
  execFileSync(process.execPath, [next, "build"], {
    cwd: mirrorDir,
    stdio: "inherit",
    env,
  });
const child = spawn(
  process.execPath,
  [
    next,
    production ? "start" : "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    cwd: mirrorDir,
    stdio: "inherit",
    env: production
      ? env
      : ({ ...env, NODE_ENV: "development" } as NodeJS.ProcessEnv),
  },
);
const stop = () => {
  child.kill();
  django.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
child.on("exit", (code) => {
  django.kill();
  process.exit(code ?? 0);
});
django.on("exit", (code) => {
  if (code) {
    child.kill();
    process.exit(code);
  }
});
