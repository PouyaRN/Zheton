describe('Phase 4: Local App Lock, Privacy Curtain, Print Report & XLSX/ICS Exports', () => {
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

  it('enables PIN lock, unmounts financial UI behind LockScreen on reload, and unlocks with valid PIN', () => {
    cy.visit('/', { onBeforeLoad: seedOnboarded });

    cy.get('[data-testid="security-export-button"]').click();
    cy.get('[data-testid="security-export-modal"]').should('have.attr', 'open');

    cy.get('[data-testid="lock-pin-input"]').type('1234');
    cy.get('[data-testid="lock-pin-confirm-input"]').type('1234');
    cy.get('[data-testid="lock-enable-button"]').click();
    cy.contains('قفل محلی برنامه فعال است').should('be.visible');

    cy.reload();
    cy.get('[data-testid="app-lock-screen"]').should('be.visible');
    cy.get('[data-testid="family-sync-button"]').should('not.exist');

    cy.get('[data-testid="app-lock-pin-input"]').type('0000');
    cy.get('[data-testid="app-lock-submit"]').click();
    cy.get('[data-testid="app-lock-error"]').should('be.visible');

    cy.get('[data-testid="app-lock-pin-input"]').type('1234');
    cy.get('[data-testid="app-lock-submit"]').click();
    cy.get('[data-testid="app-lock-screen"]').should('not.exist');
    cy.get('[data-testid="security-export-button"]').should('exist');
  });

  it('triggers RTL print portal, prepares XLSX workbook, and reports empty .ics commitments cleanly', () => {
    cy.visit('/', { onBeforeLoad: seedOnboarded });
    cy.window().then((win) => {
      cy.stub(win, 'print').as('print');
    });

    cy.get('[data-testid="security-export-button"]').click();
    cy.get('[data-testid="tab-export-reports"]').click();

    cy.get('[data-testid="export-print-button"]').click();
    cy.get('@print').should('have.been.calledOnce');
    cy.get('.print-report').should('exist');

    cy.get('[data-testid="export-xlsx-prepare-button"]').click();
    cy.get('[data-testid="export-deliver-button"]', { timeout: 10000 }).should('be.visible');

    cy.get('[data-testid="export-ics-button"]').click();
    cy.get('[data-testid="security-export-error"]').should('be.visible');
  });
});
