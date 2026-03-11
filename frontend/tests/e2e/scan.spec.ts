import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, baseURL, page }) => {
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
  await page.route("**/api/proxy/recognition/settings", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        require_live_capture: true,
        min_face_size: 160,
        max_image_size_mb: 8,
        challenge_mode: "burst-baseline",
      }),
    });
  });
});

test("scan page shows match found result", async ({ page }) => {
  await page.route("**/api/proxy/recognition/scan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result_type: "match_found",
        confidence_score: 0.84,
        liveness_score: 0.81,
        reason: null,
        matched_person: {
          id: "person-1",
          full_name: "Jordan Rivera",
          nickname: null,
          thumbnail_path: null,
        },
        timestamp: "2026-03-11T19:00:00.000Z",
        scan_log_id: "scan-1",
      }),
    });
  });

  await page.goto("/scan");
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "scan.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("scan"),
  });
  await expect(page.getByText("Match found")).toBeVisible();
});

test("scan page shows invalid capture and permission denied fallback", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: () => Promise.reject(new DOMException("denied", "NotAllowedError")),
      },
      configurable: true,
    });
  });
  await page.route("**/api/proxy/recognition/scan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result_type: "capture_invalid",
        confidence_score: null,
        liveness_score: null,
        reason: "too_blurry",
        matched_person: null,
        timestamp: "2026-03-11T19:00:00.000Z",
        scan_log_id: "scan-2",
      }),
    });
  });

  await page.goto("/scan");
  await expect(page.getByText(/Camera access was denied/i)).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "scan.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("scan"),
  });
  await expect(page.getByText("Capture invalid")).toBeVisible();
});

