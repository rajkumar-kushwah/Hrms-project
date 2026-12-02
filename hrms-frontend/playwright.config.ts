/// <reference types="node" />

import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";

dotenv.config({ path: ".env" });

export default defineConfig({
    testDir: "./e2e",
    fullyParallel: false,
    workers: 1,
    timeout: 30_000,

    expect: {
        timeout: 10_000,
    },

    reporter: [["list"], ["html", { open: "never" }]],

    use: {
        baseURL: "http://localhost:5173",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
        video: "retain-on-failure",
        ...devices["Desktop Chrome"],
    },

    webServer: [
        {
            command: "npm run dev",
            cwd: "../backend",
            url: "http://localhost:5000/api/health",
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
        {
            command: "npm run dev -- --host localhost",
            url: "http://localhost:5173",
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
    ],
});
