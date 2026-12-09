import { expect, test, type Page } from '@playwright/test';

const SEEDED_STATE = {
  accounts: [],
  transactions: [],
  holdings: [],
  commitments: [],
  budgetCaps: [],
  cycleConfig: { anchorDay: 1, targetMonthlyBudgetToman: 0 },
  privacyMode: false,
  hasSeenOnboarding: true,
  themeMode: 'light',
};

async function seedOnboardedOnNextNavigation(page: Page) {
  await page.addInitScript((stateObj) => {
    if (!window.localStorage.getItem('zheton_state_v2')) {
      window.localStorage.setItem('zheton_state_v2', JSON.stringify(stateObj));
    }
  }, SEEDED_STATE);
}

test.describe('Safari iOS (WebKit iPhone 14) PWA Readiness & End-to-End Matrix', () => {
  test('enforces RTL, zero horizontal overflow on 390px iPhone 14, iOS install banner, and 16px+ inputs', async ({
    page,
  }) => {
    await seedOnboardedOnNextNavigation(page);
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    // WebKit iPhone 14 UA triggers the iOS Safari install banner on non-standalone visits
    const banner = page.getByTestId('ios-install-banner');
    await expect(banner).toBeVisible();
    await page.getByRole('button', { name: 'بستن راهنمای نصب' }).click();
    await expect(banner).toHaveCount(0);

    // Zero horizontal overflow & all header controls remain inside the 390px viewport
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);

    for (const testId of [
      'theme-toggle-button',
      'security-export-button',
      'family-sync-button',
      'backup-modal-button',
    ]) {
      const box = await page.getByTestId(testId).boundingBox();
      expect(box, `${testId} should have bounding box`).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    }

    await page.getByTestId('backup-modal-button').click();
    const fontSizePx = await page
      .getByTestId('backup-passphrase-input')
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSizePx).toBeGreaterThanOrEqual(16);
  });

  test('navigates all 4 modular tabs and persists quick-add transactions across reloads', async ({
    page,
  }) => {
    await seedOnboardedOnNextNavigation(page);
    await page.goto('/');

    await page.getByTestId('nav-tab-analytics').click();
    await expect(page.getByText('تقسیم‌بندی سبد مخارج')).toBeVisible();

    await page.getByTestId('nav-tab-commitments').click();
    await expect(page.getByText('کل بدهی و تعهدات فعال')).toBeVisible();

    await page.getByTestId('nav-tab-goals').click();
    await expect(page.getByText('کل موجودی پس‌انداز و رشد')).toBeVisible();

    await page.getByTestId('nav-tab-dashboard').click();
    await page.getByTestId('nav-quick-add-button').click();
    await page.getByTestId('quickadd-tx-amount').fill('350000');
    await page.getByTestId('quickadd-tx-merchant').fill('تست وب‌کیت');
    await page.getByTestId('quickadd-tx-submit').click();
    await expect(page.getByTestId('quick-add-modal')).toHaveCount(0);

    await page.reload();
    await page.getByTestId('nav-tab-analytics').click();
    await expect(page.getByText('تست وب‌کیت')).toBeVisible();
  });

  test('ingests ?sms= Apple Shortcut URL, scrubs search, and light-dismisses native <dialog> in Safari', async ({
    page,
  }) => {
    await seedOnboardedOnNextNavigation(page);
    const sms = encodeURIComponent('برداشت از حساب بلو مبلغ 1,800,000 ریال - اسنپ');
    await page.goto(`/?sms=${sms}`);

    await expect.poll(() => new URL(page.url()).search).toBe('');
    await expect(page.getByText('بانک: بلو بانک')).toBeVisible();
    await expect(page.getByTestId('sms-smart-paste-button')).toBeVisible();

    await page.getByRole('button', { name: 'بستن ثبت هوشمند' }).click();

    await page.getByTestId('family-sync-button').click();
    const dialog = page.getByTestId('family-sync-modal');
    await expect(dialog).toHaveAttribute('open', '');
    await page.getByTestId('tab-ios-sms').click();
    await expect(page.getByTestId('ios-shortcut-url-preview')).toContainText('?sms=');

    // Trigger Safari bounding-rect pointer light-dismiss outside modal bounds
    await page.mouse.click(5, 5);
    await expect(dialog).not.toHaveAttribute('open', '');
  });

  test('enforces PIN lock across reloads and prepares deflate-raw XLSX export on WebKit', async ({
    page,
  }) => {
    await seedOnboardedOnNextNavigation(page);
    await page.goto('/');

    await page.getByTestId('security-export-button').click();
    await page.getByTestId('lock-pin-input').fill('1234');
    await page.getByTestId('lock-pin-confirm-input').fill('1234');
    await page.getByTestId('lock-enable-button').click();
    await expect(page.getByText('قفل محلی برنامه فعال است')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('app-lock-screen')).toBeVisible();
    await expect(page.getByTestId('family-sync-button')).toHaveCount(0);

    await page.getByTestId('app-lock-pin-input').fill('1234');
    await page.getByTestId('app-lock-submit').click();
    await expect(page.getByTestId('security-export-button')).toBeVisible();

    await page.getByTestId('security-export-button').click();
    await page.getByTestId('tab-export-reports').click();
    await page.getByTestId('export-xlsx-prepare-button').click();
    await expect(page.getByTestId('export-deliver-button')).toBeVisible({ timeout: 10_000 });
  });
});
