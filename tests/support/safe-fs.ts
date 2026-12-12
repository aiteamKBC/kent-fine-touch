// Guarded deletion for automated tests. Cleanup may only remove paths strictly
// inside a dedicated test runtime directory that carries a marker file. Paths
// are compared after resolving junctions/symlinks, so a link can never redirect
// a delete into real project data; links themselves are unlinked, not followed.
import { existsSync, realpathSync } from "node:fs";
import {
  lstat,
  mkdir,
  realpath,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

export const markerName = ".kent-test-runtime";

const inside = (child: string, parent: string) => {
  const relative = path.relative(parent, child);
  return (
    relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)
  );
};
const same = (a: string, b: string) =>
  path.relative(a, b) === "" ||
  path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

// Creates the runtime directory and its marker. Refuses an existing directory
// that is a link or that contains files but no marker (it may not be ours).
// `knownEntries` lists the only names an unmarked runtime from an earlier
// harness version may contain before it is adopted.
export async function prepareRuntime(
  runtime: string,
  protectedDirs: string[],
  knownEntries: string[] = [],
) {
  const resolved = path.resolve(runtime);
  for (const dir of protectedDirs)
    if (
      same(resolved, dir) ||
      inside(path.resolve(dir), resolved) ||
      inside(resolved, path.resolve(dir))
    )
      throw new Error(`Test runtime overlaps protected directory: ${dir}`);
  const info = await lstat(resolved).catch(() => null);
  if (info?.isSymbolicLink())
    throw new Error(`Test runtime must not be a link: ${resolved}`);
  if (info && !existsSync(path.join(resolved, markerName))) {
    const { readdir } = await import("node:fs/promises");
    const unknown = (await readdir(resolved)).filter(
      (entry) => !knownEntries.includes(entry),
    );
    if (unknown.length)
      throw new Error(
        `Refusing to use non-empty ${resolved} without ${markerName}.`,
      );
  }
  await mkdir(resolved, { recursive: true });
  await writeFile(
    path.join(resolved, markerName),
    "Disposable Kent Fine Touch test runtime. Safe to delete.\n",
  );
}

export function assertRemovable(target: string, runtime: string) {
  const root = path.resolve(runtime);
  const resolved = path.resolve(target);
  if (!existsSync(path.join(root, markerName)))
    throw new Error(`Missing ${markerName} in ${root}; refusing to delete.`);
  if (!inside(resolved, root))
    throw new Error(`Refusing to delete outside the test runtime: ${resolved}`);
  // Resolve links in every existing ancestor: the real parent must still be
  // inside the real runtime root.
  const realRoot = realpathSync.native(root);
  let ancestor = path.dirname(resolved);
  while (!existsSync(ancestor) && inside(ancestor, root))
    ancestor = path.dirname(ancestor);
  const realParent = realpathSync.native(ancestor);
  if (!(same(realParent, realRoot) || inside(realParent, realRoot)))
    throw new Error(`Refusing to delete through a link: ${resolved}`);
}

export async function safeRemove(target: string, runtime: string) {
  assertRemovable(target, runtime);
  const info = await lstat(target).catch(() => null);
  if (!info) return;
  if (info.isSymbolicLink()) {
    await unlink(target); // remove the link only, never its target
    return;
  }
  // A real directory may still contain links; they are removed as links.
  const real = await realpath(target);
  if (!inside(real, realpathSync.native(path.resolve(runtime))))
    throw new Error(`Refusing to delete resolved path ${real}`);
  await rm(target, { recursive: true, force: true });
}
