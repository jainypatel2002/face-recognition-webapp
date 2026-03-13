import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, baseURL, page }) => {
  await context.addCookies([
    { name: "codex-e2e-session", value: "1", url: baseURL! },
  ]);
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
  await page.route("**/api/recognition/settings", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        require_live_capture: true,
        min_face_size: 160,
        max_image_size_mb: 6,
        quality_checks_enabled: true,
        store_scan_captures: true,
        challenge_mode: "burst-baseline",
      }),
    });
  });
  await page.route("**/api/logs/scans**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [],
        total: 0,
        limit: 5,
        offset: 0,
        has_more: false,
      }),
    });
  });
  await page.route("**/api/people**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [],
        total: 0,
      }),
    });
  });
});

test("scan page shows match found result", async ({ page }) => {
  await page.route("**/api/recognition/scan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        error_code: null,
        message: "Matched with Jordan Rivera (84% confidence).",
        result_type: "match_found",
        next_action: "view_person",
        can_add_as_person: false,
        confidence_score: 0.84,
        liveness_score: 0.81,
        reason: null,
        matched_person: {
          id: "person-1",
          full_name: "Jordan Rivera",
          nickname: null,
          custom_id: null,
          reference_code: null,
          thumbnail_url: null,
        },
        timestamp: "2026-03-11T19:00:00.000Z",
        scan_log_id: "scan-1",
        capture_mode: "file_upload",
        capture_saved: true,
        capture_storage_bucket: "scan-captures",
        capture_storage_path: "2026-03-11/scan-1.jpg",
        capture_preview_url: null,
        settings_snapshot: {
          store_scan_captures: true,
          require_live_capture: true,
          quality_checks_enabled: true,
        },
      }),
    });
  });

  await page.goto("/scan");
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "scan.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("scan"),
  });
  await page.getByRole("button", { name: "Submit scan" }).click();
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
  await page.route("**/api/recognition/scan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        error_code: null,
        message: "This image was not clear enough to scan.",
        result_type: "capture_invalid",
        next_action: "retry_scan",
        can_add_as_person: false,
        confidence_score: null,
        liveness_score: null,
        reason: "too_blurry",
        matched_person: null,
        timestamp: "2026-03-11T19:00:00.000Z",
        scan_log_id: "scan-2",
        capture_mode: "file_upload",
        capture_saved: false,
        capture_storage_bucket: null,
        capture_storage_path: null,
        capture_preview_url: null,
        settings_snapshot: {
          store_scan_captures: false,
          require_live_capture: true,
          quality_checks_enabled: true,
        },
      }),
    });
  });

  await page.goto("/scan");
  await expect(page.getByText(/Camera permission blocked/i)).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "scan.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("scan"),
  });
  await page.getByRole("button", { name: "Submit scan" }).click();
  await expect(page.getByText(/not clear enough to scan/i)).toBeVisible();
});

test("scan page carries a no-match image into add person flow", async ({ page }) => {
  await page.route("**/api/recognition/scan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        error_code: null,
        message: "No match found. You can add this person or try again.",
        result_type: "no_match",
        next_action: "add_person",
        can_add_as_person: true,
        confidence_score: 0.51,
        liveness_score: 0.8,
        reason: "No match found. You can add this person.",
        matched_person: null,
        timestamp: "2026-03-11T19:00:00.000Z",
        scan_log_id: "scan-3",
        capture_mode: "file_upload",
        capture_saved: false,
        capture_storage_bucket: null,
        capture_storage_path: null,
        capture_preview_url: null,
        settings_snapshot: {
          store_scan_captures: false,
          require_live_capture: true,
          quality_checks_enabled: true,
        },
      }),
    });
  });
  await page.route("**/api/recognition/save-no-match-as-person", async (route) => {
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        error_code: null,
        message: "New person added successfully.",
        result_type: "enrollment_saved",
        next_action: "view_person",
        person: {
          id: "person-2",
          full_name: "Avery Chen",
          nickname: null,
          custom_id: null,
          reference_code: null,
          status: "active",
          created_at: "2026-03-11T19:00:00.000Z",
          updated_at: "2026-03-11T19:00:00.000Z",
          enrollment_count: 1,
          embedding_count: 1,
          notes: null,
          images: [],
        },
        accepted_count: 1,
        rejected_count: 0,
        items: [],
        duplicate_override_used: false,
        image_ids: ["img-1"],
        enrollment_log_id: "log-1",
      }),
    });
  });

  await page.goto("/scan");
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "scan.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("scan"),
  });
  await page.getByRole("button", { name: "Submit scan" }).click();
  await page.getByRole("button", { name: "Add as new person" }).click();
  await page.getByLabel("Full name").fill("Avery Chen");
  await page.getByRole("button", { name: "Save person" }).click();
  await expect(page.getByText(/added successfully/i)).toBeVisible();
});
