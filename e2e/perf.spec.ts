import { expect, test } from "@playwright/test";

/**
 * Runs a real microphone pass with the renderer throttled to a sixth of its
 * speed and measures how much of the main thread the live engine and UI
 * actually occupy. This is device-like evidence that does not depend on a
 * flaky long-task observer: it reads cumulative CDP counters around the pass.
 */
test("the live engine stays light on the main thread under 6x CPU throttling", async ({ page }) => {
  const client = await page.context().newCDPSession(page);
  await client.send("Performance.enable");
  await page.goto("./");
  await page.getByRole("button", { name: "Level", exact: true }).click();
  await client.send("Emulation.setCPUThrottlingRate", { rate: 6 });

  const read = async () => {
    const { metrics } = await client.send("Performance.getMetrics");
    const get = (name: string) => metrics.find((metric) => metric.name === name)?.value ?? 0;
    return { task: get("TaskDuration"), ts: get("Timestamp") };
  };

  const before = await read();
  await page.getByRole("button", { name: "Start microphone" }).click();
  await expect(page.getByRole("button", { name: "Stop and review" })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Stop and review" }).click();
  await expect(page.getByText("Measurements and transcript")).toBeVisible({ timeout: 15_000 });
  const after = await read();

  const wall = after.ts - before.ts;
  const busy = after.task - before.task;
  const duty = wall > 0 ? busy / wall : 0;
  console.log(`PERF duty cycle under 6x throttle: ${(duty * 100).toFixed(1)}% (${busy.toFixed(2)}s busy / ${wall.toFixed(2)}s wall)`);

  // Even on a simulated 6x-slower device the pass leaves the main thread mostly
  // idle. A catastrophic regression (an O(n^2) pass, a lost downsample) would
  // push this well past the budget; the margin is deliberate so it never flakes
  // on slower CI.
  expect(duty, `main-thread duty cycle ${(duty * 100).toFixed(0)}% under 6x throttle`).toBeLessThan(0.5);
});
