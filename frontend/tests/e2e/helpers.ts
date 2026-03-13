import type { Page } from "@playwright/test";

export async function enableE2EAuthBypass(page: Page) {
  await page.goto("/login");
  await page.evaluate(() => {
    document.cookie = "codex-e2e-session=1; path=/; SameSite=Lax";
  });
}
