import { expect, test } from "@playwright/test";

test("publishes a price change when the upholstery changes and stores a lead", async ({ page }) => {
  await page.goto("http://127.0.0.1:5174/modular-sofa");
  const total = page.getByTestId("total");
  await expect(total).toHaveAttribute("data-total", "233000");
  await expect(total).toContainText("€2,330.00");
  await page.getByRole("radio", { name: "Velvet forest" }).click();
  await expect(total).toHaveAttribute("data-total", "255680");
  await page.getByLabel("Name").fill("Nora Berg");
  await page.getByLabel("Email").fill("nora@example.com");
  await page.getByLabel("Message").fill("Please prepare this sofa.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Request sent.")).toBeVisible();
  await page.screenshot({ path: "e2e/output/public-sofa.png", fullPage: false });
});

test("adds a module, updates the price, and restores the saved configuration", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5174/modular-sofa");
  const total = page.getByTestId("total");
  await expect(total).toHaveAttribute("data-total", "233000");
  const extra = page.getByRole("listitem").filter({ hasText: "Extra section" });
  await extra.getByRole("button", { name: "Add" }).click();
  await expect(total).toHaveAttribute("data-total", "287000");
  await page.getByRole("radio", { name: "Sectional" }).click();
  await expect(total).toHaveAttribute("data-total", "329000");
  await page.screenshot({ path: "e2e/output/sectional-sofa.png", fullPage: false });
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(total).toHaveAttribute("data-total", "233000");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save JSON" }).click();
  const file = await download;
  await extra.getByRole("button", { name: "Add" }).click();
  await expect(total).toHaveAttribute("data-total", "287000");
  await page.locator('input[type="file"]').setInputFiles(await file.path());
  await expect(total).toHaveAttribute("data-total", "233000");
  await expect(page.getByText("Configuration restored.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("opens the sample sofa in the editor", async ({ page }) => {
  await page.goto("http://127.0.0.1:5173/login");
  await page.getByLabel("Email").fill("demo@configurator.studio");
  await page.getByLabel("Password").fill("studio-demo-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await page.getByRole("link", { name: "Seating" }).click();
  await page.getByRole("link", { name: "Modular Sofa" }).click();
  await expect(page.getByRole("button", { name: "Central seat" })).toBeVisible();
  await expect(page.getByText("€2,330.00")).toBeVisible();
  await expect(page.getByRole("button", { name: "Linen sand" }).first()).toBeVisible();
  await page.screenshot({ path: "e2e/output/editor.png", fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(page.getByRole("button", { name: "Linen sand" }).first()).toBeVisible();
  await page.screenshot({ path: "e2e/output/editor-mobile.png", fullPage: false });
});
