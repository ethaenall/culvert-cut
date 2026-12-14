import { test, expect, type Page } from "@playwright/test";

async function scrollTo(page: Page, id: string, at = 0) {
  await page.evaluate(
    ([id, at]) => {
      const s = document.getElementById(id as string)!;
      const top = s.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + (at as number) * Math.max(0, s.offsetHeight - innerHeight), behavior: "instant" });
    },
    [id, at],
  );
}

for (const width of [1440, 390]) {
  test("journey from the river to the end at " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Culvert Cut" })).toBeVisible();
    await page.locator(".river").getByRole("button", { name: "Pause motion" }).click();

    // The fix only appears once the salmon reaches the culvert.
    const fix = page.getByRole("button", { name: "Build a bridge", exact: true });
    await expect(page.locator(".fix")).not.toHaveClass(/show/);
    await scrollTo(page, "river", 0.45);
    await expect(page.locator(".fix")).toHaveClass(/show/);
    await fix.click();
    await expect(page.getByRole("img", { name: /replaced by a bridge/ })).toBeVisible();
    // The way back appears once the salmon reach the gravel upstream.
    // Kept in the tab order for keyboard users, but not shown to the pointer until upstream.
    await expect(page.locator(".fix")).not.toHaveClass(/\bshow\b/);
    await scrollTo(page, "river", 0.95);
    await page.getByRole("button", { name: "Put the culvert back" }).click();
    await expect(page.getByRole("img", { name: /leaps, falls back/ })).toBeVisible();

    // The count lands on the barriers, then on who owns them.
    await scrollTo(page, "count", 0.6);
    await expect(page.locator(".count-num")).toHaveText("825");
    await expect(page.locator("#count")).toHaveAttribute("data-step", "barriers");
    await expect(page.locator(".count-label")).toContainText("rated barriers to fish");
    await scrollTo(page, "count", 0.98);
    await expect(page.locator("#count")).toHaveAttribute("data-step", "owners");
    await expect(page.locator(".owners dd")).toHaveText(["630", "170"]);
    await expect(page.locator(".owners-why")).toContainText("like these 61");

    // Two bridges: order matters.
    await scrollTo(page, "choice");
    await expect(page.getByRole("heading", { name: "Replace two culverts." })).toBeVisible();
    // A first pick can be taken back.
    await page.getByRole("button", { name: /Replace the culvert at Fern Way/ }).click();
    await page.getByRole("button", { name: /Bridge at Fern Way/ }).click();
    await expect(page.getByRole("button", { name: /Replace the culvert at Fern Way/ })).toBeVisible();
    await page.getByRole("button", { name: /Replace the culvert at Ridge Ln/ }).click();
    await expect(page.locator(".creek .gauge")).toHaveText(/^0\s*mi$/);
    await expect(page.locator("#choice [aria-live]")).toContainText("nothing gets past Mill Rd");
    await page.getByRole("button", { name: /Replace the culvert at Mill Rd/ }).click();
    await expect(page.locator(".creek .gauge")).toHaveText(/^8\s*mi$/);
    await expect(page.locator("#choice [aria-live]")).toContainText("The best pair");
    await expect(page.getByRole("button", { name: /Fern Way/ })).toHaveAttribute("aria-disabled", "true");
    await page.getByRole("button", { name: "Again" }).click();
    await expect(page.locator(".creek .gauge")).toHaveText(/^0\s*mi$/);

    // One real record: the visitor answers, then both models' recorded outputs appear.
    await scrollTo(page, "check");
    await page.getByRole("button", { name: "Not established" }).click();
    await expect(page.locator(".answer.wrong .said")).toContainText("Contradicted");
    await expect(page.locator(".answer.right .said")).toContainText("Not established");
    await expect(page.getByRole("link", { name: /See all 120/ })).toHaveAttribute("href", /view=lab&case=audit-015/);

    // One real repair, then the explorer.
    await scrollTo(page, "end");
    await expect(page.locator("#end h2")).toHaveText("38 fixes on record since 1986.825 to go.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.getByRole("button", { name: "Sources" }).click();
    await expect(page.getByRole("dialog")).toContainText("recorded correction year");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("link", { name: /Find the ones near you/ })).toHaveAttribute("href", /culverts=1&barriers=1&near=1/);
    await page.getByRole("link", { name: /See all 825/ }).click();
    await expect(page).toHaveURL(/view=map&culverts=1&barriers=1/);
    expect(errors).toEqual([]);
  });
}

test("motion preference, anchored entry and navigation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#end");
  await expect(page.locator("#end h2")).toBeInViewport();
  await expect(page.getByRole("button", { name: "Play motion" })).toHaveCount(1);
  await page.getByText("Back to top").click();
  await expect(page.locator(".title-card h1")).toBeInViewport();
});
