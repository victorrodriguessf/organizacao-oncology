// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Fluxos de tela do guia por clínica, na instalação de demonstração.
import { test, expect, type Page } from '@playwright/test';

const entrar = async (page: Page, login: string, destino = '/') => {
 await page.goto(destino);
 await page.getByLabel('Login', { exact: true }).fill(login); await page.getByLabel('Senha', { exact: true }).fill('demo');
 await page.getByRole('button', { name: 'Acessar base de dados' }).click();
};
const semEstouro = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
const busca = (page: Page) => page.getByRole('searchbox', { name: /Buscar por médico/ }).or(page.getByLabel(/Buscar por médico/)).first();

test('home lists the units by organization with the authorship credit', async ({ page }) => {
 await entrar(page, 'administrador');
 await expect(page.getByRole('heading', { name: /Pessoas que cuidam/ })).toBeVisible();
 await expect(page.getByText('Victor Rodrigues').first()).toBeVisible();
 expect(await page.locator('.unit-tile').count()).toBeGreaterThanOrEqual(5);
 await page.locator('.unit-tile', { hasText: 'COMN' }).first().click();
 await expect(page).toHaveURL(/\/unidades\/comn$/);
 await expect(page.getByRole('heading', { name: 'COMN', exact: true })).toBeVisible();
});

test('search: tabs, exam panel, did-you-mean and the call bar', async ({ page }) => {
 await entrar(page, 'coordenador-comn', '/unidades/comn');
 await busca(page).fill('mamo');
 await expect(page).toHaveURL(/q=mamo/);
 await page.getByText('Mamografia Digital').first().click();
 await expect(page).toHaveURL(/exame=/);
 const painel = page.getByRole('dialog');
 await expect(painel).toContainText('Mamografia Digital');
 await page.keyboard.press('Escape');
 await expect(page).not.toHaveURL(/exame=/);
 await busca(page).fill('asefas');
 await page.getByRole('button', { name: /Você quis dizer “Assefaz”/ }).click();
 await expect(busca(page)).toHaveValue('Assefaz');
 await busca(page).fill('unimed interc');
 await page.getByText('Unimed Intercâmbio').first().click();
 const ligacao = page.getByRole('region', { name: 'Ligação atual' });
 await expect(ligacao).toContainText('Unimed Intercâmbio');
 await ligacao.getByRole('button', { name: 'Nova ligação' }).click();
 await expect(ligacao).toHaveCount(0);
});

