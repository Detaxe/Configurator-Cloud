import { expect, test } from "@playwright/test";

test("markets the product, keeps a free account inside its plan, and embeds the sample", async ({ page }) => {
  const stamp = Date.now().toString(36);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("http://127.0.0.1:5173/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("3D configurator");
  const frame = page.frameLocator('iframe[title="Modular sofa configurator"]');
  await expect(frame.getByTestId("total")).toHaveAttribute("data-total", "233000");
  await page.screenshot({ path: "e2e/output/home.png", fullPage: false });

  await page.getByRole("link", { name: "Pricing" }).click();
  await expect(page.getByRole("heading", { name: "Free" })).toBeVisible();
  await expect(page.getByText("€29.00 / month")).toBeVisible();
  await expect(page.getByText("€79.00 / month")).toBeVisible();
  await expect(page.getByText("€199.00 / month")).toBeVisible();
  await expect(page.getByText("No payment provider is connected").or(page.getByText("does not take a payment"))).toBeVisible();

  await page.getByRole("link", { name: "Documentation" }).click();
  await expect(page.getByText("configurator-cloud:configuration")).toBeVisible();

  await page.goto("http://127.0.0.1:5173/register");
  await page.getByLabel("Your name").fill("Mara Lind");
  await page.getByLabel("Organization").fill(`Lind Workshop ${stamp}`);
  await page.getByLabel("Email").fill(`mara-${stamp}@atelier.test`);
  await page.getByLabel("Password").fill("correct-horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("Free")).toBeVisible();
  await page.screenshot({ path: "e2e/output/overview.png", fullPage: false });

  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await page.getByLabel("Project name").fill("First line");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("link", { name: "First line" })).toBeVisible();
  await page.getByLabel("Project name").fill("Second line");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("1 project")).toBeVisible();

  await page.getByRole("link", { name: "First line" }).click();
  await page.getByRole("button", { name: "Start from the modular sofa" }).click();
  await expect(page.getByRole("button", { name: "Central seat" })).toBeVisible();
  await page.getByRole("button", { name: "Publication" }).click();
  await page.getByLabel("Public slug").fill(`lind-${stamp}`);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByLabel("Public URL")).toHaveValue(new RegExp(`lind-${stamp}`));
  const publicUrl = await page.getByLabel("Public URL").inputValue();

  await page.goto(publicUrl);
  await expect(page.getByTestId("total")).toHaveAttribute("data-total", "233000");
  await expect(page.getByText("Requests are not included in the current plan.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Configurator Cloud" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);
  await page.screenshot({ path: "e2e/output/free-public.png", fullPage: false });

  await page.goto("http://127.0.0.1:5173/app/analytics");
  await expect(page.getByText("Analytics are not included in the current plan.")).toBeVisible();
  await page.goto("http://127.0.0.1:5173/app/billing");
  await page.getByRole("button", { name: "Request Starter" }).click();
  await expect(page.getByText("PENDING").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Free" })).toBeVisible();
  await page.screenshot({ path: "e2e/output/billing.png", fullPage: false });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:5173/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
  await page.screenshot({ path: "e2e/output/home-mobile.png", fullPage: false });

  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("http://127.0.0.1:5173/");
  const narrow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(narrow).toBe(false);
});

test("shows analytics recorded for the sample organization", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("http://127.0.0.1:5173/login");
  await page.getByLabel("Email").fill("demo@configurator.studio");
  await page.getByLabel("Password").fill("studio-demo-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.goto("http://127.0.0.1:5173/app/analytics");
  await expect(page.getByRole("heading", { name: "Conversion" })).toBeVisible();
  await expect(page.getByText("No views in this period.")).toHaveCount(0);
  await page.screenshot({ path: "e2e/output/analytics.png", fullPage: false });
  await page.goto("http://127.0.0.1:5173/app/leads");
  await expect(page.getByRole("heading", { name: "Requests" })).toBeVisible();
  await expect(page.getByText("nora@example.com").first()).toBeVisible();
  await page.screenshot({ path: "e2e/output/leads.png", fullPage: false });
});
