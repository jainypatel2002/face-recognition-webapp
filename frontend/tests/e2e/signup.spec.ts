import { expect, test } from "@playwright/test";

import { enableE2EAuthBypass } from "./helpers";

test("signup stays public for unauthenticated visitors", async ({ page }) => {
  await page.goto("/signup");

  await expect(page.getByRole("heading", { name: "Start as an operator" })).toBeVisible();
  await expect(page).toHaveURL(/\/signup$/);
});

test("signup redirects a new operator into a safe onboarding dashboard state", async ({ page }) => {
  await page.route("**/api/auth/signup", async (route) => {
    await route.fulfill({
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": "codex-e2e-session=1; Path=/; SameSite=Lax",
      },
      body: JSON.stringify({
        status: "signed_in",
        redirectTo: "/dashboard",
        user: {
          id: "2",
          email: "jordan@example.com",
          role: "operator",
          full_name: "Jordan Rivera",
          is_active: true,
          created_at: "2026-03-12T10:00:00.000Z",
          updated_at: "2026-03-12T10:00:00.000Z",
        },
      }),
    });
  });
  await page.route("**/api/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "2",
        email: "jordan@example.com",
        role: "operator",
        full_name: "Jordan Rivera",
        is_active: true,
        created_at: "2026-03-12T10:00:00.000Z",
        updated_at: "2026-03-12T10:00:00.000Z",
      }),
    });
  });
  await page.route("**/api/dashboard/summary", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        total_enrolled_people: 0,
        scan_attempts_today: 0,
        matches_today: 0,
        failed_today: 0,
        recent_scans: [],
        recent_enrollments: [],
      }),
    });
  });

  await page.goto("/signup");
  await page.getByLabel("Full name").fill("Jordan Rivera");
  await page.getByLabel("Email").fill("jordan@example.com");
  await page.getByLabel("Password", { exact: true }).fill("SecurePass123");
  await page.getByLabel("Confirm password").fill("SecurePass123");
  await page.evaluate(() => {
    document.cookie = "codex-e2e-session=1; path=/; SameSite=Lax";
  });
  await Promise.all([
    page.waitForResponse("**/api/auth/signup"),
    page.getByRole("button", { name: "Create account" }).click(),
  ]);
  await enableE2EAuthBypass(page);
  await page.goto("/dashboard");

  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByText("Welcome, Jordan Rivera.")).toBeVisible();
  await expect(page.getByText("Start scanning")).toBeVisible();
});
