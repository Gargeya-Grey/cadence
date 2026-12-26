import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  { path: "./", name: "Practice" },
  { path: "./progress", name: "Progress" },
  { path: "./method", name: "Method" },
];

for (const { path, name } of PAGES) {
  test(`the ${name} page has no moderate, serious, or critical accessibility violations`, async ({ page }) => {
    await page.goto(path);
    // Let client components settle before auditing.
    await expect(page.locator("main")).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const blocking = results.violations.filter(
      (violation) =>
        violation.impact === "critical" ||
        violation.impact === "serious" ||
        violation.impact === "moderate",
    );
    expect(
      blocking.map((v) => `${v.id} (${v.impact}): ${v.help} [${v.nodes.length} node(s)]`),
      `Accessibility violations on ${name}`,
    ).toEqual([]);
  });
}
