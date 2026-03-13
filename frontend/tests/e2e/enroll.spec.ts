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
});

test("enroll person flow works with one valid upload and still saves successfully", async ({ page }) => {
  await page.route("**/api/recognition/precheck", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        valid: true,
        liveness_score: 0.79,
        reason: null,
        quality: {
          blur_score: 120,
          brightness: 90,
          face_size_px: 180,
          pose_score: 0.91,
          reasons: [],
        },
      }),
    });
  });
  await page.route("**/api/enrollments", async (route) => {
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        error_code: null,
        message: "Face enrollment saved successfully.",
        result_type: "enrollment_saved",
        next_action: "view_person",
        person: {
          id: "person-1",
          full_name: "Jordan Rivera",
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

  await page.goto("/enroll");
  await page.getByLabel("Full name").fill("Jordan Rivera");

  const uploadInput = page.locator('input[type="file"][multiple]');
  await uploadInput.setInputFiles([
    { name: "face-1.jpg", mimeType: "image/jpeg", buffer: Buffer.from("a") },
  ]);

  await page.getByRole("button", { name: "Save with 1 photo" }).click();
  await expect(page.getByText("Enrollment complete")).toBeVisible();
});
