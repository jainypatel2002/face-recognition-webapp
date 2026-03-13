import { expect, test } from "@playwright/test";

import { enableE2EAuthBypass } from "./helpers";

test("mobile layout exposes the bottom navigation", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chrome", "mobile-only assertion");
  await enableE2EAuthBypass(page);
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
        scan_attempts_today: 1,
        matches_today: 1,
        failed_today: 0,
        recent_scans: [],
        recent_enrollments: [],
      }),
    });
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Daily recognition overview" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Scan", exact: true })).toBeVisible();
});
