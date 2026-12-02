import { test, expect } from "@playwright/test";

test.describe("Employee Upgrade Module", () => {
    test("should open Employee Upgrade dashboard", async ({ page }) => {
        await page.goto("/signin");

        await page.locator("#email").fill(process.env.EMPLOYEE_EMAIL!);

        await page.locator("#password").fill(process.env.EMPLOYEE_PASSWORD!);

        await page
            .getByRole("button", {
                name: "Sign in",
            })
            .click();

        await expect(page).toHaveURL(/\/dashboard/);

        await page.goto("/employee-upgrade/dashboard");

        await expect(page).toHaveURL(/employee-upgrade\/dashboard/);

        // Verify page loaded
        await expect(page.locator("body")).toBeVisible();

        await expect(page.getByText("Upgrade Dashboard")).toBeVisible();
    });
});
