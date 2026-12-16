// npm run dev: Django on 127.0.0.1:8000 and the React app (Vite) on
// 127.0.0.1:3000, which forwards /api and the file addresses to Django.
// Open http://127.0.0.1:3000/ar. Ctrl+C stops both.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const python = path.join(
  root,
  "backend",
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const vite = path.join(root, "node_modules", "vite", "bin", "vite.js");

const children = [
  spawn(python, ["manage.py", "runserver", "127.0.0.1:8000"], {
    cwd: path.join(root, "backend"),
    stdio: "inherit",
  }),
  spawn(process.execPath, [vite, "--host", "127.0.0.1"], {
    cwd: path.join(root, "frontend"),
    stdio: "inherit",
  }),
];

let stopping = false;
const stop = (code = 0) => {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
};
for (const child of children) child.on("exit", (code) => stop(code ?? 0));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
