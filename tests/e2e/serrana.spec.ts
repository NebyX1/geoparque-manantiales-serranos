import { expect, test, type Page } from '@playwright/test';

async function mockReply(page: Page, wait?: Promise<void>) {
  const requests: unknown[] = [];
  await page.route('**/api/serrana/chat', async (route) => {
    requests.push(route.request().postDataJSON());
    await wait;
    const events = [
      { type: 'delta', text: 'Cerro Arequita permite observar un paredón de roca volcánica.' },
      {
        type: 'done',
        sources: [{ title: 'Ficha Cerro Arequita', url: '/lugares/cerro-arequita/' }],
      },
    ];
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body: events.map((event) => JSON.stringify(event)).join('\n') + '\n',
    });
  });
  return requests;
}

test('Serrana en la web contextualiza la consulta, muestra fuentes y devuelve el foco', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reply = Promise.withResolvers<void>();
  const requests = await mockReply(page, reply.promise);
  await page.goto('/lugares/cerro-arequita/');
  const trigger = page.locator('button[data-serrana-open][data-serrana-place-id="1"]').first();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Serrana', exact: true });
  await expect(dialog).toBeVisible();
  const question = dialog.getByRole('textbox', { name: 'Tu pregunta para Serrana' });
  await expect(question).toBeFocused();
  await expect(dialog.locator('[data-serrana-context-name]')).toContainText('Cerro Arequita');
  await question.fill('¿Qué tipo de roca puedo ver acá?');
  await dialog.getByRole('button', { name: 'Enviar', exact: true }).click();
  try {
    await expect(dialog.getByText('Consultando la guía del Geoparque')).toBeVisible();
    await expect(dialog.locator('.serrana-reading')).toBeVisible();
    await expect(dialog.locator('.serrana-reading-frame--page')).toHaveCSS(
      'animation-name',
      'none',
    );
    await expect(dialog.locator('.serrana-research-grid span').first()).toHaveCSS(
      'animation-name',
      'none',
    );
  } finally {
    reply.resolve();
  }
  await expect(
    dialog.getByText('Cerro Arequita permite observar un paredón de roca volcánica.'),
  ).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Ficha Cerro Arequita' })).toHaveAttribute(
    'href',
    '/lugares/cerro-arequita/',
  );
  await expect(dialog.locator('.serrana-research')).toHaveCount(0);
  await expect(dialog.locator('.serrana-reading')).toBeHidden();
  expect(requests).toEqual([
    { message: '¿Qué tipo de roca puedo ver acá?', history: [], context: { placeId: 1 } },
  ]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('la lectura animada de Serrana termina al detener la consulta o fallar la conexión', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() =>
    localStorage.setItem('manantiales-serranos:tamano-texto:v1', '200'),
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  let attempts = 0;
  await page.route('**/api/serrana/chat', (route) => {
    attempts += 1;
    if (attempts === 1) return; // Keep the first request pending until the user stops it.
    return route.fulfill({ status: 503, json: { error: 'Serrana no pudo conectarse.' } });
  });
  await page.goto('/lugares/cerro-arequita/');
  await expect(page.locator('html')).toHaveAttribute('data-text-size', '200');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.locator('#mobile-menu [data-serrana-open][data-serrana-place-id="1"]').click();
  const dialog = page.getByRole('dialog', { name: 'Serrana', exact: true });
  const question = dialog.getByRole('textbox', { name: 'Tu pregunta para Serrana' });
  const send = dialog.getByRole('button', { name: 'Enviar', exact: true });
  const reading = dialog.locator('.serrana-reading');
  const research = dialog.locator('.serrana-research');
  await question.fill('¿Qué rocas hay en Arequita?');
  await send.click();
  await expect.poll(() => attempts).toBe(1);
  await expect(reading).toBeVisible();
  await expect(research).toBeInViewport({ ratio: 0.98 });
  await expect(reading.locator('.serrana-reading-frame--page')).toHaveCSS(
    'animation-name',
    'serrana-turn-page',
  );
  await expect(research.locator('.serrana-research-grid span').first()).toHaveCSS(
    'animation-name',
    'serrana-search-tile',
  );
  await dialog.getByRole('button', { name: 'Detener' }).click();
  await expect(research).toHaveCount(0);
  await expect(reading).toBeHidden();
  await expect(question).toHaveValue('¿Qué rocas hay en Arequita?');
  await send.click();
  await expect(dialog.getByRole('alert')).toContainText('Serrana no pudo conectarse.');
  await expect(research).toHaveCount(0);
  await expect(reading).toBeHidden();
});

test('Serrana toma el contexto de la ficha en el recorrido 3D y deja volver a ella', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests = await mockReply(page);
  await page.goto('/experiencia/');
  await expect(page.locator('[data-experience]')).toHaveAttribute(
    'data-state',
    /^(ready|fallback)$/,
    { timeout: 30_000 },
  );
  const toggle = page.locator('#experience-places-toggle');
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) !== 'true')
    await toggle.click();
  await page.locator('button[data-place-travel="1"]').click();
  const card = page.locator('[data-holo-panel="1"]');
  const trigger = card.locator('button[data-serrana-place-id="1"]');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Serrana', exact: true });
  await expect(dialog.locator('[data-serrana-context-name]')).toHaveText('Cerro Arequita');
  const question = dialog.getByRole('textbox', { name: 'Tu pregunta para Serrana' });
  await question.fill('¿Cómo se formó?');
  await question.press('Enter');
  await expect(dialog.getByRole('link', { name: 'Ficha Cerro Arequita' })).toBeVisible();
  expect(requests).toEqual([{ message: '¿Cómo se formó?', history: [], context: { placeId: 1 } }]);
  await dialog.getByRole('button', { name: 'Cerrar Serrana' }).click();
  await expect(dialog).toBeHidden();
  await expect(card).toBeVisible();
  await expect(trigger).toBeFocused();
});
