import { test, expect, Page } from "@playwright/test";

const accounts = [
    {
        role: "Super Admin",
        email: process.env.SUPER_ADMIN_EMAIL,
        password: process.env.SUPER_ADMIN_PASSWORD,
    },
    {
        role: "Company Admin",
        email: process.env.COMPANY_ADMIN_EMAIL,
        password: process.env.COMPANY_ADMIN_PASSWORD,
    },
    {
        role: "Employee",
        email: process.env.EMPLOYEE_EMAIL,
        password: process.env.EMPLOYEE_PASSWORD,
    },
];

async function login(page: Page, email: string, password: string) {
    await page.goto("/signin");

    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);

    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard/, {
        timeout: 15000,
    });
}

test.describe("HRMS Authentication", () => {
    test("should display login form", async ({ page }) => {
        await page.goto("/signin");

        await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

        await expect(page.locator("#email")).toBeVisible();
        await expect(page.locator("#password")).toBeVisible();

        await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    });

    test("should show required validation errors", async ({ page }) => {
        await page.goto("/signin");

        await page.getByRole("button", { name: "Sign in" }).click();

        await expect(page.getByText("Email is required")).toBeVisible();
        await expect(page.getByText("Password is required")).toBeVisible();
    });

    test("should toggle password visibility", async ({ page }) => {
        await page.goto("/signin");

        const passwordInput = page.locator("#password");

        await expect(passwordInput).toHaveAttribute("type", "password");

        await page.getByRole("button", { name: "Show password" }).click();

        await expect(passwordInput).toHaveAttribute("type", "text");

        await page.getByRole("button", { name: "Hide password" }).click();

        await expect(passwordInput).toHaveAttribute("type", "password");
    });

    test("should reject invalid credentials", async ({ page }) => {
        await page.goto("/signin");

        await page.locator("#email").fill("invalid@example.com");
        await page.locator("#password").fill("WrongPassword123!");

        await page.getByRole("button", { name: "Sign in" }).click();

        await expect(page.getByText("Invalid email or password")).toBeVisible();

        await expect(page).toHaveURL(/signin/);
    });

    for (const account of accounts) {
        test(`${account.role} should login successfully`, async ({ page }) => {
            if (!account.email || !account.password) {
                throw new Error(`${account.role} credentials missing in .env`);
            }

            await login(page, account.email, account.password);

            await expect(page).toHaveURL(/\/dashboard/);

            await expect(page.locator("body")).toBeVisible();
        });

        test(`${account.role} should logout and prevent dashboard access`, async ({ page }) => {
            if (!account.email || !account.password) {
                throw new Error(`${account.role} credentials missing in .env`);
            }

            await login(page, account.email, account.password);

            // Open user dropdown
            await page
                .getByRole("button")
                .filter({
                    hasText: account.email,
                })
                .first()
                .click();

            // Logout
            await page
                .getByRole("menuitem", {
                    name: "Log out",
                })
                .click();

            await expect(page).toHaveURL("/", {
                timeout: 10000,
            });

            // Check protected dashboard
            await page.goto("/dashboard");

            await expect(page).not.toHaveURL(/\/dashboard/, {
                timeout: 10000,
            });
        });
    }
});
