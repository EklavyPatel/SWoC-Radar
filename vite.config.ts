import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  publicDir: mode === "demo" ? false : "public",
  test: {
    environment: "jsdom",
    include: ["tests/frontend/**/*.test.ts*"],
    pool: "threads",
    maxWorkers: 1,
  },
}));
