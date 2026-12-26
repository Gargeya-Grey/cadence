import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Exercises the real microphone path with Chromium's fake audio device: the
 * VoiceEngine opens a live capture, the clock advances (samples are flowing),
 * the live meters are audited, and stopping reaches a review. This is the state
 * the page-level audits cannot reach without a microphone.
 */
test("a real microphone pass runs the engine, audits the live meters, and reaches a review", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Level", exact: true }).click();
  await page.getByRole("button", { name: "Start microphone" }).click();

  // The room opens with the real engine and no app-level error appears.
  await expect(page.getByRole("button", { name: "Stop and review" })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("main [role='alert']")).toHaveCount(0);

  // The clock leaves 0:00, proving samples flow through VoiceEngine.
  const clock = page.locator("aside").getByText(/^\d+:\d{2}$/);
  await expect
    .poll(async () => (await clock.textContent())?.trim() ?? "", { timeout: 8_000 })
    .not.toMatch(/^0:00$/);

  // Audit the live meters — the only state the page audits cannot reach.
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious" || v.impact === "moderate",
  );
  expect(blocking.map((v) => `${v.id} (${v.impact}): ${v.help}`)).toEqual([]);

  // Stopping produces a review for the captured pass.
  await page.getByRole("button", { name: "Stop and review" }).click();
  await expect(page.getByText("Measurements and transcript")).toBeVisible({ timeout: 10_000 });
});
