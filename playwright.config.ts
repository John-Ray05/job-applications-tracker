import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. They create users and data, so they ONLY run against a separate
 * database: set TEST_DATABASE_URL to a Neon test branch (never production).
 * Without it, every test is skipped.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const port = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: testDatabaseUrl
    ? {
        command: `npx prisma migrate deploy && npx next build && npx next start -p ${port}`,
        port,
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
        env: {
          DATABASE_URL: testDatabaseUrl,
          DATABASE_URL_UNPOOLED: testDatabaseUrl,
          AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-secret-e2e-secret-e2e-secret-e2e",
          AUTH_URL: `http://localhost:${port}`,
          HIBP_CHECK: "off",
          // Emails are printed to the server log instead of sent.
          EMAIL_TRANSPORT: "console",
          RATE_LIMIT_REGISTER_PER_IP: "1000",
          RATE_LIMIT_LOGIN_PER_IP: "1000",
        },
      }
    : undefined,
});
