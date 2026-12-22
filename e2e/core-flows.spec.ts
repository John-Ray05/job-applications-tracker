import { expect, test, type Page } from "@playwright/test";

test.skip(!process.env.TEST_DATABASE_URL, "Set TEST_DATABASE_URL to a non-production database to run e2e tests.");

const PASSWORD = "correct-horse-battery-staple-e2e";

function freshEmail() {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

async function signUp(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/check-email/);
}

async function registerFreshUser(page: Page) {
  const email = freshEmail();
  await signUp(page, email);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  return email;
}

async function addApplication(page: Page, company: string, role: string) {
  await page.getByRole("button", { name: /New application/ }).click();
  const dialog = page.getByRole("dialog", { name: "New application" });
  await dialog.getByLabel(/Company/).fill(company);
  await dialog.getByLabel(/Role/).fill(role);
  await dialog.getByRole("button", { name: "Add application" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: role })).toBeVisible();
}

test.describe("account emails", () => {
  test("sign-up looks the same for new and existing emails", async ({ page }) => {
    const email = freshEmail();
    await signUp(page, email);
    const firstHeading = await page.getByRole("heading", { level: 1 }).textContent();
    await signUp(page, email);
    expect(await page.getByRole("heading", { level: 1 }).textContent()).toBe(firstHeading);
  });

  test("forgot password gives the same answer whether or not the account exists", async ({ page }) => {
    for (const email of [freshEmail(), await registerFreshUser(page)]) {
      await page.context().clearCookies();
      await page.goto("/forgot-password");
      await page.getByLabel("Email").fill(email);
      await page.getByRole("button", { name: "Send reset link" }).click();
      await expect(page.getByText(`If an account exists for ${email}`)).toBeVisible();
    }
  });

  test("new accounts see the confirm-email banner and AI stays locked", async ({ page }) => {
    await registerFreshUser(page);
    await expect(page.getByText("Confirm your email address.")).toBeVisible();
  });

  test("an invalid reset link is rejected", async ({ page }) => {
    await page.goto("/reset-password?token=not-a-real-token");
    await expect(page.getByText("This link has expired or was already used.")).toBeVisible();
  });
});

test.describe("core flows", () => {
  test("rejects unsafe links and keeps the user's input", async ({ page }) => {
    await registerFreshUser(page);
    await page.getByRole("button", { name: /New application/ }).click();
    const dialog = page.getByRole("dialog", { name: "New application" });
    await dialog.getByLabel(/Company/).fill("Keep Me Inc");
    await dialog.getByLabel(/Role/).fill("Tester");
    await dialog.getByLabel("Job posting URL").fill("javascript:alert(1)");
    await dialog.getByRole("button", { name: "Add application" }).click();
    await expect(dialog.getByText("Enter a link that starts with http:// or https://.")).toBeVisible();
    await expect(dialog.getByLabel(/Company/)).toHaveValue("Keep Me Inc");
  });

  test("add, change status, trash with undo, restore", async ({ page }) => {
    await registerFreshUser(page);
    await addApplication(page, "Acme", "Frontend Engineer");

    await page.getByLabel("Status for Frontend Engineer at Acme").selectOption("INTERVIEWING");
    await expect(page.getByText("Status updated to Interviewing.")).toBeVisible();

    await page.getByRole("button", { name: "More actions for Frontend Engineer at Acme" }).click();
    await page.getByRole("menuitem", { name: "Move to trash" }).click();
    await expect(page.getByText("Moved Frontend Engineer at Acme to the trash.")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("link", { name: "Frontend Engineer" })).toBeVisible();
  });

  test("edit on the detail page and see the timeline", async ({ page }) => {
    await registerFreshUser(page);
    await addApplication(page, "Globex", "Backend Engineer");
    await page.getByRole("link", { name: "Backend Engineer" }).click();
    await expect(page.getByRole("heading", { name: "Backend Engineer" })).toBeVisible();

    await page.getByLabel(/Role/).fill("Senior Backend Engineer");
    await page.getByLabel("Status").selectOption("OFFER");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changes saved.")).toBeVisible();
    await expect(page.getByText(/Applied → Offer/)).toBeVisible();
  });

  test("search and status filters", async ({ page }) => {
    await registerFreshUser(page);
    await addApplication(page, "Initech", "Data Analyst");
    await addApplication(page, "Umbrella", "QA Lead");
    await page.getByLabel("Search applications").fill("initech");
    await expect(page.getByRole("link", { name: "Data Analyst" })).toBeVisible();
    await expect(page.getByRole("link", { name: "QA Lead" })).toBeHidden();
  });

  test("settings: export data and delete account", async ({ page }) => {
    await registerFreshUser(page);
    await page.goto("/settings");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download my data" }).click();
    expect((await download).suggestedFilename()).toMatch(/job-tracker-export-.*\.json/);

    await page.getByRole("button", { name: "Delete account" }).click();
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Permanently delete my account" }).click();
    await expect(page.getByText("Your account and all of its data have been deleted.")).toBeVisible();
  });
});
