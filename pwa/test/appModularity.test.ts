import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = join(__dirname, '..', 'src');

describe('Phase 5 Modularity Architecture Guard', () => {
  it('keeps App.tsx focused as a thin coordinator under 650 lines', () => {
    const appSource = readFileSync(join(SRC_ROOT, 'App.tsx'), 'utf8');
    const lineCount = appSource.split(/\r?\n/).length;
    expect(lineCount).toBeLessThan(650);
  });

  it('extracts all 9 modular feature modules under pwa/src/features/', () => {
    const expectedModules = [
      'features/shared/types.ts',
      'features/shared/AppHeader.tsx',
      'features/shared/BottomNav.tsx',
      'features/dashboard/DashboardTab.tsx',
      'features/analytics/AnalyticsTab.tsx',
      'features/commitments/CommitmentsTab.tsx',
      'features/goals/GoalsTab.tsx',
      'features/quickAdd/TransferDrawer.tsx',
      'features/quickAdd/QuickAddModal.tsx',
    ];
    for (const rel of expectedModules) {
      expect(existsSync(join(SRC_ROOT, rel)), `${rel} must exist`).toBe(true);
    }
  });
});
