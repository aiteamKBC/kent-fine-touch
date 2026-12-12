import { execFileSync } from "node:child_process";
import { constants } from "node:fs";
import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCatalog } from "../parser";
import { FILES, digest, readSource, type SourceKind, type Plan } from "./core";
import { preparePlan } from "./audit";
import { arabicReport, type Integrity } from "./report";
import { decryptPlan, encryptPlan, MemoryStagingStore } from "./staging";

const phaseDir = fileURLToPath(new URL(".", import.meta.url));
const root = path.resolve(phaseDir, "../../..");
const git = (args: string[]) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

async function writeEncrypted(plan: Plan) {
  const raw = process.env.KENT_MIGRATION_KEY || "";
  if (!/^[A-Za-z0-9+/]{43}=$/.test(raw))
    throw new Error("MISSING_OR_INVALID_MIGRATION_KEY");
  const key = Buffer.from(raw, "base64");
  const dir = path.join(phaseDir, "private");
  const target = path.join(dir, `${plan.batchKey}.enc`);
  if (
    !git(["check-ignore", "--no-index", "--", target]) ||
    git(["ls-files", "--", dir])
  )
    throw new Error("PRIVATE_OUTPUT_NOT_EXCLUDED");
  await mkdir(dir, { mode: 0o700, recursive: true });
  if (
    (await lstat(dir)).isSymbolicLink() ||
    path.relative(await realpath(phaseDir), await realpath(dir)) !== "private"
  )
    throw new Error("UNSAFE_OUTPUT_PATH");
  let existing = false;
  try {
    const info = await lstat(target);
    if (!info.isFile() || info.isSymbolicLink())
      throw new Error("UNSAFE_OUTPUT_PATH");
    existing = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  try {
    if (existing) {
      if (
        JSON.stringify(decryptPlan(await readFile(target, "utf8"), key)) !==
        JSON.stringify(plan)
      )
        throw new Error("IMMUTABLE_STAGING_CONFLICT");
    } else
      await writeFile(target, encryptPlan(plan, key), {
        flag: constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY,
        mode: 0o600,
      });
  } finally {
    key.fill(0);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== "--encrypted-staging") || args.length > 1)
    throw new Error("INVALID_PHASE1_ARGUMENTS");
  const integrity: Integrity = {
    files: 4,
    ignored: 0,
    tracked: 0,
    history: 0,
    unchanged: 0,
    identityProductDifferences: 0,
    identityVariantDifferences: 0,
    identityBaselineAvailable: false,
  };
  const inputs = await Promise.all(
    (Object.keys(FILES) as SourceKind[]).map(async (kind) => {
      const relative = `migration/shopify/${FILES[kind]}`,
        filename = path.join(root, relative);
      const info = await lstat(filename);
      if (!info.isFile() || info.isSymbolicLink())
        throw new Error("UNSAFE_SOURCE_PATH");
      if (git(["check-ignore", "--no-index", "--", relative]))
        integrity.ignored++;
      if (git(["ls-files", "--", relative])) integrity.tracked++;
      if (git(["log", "--all", "--format=%H", "--", relative]))
        integrity.history++;
      const bytes = await readFile(filename);
      return { filename, bytes, file: readSource(kind, bytes) };
    }),
  );
  if (integrity.ignored !== 4 || integrity.tracked || integrity.history)
    throw new Error("PRIVATE_EXPORT_GIT_EXPOSURE");
  const productSource = inputs.find((i) => i.file.kind === "products")!;
  const catalog = parseCatalog(
    new TextDecoder("utf-8", { fatal: true }).decode(productSource.bytes),
  ).products;
  try {
    const baseline = JSON.parse(
      await readFile(path.join(root, "database/local/imported.json"), "utf8"),
    ) as { products: typeof catalog };
    const existing = new Map(baseline.products.map((p) => [p.id, p]));
    integrity.identityBaselineAvailable = true;
    for (const p of catalog) {
      const old = existing.get(p.id);
      if (!old || old.handle !== p.handle)
        integrity.identityProductDifferences++;
      const ids = new Set(old?.variants.map((v) => v.id));
      integrity.identityVariantDifferences += p.variants.filter(
        (v) => !ids.has(v.id),
      ).length;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      throw new Error("INVALID_READONLY_CATALOG_BASELINE");
  }
  const plan = preparePlan(
    inputs.map((i) => i.file),
    catalog,
  );
  const stage = new MemoryStagingStore(),
    first = stage.apply(plan),
    second = stage.apply(plan);
  if (second.inserted || first.inserted !== second.unchanged)
    throw new Error("STAGING_REPLAY_FAILED");
  for (const input of inputs) {
    if (digest(await readFile(input.filename)) !== input.file.hash)
      throw new Error("SOURCE_CHANGED_DURING_AUDIT");
    integrity.unchanged++;
  }
  const target = path.join(phaseDir, "AUDIT.ar.md");
  try {
    const info = await lstat(target);
    if (!info.isFile() || info.isSymbolicLink())
      throw new Error("UNSAFE_OUTPUT_PATH");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await writeFile(
    target,
    arabicReport(
      plan,
      inputs.map((i) => i.file),
      integrity,
    ),
    "utf8",
  );
  if (args.includes("--encrypted-staging")) await writeEncrypted(plan);
  // Only fixed metric names and counts. No payloads, source values or stack traces.
  console.log(
    JSON.stringify({
      mode: args.length ? "encrypted-staging-only" : "audit-memory-only",
      integrity,
      counts: plan.summary,
      staging: { rows: first.inserted, replayInserted: second.inserted },
    }),
  );
}
main().catch((error) => {
  const codes = new Set([
    "INVALID_UTF8",
    "INVALID_CSV_STRUCTURE",
    "INVALID_CSV_HEADERS",
    "MISSING_REQUIRED_HEADERS",
    "PRIVATE_EXPORT_GIT_EXPOSURE",
    "UNSAFE_SOURCE_PATH",
    "UNSAFE_OUTPUT_PATH",
    "SOURCE_CHANGED_DURING_AUDIT",
    "MISSING_OR_INVALID_MIGRATION_KEY",
    "PRIVATE_OUTPUT_NOT_EXCLUDED",
    "IMMUTABLE_STAGING_CONFLICT",
    "STAGING_DECRYPTION_FAILED",
    "INVALID_PHASE1_ARGUMENTS",
    "STAGING_REPLAY_FAILED",
    "INVALID_READONLY_CATALOG_BASELINE",
  ]);
  console.error(
    codes.has(error?.message)
      ? error.message
      : "PHASE1_FAILED_PRIVATE_DETAILS_REDACTED",
  );
  process.exitCode = 1;
});
