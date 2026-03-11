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
});

test("enroll person flow works with upload precheck and submission", async ({ page }) => {
  await page.route("**/api/proxy/people", async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          id: "person-1",
          full_name: "Jordan Rivera",
          nickname: null,
          reference_code: null,
          notes: null,
          status: "active",
          created_at: "2026-03-11T19:00:00.000Z",
          updated_at: "2026-03-11T19:00:00.000Z",
          enrollment_count: 0,
          embedding_count: 0,
          images: [],
        }),
      });
    }
  });
  await page.route("**/api/proxy/recognition/precheck", async (route) => {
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
  await page.route("**/api/proxy/people/person-1/enrollments/upload", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        person: {
          id: "person-1",
          full_name: "Jordan Rivera",
          nickname: null,
          reference_code: null,
          status: "active",
          created_at: "2026-03-11T19:00:00.000Z",
          updated_at: "2026-03-11T19:00:00.000Z",
          enrollment_count: 3,
          embedding_count: 3,
          notes: null,
          images: [],
        },
        accepted_count: 3,
        rejected_count: 0,
        items: [],
        duplicate_override_used: false,
      }),
    });
  });

  await page.goto("/enroll");
  await page.getByLabel("Full name").fill("Jordan Rivera");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile ready")).toBeVisible();

  const uploadInput = page.locator('input[type="file"]').nth(1);
  await uploadInput.setInputFiles([
    { name: "face-1.jpg", mimeType: "image/jpeg", buffer: Buffer.from("a") },
    { name: "face-2.jpg", mimeType: "image/jpeg", buffer: Buffer.from("b") },
    { name: "face-3.jpg", mimeType: "image/jpeg", buffer: Buffer.from("c") },
  ]);

  await page.getByRole("button", { name: "Save enrollment set" }).click();
  await expect(page.getByText("Enrollment complete")).toBeVisible();
});

