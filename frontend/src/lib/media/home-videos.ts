import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, unlink } from "node:fs/promises";
import { open } from "node:fs/promises";
import path from "node:path";

// The home page video, uploaded by staff and served publicly at
// /home-videos/<name> (with range requests, so players can seek).
// Videos are stored as uploaded: they are checked by content, not re-encoded.
export const maxVideoBytes = 200 * 1024 * 1024;
export const videoName = /^[a-f0-9]{64}\.(mp4|webm)$/;
export const videoTypes = { mp4: "video/mp4", webm: "video/webm" } as const;

function root() {
  const dataRoot = process.env.KENT_DATA_DIR
    ? path.resolve(process.env.KENT_DATA_DIR)
    : path.join(process.cwd(), "../database/local");
  return path.join(dataRoot, "home-videos");
}
function file(name: string) {
  if (!videoName.test(name)) throw new Error("Invalid video name");
  return path.join(root(), name);
}

export class VideoFileError extends Error {}

// MP4 (ISO base media: "ftyp" box at offset 4) or WebM (EBML header).
function sniffVideo(bytes: Buffer): "mp4" | "webm" | null {
  if (bytes.length >= 12 && bytes.subarray(4, 8).toString("latin1") === "ftyp")
    return "mp4";
  if (
    bytes.length >= 4 &&
    bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
  )
    return "webm";
  return null;
}

export async function removeVideo(name: string) {
  try {
    await unlink(file(name));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}

export async function videoSize(name: string) {
  try {
    return (await stat(file(name))).size;
  } catch {
    return null;
  }
}

export async function readVideo(name: string, start: number, end: number) {
  const handle = await open(file(name), "r");
  try {
    const length = end - start + 1;
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, start);
    return buffer;
  } finally {
    await handle.close();
  }
}

export async function wholeVideo(name: string) {
  return readFile(file(name));
}

// Streams an upload straight to disk while hashing it, so a large video is
// never held in memory. Checked by size and by its first bytes.
export async function storeVideoStream(body: ReadableStream<Uint8Array>) {
  await mkdir(root(), { recursive: true });
  const temp = path.join(root(), `upload-${process.pid}-${randomUUID()}.tmp`);
  const handle = await open(temp, "w");
  const hash = createHash("sha256");
  let size = 0;
  let head = Buffer.alloc(0);
  let kept = false;
  try {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxVideoBytes) {
        await reader.cancel();
        throw new VideoFileError("size");
      }
      if (head.length < 12)
        head = Buffer.concat([head, Buffer.from(value)]).subarray(0, 12);
      hash.update(value);
      await handle.write(value);
    }
    await handle.close();
    if (!size) throw new VideoFileError("size");
    const format = sniffVideo(head);
    if (!format) throw new VideoFileError("type");
    const name = `${hash.digest("hex")}.${format}`;
    try {
      await stat(file(name));
    } catch {
      await rename(temp, file(name));
      kept = true;
    }
    return name;
  } finally {
    await handle.close().catch(() => {});
    if (!kept) await unlink(temp).catch(() => {});
  }
}
