import { test, expect } from "@playwright/test";
test("desktop map, filters, drawer, local photo, rain, answers, and refusal", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?view=map");
  await page.getByRole("button", { name: "Explore the basin", exact: true }).click();
  await expect(page.getByRole("heading", { name: /crossings on record/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to story" })).toBeVisible();
  await expect(page.locator(".map")).toHaveAttribute("data-ready", "true");
  await page.waitForFunction(
    () =>
      Number(document.querySelector(".map")?.getAttribute("data-rendered")) > 0,
  );
  await expect(page.locator(".tally-num")).toHaveText("1,931");
  await page.getByLabel("Barriers only", { exact: true }).check();
  await page.getByLabel("Fish use recorded").check();
  await page.getByLabel("Culverts only", { exact: true }).check();
  await expect(page.locator(".tally-num")).not.toHaveText("1,931");
  await page.getByLabel("Search stream or Site ID").fill("920121");
  await expect(page.locator(".tally-num")).toHaveText("1");
  await page.getByRole("button", { name: "Browse records" }).click();
  await page.locator(".record-row").click();
  await expect(page.locator(".drawer h2")).toHaveText("Zackuse Cr");
  await expect(
    page.getByRole("link", { name: "Open official record" }),
  ).toHaveAttribute("href", /920121/);
  await page.getByText("Preview the note").click();
  await expect(page.locator(".briefing")).toContainText("920121");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
        "base64",
      ),
    });
  await expect(page.locator(".mock-note")).toContainText("1 queued locally");
  await page.getByRole("button", { name: "Close details" }).click();
  await page.getByLabel("Rain runoff reminder (demo)").check();
  await page.getByRole("button", { name: "Simulate rain (demo)" }).click();
  await expect(page.locator(".flush-banner")).toContainText(
    "Rain runoff reminder",
  );
  await expect(page.locator(".flush-banner")).toContainText("Demo");
  await page.getByRole("button", { name: "Ask this basin" }).first().click();
  await page.getByRole("button", { name: "Explain Zackuse Creek" }).click();
  await expect(page.locator(".ask-answer .citation").first()).toBeVisible();
  await page
    .getByLabel("Ask this basin", { exact: true })
    .fill("Martian weather");
  await page
    .getByRole("button", { name: "Ask the basin", exact: true })
    .click();
  await expect(page.locator(".ask-answer")).toContainText("don't know");
  await page.getByRole("button", { name: "Explore the basin" }).click();
  await page.getByRole("button", { name: "Clear search" }).click();
  await page.getByLabel("Coho potential / access").check();
  await page.getByLabel("Polluted waters").check();
  await expect(page.getByText("Thicker lines mean")).toBeVisible({
    timeout: 20000,
  });
  await page.screenshot({ path: "test-results/desktop.png", fullPage: true });
  expect(errors).toEqual([]);
});
test("story links open culvert barriers, lazily, with the story's counts", async ({
  page,
}) => {
  const requested: string[] = [];
  page.on("request", (r) => requested.push(r.url()));
  await page.goto("/?view=map&culverts=1&barriers=1");
  await expect(page.getByLabel("Culverts only", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Barriers only", { exact: true })).toBeChecked();
  await expect(page.locator("#count-heading")).toContainText(
    "825 culverts rated barriers",
  );
  await expect(page.locator(".tally-sub")).toHaveText(
    "497 blocked and 328 partly blocked, out of 1,366 culverts.",
  );
  await expect(page.locator(".map")).toHaveAttribute("data-ready", "true");
  expect(requested.some((u) => /coho|impaired|county-sites/.test(u))).toBe(
    false,
  );
});
test("near=1 falls back to Sammamish City Hall when location is refused", async ({
  page,
}) => {
  await page.goto("/?view=map&culverts=1&barriers=1&near=1");
  await expect(page.locator(".toast")).toContainText("Sammamish City Hall");
  await expect(
    page.getByRole("button", { name: "Within 5 km of Sammamish City Hall · clear" }),
  ).toBeVisible();
  await expect(page.locator(".tally-sub")).toContainText("within 5 km");
});
test("mobile drawer, no horizontal overflow, sources", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?view=map");
  await page.getByRole("button", { name: "Explore the basin", exact: true }).click();
  await page.getByRole("button", { name: /^Zackuse Creek/ }).click();
  await page.locator(".drawer").scrollIntoViewIfNeeded();
  await expect(page.locator(".drawer")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  await page.getByRole("button", { name: "Close details" }).click();
  await page.getByRole("button", { name: "Sources & limitations" }).click();
  await expect(page.getByRole("dialog")).toContainText("28.6");
});
