import { rename, writeFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";

type ReplaceFile = (source: string, destination: string) => Promise<void>;

async function replaceWithRetry(
  source: string,
  destination: string,
  replace: ReplaceFile,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      await replace(source, destination);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt >= 7 || !["EPERM", "EACCES", "EBUSY"].includes(code || "")) {
        throw error;
      }
      // Windows readers and antivirus can briefly lock an otherwise valid file.
      await setTimeout(25 * (attempt + 1));
    }
  }
}

export function createJsonCheckpoint(
  filename: string,
  replace: ReplaceFile = rename,
) {
  let queue: Promise<void> = Promise.resolve();
  return (value: unknown): Promise<void> => {
    const snapshot = JSON.stringify(value, null, 2);
    const task = queue.then(async () => {
      await writeFile(filename + ".tmp", snapshot);
      await replaceWithRetry(filename + ".tmp", filename, replace);
    });
    // One failed checkpoint must not prevent later independent saves.
    queue = task.catch(() => {});
    return task;
  };
}
