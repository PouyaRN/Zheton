describe('Safari iOS PWA Readiness & Viewport Hygiene', () => {
  it('exposes apple-touch-icon, unlocked viewport-fit=cover, and 16px+ form inputs', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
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
      },
    });

    cy.get('link[rel="apple-touch-icon"]')
      .should('exist')
      .and('have.attr', 'href', './icon-192.png');

    cy.get('meta[name="viewport"]')
      .should('have.attr', 'content')
      .and('include', 'viewport-fit=cover')
      .and('not.include', 'user-scalable=no');

    cy.get('[data-testid="backup-modal-button"]').click();
    cy.get('[data-testid="backup-passphrase-input"]')
      .should('be.visible')
      .then(($el) => {
        const fontSize = parseFloat(winComputedFontSize($el[0]));
        expect(fontSize).to.be.at.least(16);
      });
  });
});

function winComputedFontSize(el: HTMLElement): string {
  return el.ownerDocument.defaultView?.getComputedStyle(el).fontSize ?? '0px';
}
