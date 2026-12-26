import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

/** A published copy to check instead of a local build, such as https://gargeya-grey.github.io/cadence/ */
const published = process.env.CADENCE_URL?.replace(/\/*$/, "/");
/** Set when the exported files are tested, as they are published. */
const folder = process.env.PUBLISH_UNDER;
const local = `http://localhost:3847${folder ?? ""}/`;
const reader = `--use-file-for-fake-audio-capture=${join(__dirname, "e2e/voice-5694.wav")}%noloop`;

const microphone = (...args: string[]) => ({
  ...devices["Desktop Chrome"],
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
      ...args,
    ],
  },
});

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
    baseURL: published ?? local,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // A fake audio device lets the real microphone path run in headless CI
    // without hardware. Other tests are unaffected by it.
    { name: "chromium", testIgnore: /voice\.spec/, use: microphone() },
    // The same path with a recorded reader as the microphone.
    {
      name: "voice",
      testMatch: /voice\.spec/,
      use: microphone(reader),
    },
    // The main path at the size of a phone, with touch.
    {
      name: "phone",
      testMatch: /own-words\.voice\.spec/,
      grep: /hears both takes/,
      use: { ...microphone(reader), ...devices["Pixel 7"] },
    },
  ],
  webServer: published ? undefined : {
    command: folder ? "node scripts/serve-export.mjs" : "npm run serve:e2e",
    url: local,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
