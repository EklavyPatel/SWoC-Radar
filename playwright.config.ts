import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: {
    browserName: "chromium",
    baseURL: "https://radar.test",
    trace: "retain-on-failure",
  },
});
