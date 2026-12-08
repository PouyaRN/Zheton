describe('Phase 3: iOS SMS Shortcut Bridge, Family Sync Dialog & Vault UI', () => {
  const seedOnboarded = (win: Cypress.AUTWindow) => {
    win.localStorage.setItem(
      'zheton_state_v2',
      JSON.stringify({
        accounts: [],
        transactions: [],
        holdings: [],
        commitments: [],
        budgetCaps: [],
        cycleConfig: { anchorDay: 1, targetMonthlyBudgetToman: 0 },
        privacyMode: false,
        hasSeenOnboarding: true,
        themeMode: 'light',
      }),
    );
  };

  it('auto-consumes ?sms= shortcut parameter, scrubs the URL, and opens parsed SMS preview', () => {
    const sampleSms = encodeURIComponent('برداشت از حساب بلو مبلغ 2,500,000 ریال - کافه لمیز');
    cy.visit(`/?sms=${sampleSms}`, { onBeforeLoad: seedOnboarded });

    cy.location('search').should('eq', '');
    cy.contains('بانک: بلو بانک').should('be.visible');
    cy.get('[data-testid="sms-smart-paste-button"]').should('be.visible');
  });

  it('opens native Family/Vault/iOS <dialog>, generates 12-word Vault code, and parses #url= pairing fragment', () => {
    cy.visit('/', { onBeforeLoad: seedOnboarded });

    cy.get('[data-testid="family-sync-button"]').click();
    cy.get('[data-testid="family-sync-modal"]').should('have.attr', 'open');

    cy.get('[data-testid="tab-vault-sync"]').click();
    cy.get('[data-testid="vault-generate-code-button"]').click();
    cy.get('[data-testid="vault-recovery-input"]')
      .invoke('val')
      .should((val) => {
        expect(String(val).trim().split(/\s+/)).to.have.length(12);
      });

    cy.get('[data-testid="tab-ios-sms"]').click();
    cy.get('[data-testid="ios-shortcut-url-preview"]')
      .invoke('text')
      .should('include', '?sms=');

    cy.get('[aria-label="بستن همگام‌سازی و فضای ابری"]').click();
    cy.get('[data-testid="family-sync-modal"]').should('not.have.attr', 'open');

    // Force a full fresh navigation (not same-document hash navigation) so mount useEffect parses fragment
    cy.visit('about:blank');
    const keyB64Url = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'; // 32 zero bytes
    const hid = '0123456789abcdef0123456789abcdef';
    cy.visit(
      `/#url=${encodeURIComponent('https://sync.muchtoman.com')}&hid=${hid}&pair=testcode&scope=${encodeURIComponent(`family:${hid}`)}&k=${keyB64Url}`,
      { onBeforeLoad: seedOnboarded },
    );

    cy.location('hash').should('eq', '');
    cy.get('[data-testid="family-sync-modal"]').should('have.attr', 'open');
    cy.get('[data-testid="family-join-form"]').should('be.visible');
  });
});
