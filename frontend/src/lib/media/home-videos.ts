import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, unlink } from "node:fs/promises";
import { open } from "node:fs/promises";
import path from "node:path";
import {
  homeVideoArea,
  SupabaseMediaStorage,
  supabaseConfig,
} from "./storage";

// The home page video, uploaded by staff and served publicly at
// /home-videos/<name> (with range requests, so players can seek).
// Videos are stored as uploaded: they are checked by content, not re-encoded.
// On the live site (KENT_MEDIA_STORAGE=supabase) the file is kept in
// Supabase Storage and /home-videos/<name> redirects there; otherwise, and in
// tests, it stays on disk under home-videos.
export const maxVideoBytes = 100 * 1024 * 1024;
export const videoName = /^[a-f0-9]{64}\.(mp4|webm)$/;
export const videoTypes = { mp4: "video/mp4", webm: "video/webm" } as const;

let remoteStorage: SupabaseMediaStorage | null | undefined;
function remote() {
  if (remoteStorage !== undefined) return remoteStorage;
  const config = supabaseConfig();
  remoteStorage = config
    ? new SupabaseMediaStorage(
        config,
        homeVideoArea.bucket,
        homeVideoArea.prefix,
        true,
        videoName,
      )
    : null;
  return remoteStorage;
}
// Direct Supabase address on the live site, null when served from disk.
export function videoPublicUrl(name: string) {
  return remote()?.publicUrl(name) ?? null;
}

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

// H.265 (HEVC) MP4s do not play in many browsers. Looks for the HEVC sample
// entry ("hvc1"/"hev1") in the file's "moov" box, wherever it is placed.
async function isHevc(file: string) {
  const handle = await open(file, "r");
  try {
    const { size } = await handle.stat();
    const header = Buffer.alloc(16);
    for (let at = 0; at + 8 <= size; ) {
      await handle.read(header, 0, 16, at);
      let length = header.readUInt32BE(0);
      const type = header.subarray(4, 8).toString("latin1");
      let skip = 8;
      if (length === 1) {
        length = Number(header.readBigUInt64BE(8));
        skip = 16;
      } else if (length === 0) length = size - at;
      if (length < skip) return false;
      if (type === "moov") {
        const box = Buffer.alloc(Math.min(length - skip, 64 * 1024 * 1024));
        await handle.read(box, 0, box.length, at + skip);
        return box.includes("hvc1", 0, "latin1") || box.includes("hev1", 0, "latin1");
      }
      at += length;
    }
    return false;
  } finally {
    await handle.close();
  }
}

export async function removeVideo(name: string) {
  const storage = remote();
  if (storage) return storage.remove(name);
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
    if (format === "mp4" && (await isHevc(temp)))
      throw new VideoFileError("codec");
    const name = `${hash.digest("hex")}.${format}`;
    const storage = remote();
    if (storage) {
      // Live site: the checked file goes to Supabase; the temporary copy is
      // removed below.
      if (!(await storage.exists(name)))
        await storage.putFile(name, temp, videoTypes[format]);
      return name;
    }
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
