import { expect, test } from "@playwright/test";

test("login redirects into the dashboard", async ({ page, context, baseURL }) => {
  await page.route("**/api/proxy/auth/login", async (route) => {
    await context.addCookies([
      { name: "fr_session", value: "test-session", url: baseURL! },
      { name: "fr_csrf", value: "test-csrf", url: baseURL! },
    ]);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: { id: "1", email: "admin@example.com", role: "admin" },
        csrf_token: "test-csrf",
      }),
    });
  });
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
        scan_attempts_today: 2,
        matches_today: 1,
        failed_today: 1,
        recent_scans: [],
        recent_enrollments: [],
        recent_admin_events: [],
      }),
    });
  });

  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByText("Daily recognition overview")).toBeVisible();
});

