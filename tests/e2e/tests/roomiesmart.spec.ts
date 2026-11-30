import { expect, test } from '@playwright/test';

const VALID_PASSWORD = 'Roomie@2026!';

test.describe('RoomieSmart E2E Critical Flows', () => {
  test('1. Carga de la pantalla de login sin errores criticos de consola', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await expect(page.locator('#login-email')).toBeVisible();
    await expect(page.locator('#login-password')).toBeVisible();

    expect(pageErrors, `Errores no controlados en pagina: ${pageErrors.join('; ')}`).toEqual([]);
    expect(consoleErrors, `Errores en consola: ${consoleErrors.join('; ')}`).toEqual([]);
  });

  test('2. Propietario se registra, inicia sesion, accede al catalogo y publica propiedad', async ({
    page,
  }) => {
    const runId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const landlordEmail = `landlord.e2e.${runId}@roomiesmart.test`;
    const propertyTitle = `Loft E2E ${runId}`;

    await page.goto('/login');
    await page.getByRole('button', { name: 'Crear cuenta nueva' }).click();
    await expect(page).toHaveURL(/\/register$/);

    await page.locator('#register-fullname').fill('Ana Propietaria E2E');
    await page.locator('#register-email').fill(landlordEmail);
    await page.locator('#register-password').fill(VALID_PASSWORD);
    await page.getByRole('button', { name: /Propietario/i }).click();
    await page.getByRole('button', { name: 'Crear cuenta' }).click();

    await expect(
      page.getByText('¡Registro exitoso! Tu cuenta ha sido creada correctamente')
    ).toBeVisible();

    await page.getByRole('button', { name: 'Ir al inicio de sesión' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.locator('#login-email').fill(landlordEmail);
    await page.locator('#login-password').fill(VALID_PASSWORD);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(landlordEmail)).toBeVisible();
    await expect(page.getByText('Propietario', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Publicar propiedad' }).first().click();

    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('heading', { name: 'Publicar nueva propiedad' })).toBeVisible();

    await modal.getByPlaceholder('Apartaestudio moderno en Chapinero').fill(propertyTitle);
    await modal
      .getByPlaceholder('Amoblado, buena iluminación natural, servicios incluidos...')
      .fill('Publicado desde prueba E2E con Playwright');
    await modal.getByPlaceholder('1200').fill('1150');
    await modal.getByPlaceholder('Bogotá').fill('Bogotá');
    await modal.getByPlaceholder('Calle 53 #7-20').fill('Calle 80 #10-20');
    await modal.getByRole('button', { name: 'Publicar propiedad' }).click();

    await expect(modal).toBeHidden();
    await expect(page.getByRole('heading', { name: propertyTitle })).toBeVisible();
  });

  test('3. Inquilino inicia sesion y la UI bloquea publicar/editar/eliminar propiedades (RBAC)', async ({
    page,
    request,
  }) => {
    const runId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const tenantEmail = `tenant.e2e.${runId}@roomiesmart.test`;

    const registerResponse = await request.post('/api/v1/auth/register', {
      data: {
        email: tenantEmail,
        password: VALID_PASSWORD,
        fullName: 'Carlos Inquilino E2E',
        role: 'TENANT',
      },
    });
    expect(registerResponse.status()).toBe(201);

    await page.goto('/login');
    await page.locator('#login-email').fill(tenantEmail);
    await page.locator('#login-password').fill(VALID_PASSWORD);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(tenantEmail)).toBeVisible();
    await expect(page.getByText('Inquilino', { exact: true })).toBeVisible();
    await expect(
      page.getByText(
        'Explora propiedades verificadas en tiempo real y filtra por ciudad o presupuesto.'
      )
    ).toBeVisible();

    await expect(page.getByRole('button', { name: /Publicar propiedad/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Editar$/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Eliminar$/i })).toHaveCount(0);
  });
});