test('professional record: copy, inline notes and undo', async ({ page, context }) => {
 await context.grantPermissions(['clipboard-read', 'clipboard-write']);
 await entrar(page, 'coordenador-comn', '/unidades/comn/especialidades');
 await page.getByText(/TERESA CRISTINA/i).first().click();
 await expect(page).toHaveURL(/\/unidades\/comn\/profissionais\//);
 await page.getByRole('button', { name: 'Copiar ficha' }).click();
 await expect(page.getByRole('status')).toContainText(/copiad/i);
 const painel = page.locator('.panel', { has: page.getByRole('heading', { name: 'Observações' }) });
 await painel.getByRole('button', { name: 'Editar' }).click();
 await painel.getByPlaceholder(/Encaixes, preferências/).fill('Nota de teste E2E');
 await painel.getByRole('button', { name: 'Salvar' }).click();
 await expect(page.getByText('Nota de teste E2E').first()).toBeVisible();
 await page.getByRole('button', { name: 'Desfazer' }).click();
 await expect(page.getByRole('status')).toContainText('Alteração desfeita');
});

test('create a professional from the Cadastrar menu', async ({ page }) => {
 await entrar(page, 'coordenador-comn', '/unidades/comn');
 await page.getByRole('button', { name: 'Cadastrar' }).click();
 await page.getByRole('menuitem', { name: 'Profissional' }).click();
 const d = page.getByRole('dialog');
 await d.getByLabel('Nome completo').fill('Dra. Teste Playwright');
 await d.getByLabel('Número do registro').fill(String(Date.now()).slice(-7));
 const uf = d.getByLabel('UF do registro'); if (await uf.evaluate(e => e.tagName) === 'SELECT') await uf.selectOption('RN'); else await uf.fill('RN');
 await d.getByRole('button', { name: 'Salvar cadastro' }).click();
 await expect(page.getByRole('status')).toContainText('Profissional cadastrado');
 await expect(page.getByText('Dra. Teste Playwright').first()).toBeVisible();
});

test('insurer page: kanban, general notes and clinical staff', async ({ page }) => {
 await entrar(page, 'coordenador-comn', '/unidades/comn/convenios');
 await page.getByText('Assefaz').first().click();
 await expect(page.getByRole('heading', { name: 'Redes cadastradas' })).toBeVisible();
 await expect(page.getByText('Unimed Intercâmbio').first()).toBeVisible();
 await page.getByRole('button', { name: 'Adicionar' }).click();
 await page.getByPlaceholder(/Biópsia: apenas autorização/).fill('Observação E2E');
 await page.locator('.add-note').getByRole('button', { name: 'Salvar' }).click();
 await expect(page.getByText('Observação E2E')).toBeVisible();
 await page.getByRole('tab', { name: 'Corpo clínico e exames' }).click();
 await expect(page.getByRole('heading', { name: 'Exames cobertos nesta rede' })).toBeVisible();
});

test('import pasted networks into an insurer', async ({ page }) => {
 await entrar(page, 'coordenador-comn', '/unidades/comn/importar');
 await expect(page.getByRole('heading', { name: 'Importar redes' })).toBeVisible();
 await page.getByRole('button', { name: /^Convênio:/ }).click();
 await page.getByRole('option', { name: /Amil/ }).first().click();
 await page.getByLabel('Dados da planilha').fill('Ouro\nPrata');
 await page.getByRole('button', { name: /^Importar 2 / }).click();
 await expect(page).toHaveURL(/\/convenios\//);
 await expect(page.getByText('Ouro').first()).toBeVisible();
 await expect(page.getByText('Prata').first()).toBeVisible();
});

test('reception goes straight to its unit and cannot edit', async ({ page }) => {
 await entrar(page, 'recepcao-comn');
 await expect(page).toHaveURL(/\/unidades\/comn$/);
 await expect(page.getByRole('button', { name: 'Cadastrar' })).toHaveCount(0);
 await expect(page.getByRole('navigation', { name: 'Conteúdo da unidade' }).getByText('Importar')).toHaveCount(0);
});

test('administrator manages users and units', async ({ page }) => {
 await entrar(page, 'administrador', '/usuarios');
 await expect(page.getByRole('heading', { name: 'Usuários', exact: true })).toBeVisible();
 await page.getByRole('button', { name: 'Usuário', exact: true }).click();
 const d = page.getByRole('dialog');
 await d.getByLabel('Nome', { exact: true }).fill('Recepção E2E');
 await d.getByLabel(/^Login/).fill('recepcao.e2e');
 await d.getByLabel('Senha inicial').fill('senha-forte-123');
 await d.locator('.check-pill', { hasText: 'COMN' }).first().click();
 await d.getByRole('button', { name: /^Salvar/ }).click();
 await expect(page.getByText('recepcao.e2e')).toBeVisible();

 await page.goto('/clinicas');
 await expect(page.getByRole('heading', { name: 'Gerenciar unidades' })).toBeVisible();
 await page.getByRole('button', { name: 'Editar' }).last().click();
 const c = page.getByRole('dialog');
 await expect(c).toContainText('Editar clínica');
 await c.getByLabel(/^CNPJ/).fill('12345678000190');
 await c.getByRole('button', { name: 'Salvar cadastro' }).click();
 await expect(c.getByLabel('Razão social')).toBeFocused(); // CNPJ sem razão social não passa
 await c.getByLabel('Razão social').fill('Clínica de Teste Ltda.');
 await c.getByRole('button', { name: 'Salvar cadastro' }).click();
 await expect(c).toHaveCount(0);
 await expect(page.getByText(/12\.345\.678\/0001-90|Clínica de Teste Ltda/).first()).toBeVisible();
});

test('main screens fit a phone', async ({ page }) => {
 await page.setViewportSize({ width: 390, height: 844 });
 await entrar(page, 'administrador');
 await expect(page.getByRole('heading', { name: /Pessoas que cuidam/ })).toBeVisible(); await semEstouro(page);
 for (const rota of ['/unidades/comn', '/unidades/comn/especialidades', '/unidades/comn/convenios', '/unidades/comn/exames', '/clinicas', '/usuarios']) {
  await page.goto(rota); await page.waitForLoadState('networkidle'); await semEstouro(page);
 }
});
