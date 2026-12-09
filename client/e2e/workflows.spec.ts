import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'network.admin@medrelay-sim.local';
const ADMIN_PASS = process.env.E2E_ADMIN_PASSWORD ?? 'Demo!Password123';

test.describe('MedRelay E2E Workflows & WCAG 2.2 AA Accessibility', () => {
  test('Workflow A, B, C & axe-core accessibility checks', async ({ page }) => {
    await page.goto('/login');

    // WCAG 2.2 AA check on login page
    const loginAxe = await new AxeBuilder({ page }).analyze();
    expect(loginAxe.violations).toEqual([]);

    // Sign in
    await page.getByLabel('Email').fill(ADMIN_EMAIL);
    await page.getByLabel('Password').fill(ADMIN_PASS);
    await page.getByRole('button', { name: /Sign In/i }).click();
    await page.waitForURL('/');

    // Workflow A: Command Center -> Stockout Intelligence -> Smart Redistribution -> Approval Workspace
    await expect(page.getByRole('heading', { name: /Command Center/i })).toBeVisible();
    const dashboardAxe = await new AxeBuilder({ page }).analyze();
    expect(dashboardAxe.violations).toEqual([]);

    await page.getByRole('link', { name: /Stockout Intelligence/i }).click();
    await expect(page.getByRole('heading', { name: /Stockout Intelligence/i })).toBeVisible();

    await page.getByRole('link', { name: /Smart Redistribution/i }).click();
    await expect(page.getByRole('heading', { name: /Smart Redistribution/i })).toBeVisible();

    // Workflow B: Expiry Intelligence
    await page.getByRole('link', { name: /Expiry Intelligence/i }).click();
    await expect(page.getByRole('heading', { name: /Expiry Intelligence/i })).toBeVisible();

    // Workflow C: Procurement Intelligence
    await page.getByRole('link', { name: /Procurement Intelligence/i }).click();
    await expect(page.getByRole('heading', { name: /Procurement Intelligence/i })).toBeVisible();
  });
});
