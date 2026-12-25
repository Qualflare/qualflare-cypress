// Run on its own by the integration test (`--config specPattern=...`): every
// planted value below must be absent from the report.
const PASSWORD = 'Planted-Passw0rd!';
const TOKEN = 'planted-token-93af';

describe('entered values', () => {
  beforeEach(() => {
    cy.visit(`cypress/secrets/form.html?token=${TOKEN}`);
  });

  it('types, stores and asserts secrets', () => {
    cy.get('#password').type(PASSWORD);
    cy.get('#password').should('have.value', PASSWORD);
    cy.get('#password').invoke('val', PASSWORD);
    cy.wrap(PASSWORD).should('not.be.empty');
    cy.setCookie('session', TOKEN);
    cy.getCookie('session').its('value').should('eq', TOKEN);
  });

  it('fails an assertion on a typed value', () => {
    cy.get('#password').type(PASSWORD);
    cy.get('#password', { timeout: 100 }).should('have.value', `${TOKEN}-other`);
  });

  it('fails a request that carries secrets', () => {
    cy.request({
      method: 'POST',
      url: 'http://127.0.0.1:1/login',
      headers: { authorization: `Bearer ${TOKEN}` },
      body: { password: PASSWORD },
    });
  });

  it('repeats values that were entered with options', () => {
    cy.get('#password').type('PlantForce123', { force: true });
    cy.get('#plan').select('PlantSelect9', { force: true });
    cy.setCookie('session', 'PlantCookie77', { domain: 'localhost' });
    cy.wrap(null).then(() => {
      throw new Error('login rejected for PlantForce123, PlantSelect9 and PlantCookie77');
    });
  });
});
