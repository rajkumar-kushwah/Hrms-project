import { test, expect } from "@playwright/test";

test("HRMS application should open successfully", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("body")).toBeVisible();
    await expect(page.locator("body")).not.toBeEmpty();
});
