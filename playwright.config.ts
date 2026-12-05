import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end checks run against the production build in a real browser. The
 * Level example plays back synthetic audio in the page, so a full
 * ready -> live -> review pass is exercised without a microphone.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : [["list"]],
  timeout: 40_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://localhost:3847",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // A fake audio device lets the real microphone path run in headless CI
        // without hardware. Other tests are unaffected by it.
        permissions: ["microphone"],
        launchOptions: {
          args: [
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream",
            "--autoplay-policy=no-user-gesture-required",
          ],
        },
      },
    },
  ],
  webServer: {
    command: "npm run serve:e2e",
    url: "http://localhost:3847",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
