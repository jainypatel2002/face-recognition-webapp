import { expect, test } from "@playwright/test";

test("mobile layout exposes the bottom navigation", async ({ context, page, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chrome", "mobile-only assertion");
  await context.addCookies([
    { name: "fr_session", value: "test-session", url: baseURL! },
    { name: "fr_csrf", value: "test-csrf", url: baseURL! },
  ]);
  await page.route("**/api/proxy/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "1",
        email: "admin@example.com",
        role: "admin",
        created_at: "2026-03-11T19:00:00.000Z",
        updated_at: "2026-03-11T19:00:00.000Z",
        last_login_at: "2026-03-11T19:00:00.000Z",
      }),
    });
  });
  await page.route("**/api/proxy/dashboard/summary", async (route) => {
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
        recent_admin_events: [],
      }),
    });
  });

  await page.goto("/dashboard");
  await expect(page.getByText("Dashboard")).toBeVisible();
  await expect(page.getByRole("link", { name: "Scan" })).toBeVisible();
});
