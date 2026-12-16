import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// The React interface. Every API, file and page address is Django's: in
// development (npm run dev) Vite on port 3000 forwards them to Django on
// port 8000; on the live server OpenLiteSpeed serves the build's files and
// hands everything else to Django (documentation/DEPLOY_OPENLITESPEED.md).
const django = process.env.KENT_BACKEND_URL || "http://127.0.0.1:8000";
const forwarded = [
  "/api",
  "/uploads",
  "/order-files",
  "/review-images",
  "/home-videos",
  "/media",
  "/robots.txt",
  "/sitemap.xml",
];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 3000,
    strictPort: true,
    proxy: Object.fromEntries(
      forwarded.map((path) => [path, { target: django, changeOrigin: false }]),
    ),
  },
  build: { outDir: "dist", assetsDir: "assets", sourcemap: false },
});
