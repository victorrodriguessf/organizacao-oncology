// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { SignJWT } from 'jose';

const entrar = async (page: Page, login: string, senha = 'demo') => {
 await page.getByLabel('Login', { exact: true }).fill(login); await page.getByLabel('Senha', { exact: true }).fill(senha);
 await page.getByRole('button', { name: 'Acessar base de dados' }).click();
};
const sair = async (page: Page) => { await page.locator('.user-button').click(); await page.getByRole('menuitem', { name: 'Sair' }).click(); };

test('private pages and data require authentication', async ({ page, request }) => {
 for (const route of ['/api/dados', '/api/auth/me', '/api/copia']) expect((await request.get(route)).status()).toBe(401);
 expect((await request.post('/api/operacoes', { data: { op: 'salvarProfissional', args: [{}], revisao: 0 } })).status()).toBe(401);
 await page.goto('/profissionais'); await expect(page).toHaveURL('/login');
 await expect(page.getByRole('heading', { name: 'Base de dados.' })).toBeVisible();
 for (const route of ['/data/library.json', '/data-demo/banco.json', `/${process.env.E2E_DATA_DIR}/credenciais.json`, `/${process.env.E2E_DATA_DIR}/banco.json`]) {
  const text = await (await request.get(route)).text();
  expect(text).not.toContain('passwordHash'); expect(text).not.toContain('jwtSecret'); expect(text).not.toContain('"profissionais"');
 }
});

test('login error, password visibility, deep link, reload and logout from the user menu', async ({ page, context }) => {
 const request = context.request;
 await page.goto('/profissionais');
 await entrar(page, 'administrador', 'errada');
 await expect(page.getByRole('alert')).toContainText('Login ou senha incorretos');
 await page.getByRole('button', { name: 'Mostrar senha' }).click(); await expect(page.getByLabel('Senha', { exact: true })).toHaveAttribute('type', 'text');
 await page.getByLabel('Senha', { exact: true }).fill('demo'); await page.getByRole('button', { name: 'Acessar base de dados' }).click();
 await expect(page).toHaveURL('/profissionais'); await expect(page.getByRole('heading', { name: 'Profissionais da rede', exact: true })).toBeVisible();
 const cookie = (await context.cookies()).find(c => c.name === 'oncology_session')!;
 expect(cookie.httpOnly).toBe(true); expect(cookie.sameSite).toBe('Strict');
 expect(await page.evaluate(() => document.cookie)).not.toContain('oncology_session');
 await page.reload(); await expect(page.getByRole('heading', { name: 'Profissionais da rede', exact: true })).toBeVisible();
 expect((await request.get('/api/dados')).status()).toBe(200);
 await page.goto('/unidades/comn'); await expect(page.getByRole('heading', { name: 'COMN', exact: true })).toBeVisible();
 await sair(page); await expect(page).toHaveURL('/login');
 expect((await request.get('/api/dados')).status()).toBe(401);
 expect((await request.get('/api/dados', { headers: { Cookie: `oncology_session=${cookie.value}` } })).status()).toBe(401);
});

test('forged and expired JWTs are rejected; bad login payloads are refused', async ({ request }) => {
 expect((await request.post('/api/auth/login', { data: { username: 'ninguem', password: 'demo' } })).status()).toBe(401);
 expect((await request.post('/api/auth/login', { data: { username: [], password: {} } })).status()).toBe(400);
 expect((await request.post('/api/auth/login', { data: { username: 'administrador', password: 'demo' }, headers: { Origin: 'https://example.com' } })).status()).toBe(403);
 expect((await request.post('/api/auth/login', { form: { username: 'administrador', password: 'demo' } })).status()).toBe(415);
 const login = await request.post('/api/auth/login', { data: { username: 'administrador', password: 'demo' } }); expect(login.status()).toBe(200);
 const token = login.headers()['set-cookie'].split(';')[0].split('=')[1]; const [head, payload, signature] = token.split('.');
 const forged = `${head}.${payload}.${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;
 expect((await request.get('/api/dados', { headers: { Cookie: `oncology_session=${forged}` } })).status()).toBe(401);
 const credenciais = JSON.parse(await readFile(path.join(process.env.E2E_DATA_DIR!, 'credenciais.json'), 'utf8'));
 expect(JSON.stringify(credenciais)).not.toContain('"demo"');
 const expired = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject('administrador').setIssuer('organizacao-oncology').setAudience('oncology-web').setJti('expired-test').setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) - 60).sign(Buffer.from(credenciais.jwtSecret, 'hex'));
 expect((await request.get('/api/dados', { headers: { Cookie: `oncology_session=${expired}` } })).status()).toBe(401);
});

test('logout reaches other tabs', async ({ page, context }) => {
 await page.goto('/login'); await entrar(page, 'administrador');
 await expect(page.getByRole('heading', { name: /Pessoas que cuidam/ })).toBeVisible();
 const other = await context.newPage(); await other.goto('/'); await expect(other.getByRole('heading', { name: /Pessoas que cuidam/ })).toBeVisible();
 await sair(page); await expect(other).toHaveURL('/login');
});

test('password reset by the administrator forces a new password on the next login', async ({ page, playwright }) => {
 const admin = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:3100' });
 expect((await admin.post('/api/auth/login', { data: { username: 'administrador', password: 'demo' } })).status()).toBe(200);
 expect((await admin.post('/api/usuarios/recepcao-oncy/senha', { data: { senha: 'provisoria-123' } })).status()).toBe(204);
 expect((await admin.post('/api/usuarios/recepcao-oncy/senha', { data: { senha: 'curta' } })).status()).toBe(400);
 await admin.dispose();
 await page.goto('/login'); await entrar(page, 'recepcao-oncy', 'provisoria-123');
 const dialogo = page.getByRole('dialog'); await expect(dialogo).toContainText('Trocar minha senha');
 await dialogo.getByLabel('Senha atual').fill('provisoria-123'); await dialogo.getByLabel(/^Nova senha/).fill('nova-senha-456'); await dialogo.getByLabel('Confirmar nova senha').fill('nova-senha-456');
 await dialogo.getByRole('button', { name: 'Trocar senha' }).click();
 await expect(page.getByRole('status')).toContainText('Senha alterada');
 await sair(page); await entrar(page, 'recepcao-oncy', 'nova-senha-456');
 await expect(page).toHaveURL('/unidades/oncy'); await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('login is responsive and honors reduced motion', async ({ page }) => {
 await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/login');
 await expect(page.getByRole('heading', { name: 'Base de dados.' })).toBeVisible();
 expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.getByLabel('Login', { exact: true }).fill('comercial'); await page.getByLabel('Senha', { exact: true }).fill('demo'); await page.getByLabel('Senha', { exact: true }).press('Enter');
 await expect(page.getByRole('heading', { name: /Pessoas que cuidam/ })).toBeVisible();
});

test('repeated failed logins are rate limited', async ({ request }) => {
 let status = 0;
 for (let i = 0; i < 31; i++) {
  const response = await request.post('/api/auth/login', { data: { username: 'usuario-promater', password: 'invalida' } }); status = response.status();
  if (status === 429) { expect(Number(response.headers()['retry-after'])).toBeGreaterThan(0); break; }
  expect(status).toBe(401);
 }
 expect(status).toBe(429);
});
