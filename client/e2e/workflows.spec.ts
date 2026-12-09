import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'network.admin@medrelay-sim.local';
const ADMIN_PASS = process.env.E2E_ADMIN_PASSWORD ?? 'Demo!Password123';
const INV_EMAIL = process.env.E2E_INV_EMAIL ?? 'inventory.a@medrelay-sim.local';
const INV_PASS = process.env.E2E_INV_PASSWORD ?? 'Demo!Password123';
const REVIEWER_EMAIL = process.env.E2E_REVIEWER_EMAIL ?? 'reviewer@medrelay-sim.local';
const REVIEWER_PASS = process.env.E2E_REVIEWER_PASSWORD ?? 'Demo!Password123';

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign In' }).first().click();
  await page.getByLabel('Work Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).last().click();
  await expect(page.getByRole('heading', { name: /Command Center/i })).toBeVisible();
}

async function signOut(page: Page) {
  const signOutButton = page.getByRole('button', { name: /Sign out/i });
  if (await signOutButton.isVisible()) {
    await signOutButton.click();
  } else {
    await page.getByRole('button', { name: /Profile|Account/i }).click();
    await page.getByRole('button', { name: /Sign out/i }).click();
  }
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeVisible();
}

test.describe('MedRelay E2E Workflows & WCAG 2.2 AA Accessibility', () => {
  test('Workflow 1: Authentication & Logout', async ({ page }) => {
    await page.goto('/');
    const landingAxe = await new AxeBuilder({ page }).analyze();
    expect(landingAxe.violations).toEqual([]);

    await signIn(page, ADMIN_EMAIL, ADMIN_PASS);
    await expect(page.getByRole('link', { name: /Medicine Inventory/i })).toBeVisible();

    const dashboardAxe = await new AxeBuilder({ page }).analyze();
    expect(dashboardAxe.violations).toEqual([]);

    await signOut(page);
    await page.goto('/inventory');
    await expect(page.getByRole('button', { name: 'Create Account' })).toBeVisible();
  });

  test('Workflow 2: Stockout Prevention, Redistribution & Approval', async ({ page }) => {
    await signIn(page, ADMIN_EMAIL, ADMIN_PASS);

    await page.getByRole('link', { name: /Stockout Intelligence/i }).click();
    await expect(page.getByRole('heading', { name: /Stockout Intelligence/i })).toBeVisible();
    await expect(page.getByText(/Facility A/i).first()).toBeVisible();

    await page.getByRole('link', { name: /Smart Redistribution/i }).click();
    await expect(page.getByRole('heading', { name: /Smart Redistribution/i })).toBeVisible();
    await expect(page.getByText(/Facility B/i).first()).toBeVisible();

    const proposeBtn = page.getByRole('button', { name: /Generate Transfer Proposal/i }).first();
    if (await proposeBtn.isVisible()) {
      await proposeBtn.click();
    }

    await signOut(page);
    await signIn(page, REVIEWER_EMAIL, REVIEWER_PASS);
    await page.getByRole('link', { name: /Transfer Approvals/i }).click();
    await expect(page.getByRole('heading', { name: /Approval Workspace/i })).toBeVisible();

    await page.getByRole('link', { name: /Audit Logs/i }).click();
    await expect(page.getByRole('heading', { name: /Audit Logs/i })).toBeVisible();
  });

  test('Workflow 3: Expiry Intelligence', async ({ page }) => {
    await signIn(page, ADMIN_EMAIL, ADMIN_PASS);
    await page.getByRole('link', { name: /Expiry Intelligence/i }).click();
    await expect(page.getByRole('heading', { name: /Expiry Intelligence/i })).toBeVisible();
    await expect(page.getByText(/Expiring/i).first()).toBeVisible();
  });

  test('Workflow 4: Procurement Intelligence', async ({ page }) => {
    await signIn(page, ADMIN_EMAIL, ADMIN_PASS);
    await page.getByRole('link', { name: /Procurement Intelligence/i }).click();
    await expect(page.getByRole('heading', { name: /Procurement Intelligence/i })).toBeVisible();
  });

  test('Workflow 5: Role-Based Access & Facility Isolation', async ({ page }) => {
    await signIn(page, INV_EMAIL, INV_PASS);
    await page.getByRole('link', { name: /Medicine Inventory/i }).click();
    await expect(page.getByRole('heading', { name: /Medicine Inventory/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /User Management/i })).toHaveCount(0);

    await signOut(page);
    await signIn(page, REVIEWER_EMAIL, REVIEWER_PASS);
    await page.getByRole('link', { name: /Transfer Approvals/i }).click();
    await expect(page.getByRole('heading', { name: /Approval Workspace/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /User Management/i })).toHaveCount(0);
  });
});
