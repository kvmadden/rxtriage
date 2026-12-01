import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { execFileSync } from "node:child_process";
import { accents } from "./vendor/madden-tokens/src/accents.js";
import { TRIAGE_ACCENT_ON_LIGHT } from "./src/engine/accent.js";

const accent = accents.triage.accent;
const buildSha = [process.env.VERCEL_GIT_COMMIT_SHA, process.env.GITHUB_SHA, process.env.BUILD_SHA]
  .map((value) => value?.trim())
  .find((value) => value && /^[a-f0-9]{40}$/.test(value))
  ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!/^[a-f0-9]{40}$/.test(buildSha)) throw new Error("Could not resolve a full build commit SHA");

export default defineConfig({
  plugins: [
    react(),
    {
      name: "stamp-build-sha",
      transformIndexHtml(html) {
        return html.replace('data-build-sha="local"', `data-build-sha="${buildSha}"`);
      },
    },
  ],
  base: "/",
  server: {
    port: 5171,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        demo: "demo/index.html",
      },
    },
  },
  define: {
    __TRIAGE_ACCENT__: JSON.stringify(accent),
    __TRIAGE_ACCENT_ON_LIGHT__: JSON.stringify(TRIAGE_ACCENT_ON_LIGHT),
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.test.{js,jsx,ts,tsx}"],
  },
});
