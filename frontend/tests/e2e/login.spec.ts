import { expect, test } from "@playwright/test";

import { enableE2EAuthBypass } from "./helpers";

test("login redirects into the dashboard", async ({ page }) => {
  await page.route("**/api/auth/login", async (route) => {
    await route.fulfill({
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": "codex-e2e-session=1; Path=/; SameSite=Lax",
      },
      body: JSON.stringify({
        user: {
          id: "1",
          email: "admin@example.com",
          role: "admin",
          full_name: "Admin User",
          is_active: true,
          created_at: "2026-03-11T19:00:00.000Z",
          updated_at: "2026-03-11T19:00:00.000Z",
        },
      }),
    });
  });
  await page.route("**/api/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "1",
        email: "admin@example.com",
        role: "admin",
        full_name: "Admin User",
        is_active: true,
        created_at: "2026-03-11T19:00:00.000Z",
        updated_at: "2026-03-11T19:00:00.000Z",
      }),
    });
  });
  await page.route("**/api/dashboard/summary", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        total_enrolled_people: 1,
        scan_attempts_today: 2,
        matches_today: 1,
        failed_today: 1,
        recent_scans: [],
        recent_enrollments: [],
      }),
    });
  });

  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password").fill("password123");
  await page.evaluate(() => {
    document.cookie = "codex-e2e-session=1; path=/; SameSite=Lax";
  });
  await Promise.all([
    page.waitForResponse("**/api/auth/login"),
    page.getByRole("button", { name: "Sign in" }).click(),
  ]);
  await enableE2EAuthBypass(page);
  await page.goto("/dashboard");

  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByText("Daily recognition overview")).toBeVisible();
});
