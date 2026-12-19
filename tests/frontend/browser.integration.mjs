// Browser acceptance test. Run only against a disposable, synthetic LifeOS instance.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit, devices } from 'playwright';

const base = process.env.LIFEOS_TEST_URL;
const email = process.env.LIFEOS_TEST_EMAIL;
const password = process.env.LIFEOS_TEST_PASSWORD;
const token = process.env.LIFEOS_HEALTH_TOKEN;
if (!base || !email || !password || !token || !email.endsWith('@example.test')) {
    throw new Error('Use only a disposable example.test owner with an isolated test database.');
}

const targets = [
    ['desktop', chromium, { viewport: { width: 1440, height: 1000 } }],
    ['iphone', webkit, { ...devices['iPhone 15 Pro'], viewport: { width: 402, height: 874 }, screen: { width: 402, height: 874 } }],
];
await mkdir('qa-screenshots', { recursive: true });
for (const [name, engine, options] of targets) {
    const browser = await engine.launch();
    try {
        const page = await browser.newPage(options);
        page.setDefaultTimeout(20000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => { if (response.status() >= 500) errors.push(response.status() + ' ' + new URL(response.url()).pathname); });
        page.on('dialog', dialog => dialog.accept());
        const button = (label) => page.getByRole('button', { name: label, exact: true });
        const screenshot = async (label) => page.screenshot({ path: 'qa-screenshots/' + name + '-' + label + '.png', animations: 'disabled' });
        const layout = async (label) => {
            const dimensions = await page.evaluate(() => ({
                viewport: document.documentElement.clientWidth,
                content: document.documentElement.scrollWidth,
            }));
            if (dimensions.content > dimensions.viewport + 1) {
                await screenshot('overflow-' + label.replace(/[^a-z0-9]/gi, '-'));
                const offenders = await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter(el => {
                    const r = el.getBoundingClientRect();
                    return r.width > document.documentElement.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible';
                }).slice(0, 12).map(el => [el.tagName, String(el.className).slice(0, 160), Math.round(el.getBoundingClientRect().width)]));
                assert.fail(label + ': horizontal overflow ' + JSON.stringify({ ...dimensions, offenders }));
            }
        };
        const go = async (label, ar = false) => {
            if (name === 'iphone') await button(ar ? 'فتح القائمة' : 'Open menu').click();
            await page.getByRole('navigation').getByRole('button', { name: label, exact: true }).click();
            if (label !== 'Overview' && label !== 'نظرة عامة') await page.getByRole('heading', { name: label, exact: true }).waitFor();
            await layout(label);
        };
        await page.goto(base);
        assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'), '/manifest.webmanifest');
        assert.equal((await page.request.get(base + '/manifest.webmanifest')).status(), 200);
        assert.equal((await page.request.get(base + '/icons/lifeos-180.png')).status(), 200);
        await button('Switch to English').click();
        await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
        await layout('English login');
        if (name === 'iphone') {
            const bounds = await page.getByRole('heading', { name: 'Welcome back' }).boundingBox();
            assert.ok(bounds.y + bounds.height < 874, 'Mobile login should be visible without scrolling');
        }
        await screenshot('login');
        await page.getByLabel('Email', { exact: true }).fill(email);
        await page.getByLabel('Password', { exact: true }).fill(password);
        await button('Sign in').click();
        await page.getByRole('heading', { name: 'Hello, QA' }).waitFor();
        await page.getByRole('button', { name: 'Log activity', exact: true }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel(/Distance \(km\)/).fill('2.4');
        await dialog.getByLabel(/^Minutes/).fill('30');
        await dialog.getByRole('button', { name: 'Save', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        await page.getByText('Saved successfully', { exact: true }).waitFor();
        await go('Activity log');
        await page.getByText('2.40 km', { exact: true }).first().waitFor();
        await layout('activity with data');
        await screenshot('activities');
        await go('Body metrics');
        await button('Add Body measurement').click();
        await dialog.getByLabel(/Weight \(kg\)/).fill('70');
        await dialog.getByRole('button', { name: 'Save', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        await page.getByText('Saved successfully', { exact: true }).waitFor();
        await go('Goals');
        await button('Add Goal').click();
        await dialog.getByLabel(/Goal name/).fill('Synthetic QA goal');
        await dialog.getByLabel(/Activity minutes per week/).fill('150');
        await dialog.getByRole('button', { name: 'Save', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        await page.getByText('Synthetic QA goal', { exact: true }).first().waitFor();
        await layout('goals populated');
        await screenshot('goals');
        await go('Insights');
        await screenshot('insights');
        await go('Overview');
        await screenshot('overview');
        await go('Apple Health');
        await page.getByText('No imported records of this type', { exact: true }).waitFor();
        const sample = { sample_id: '12345678-1234-4321-9876-123456789abc', kind: 'weight', started_at: '2026-01-01T10:00:00Z', ended_at: '2026-01-01T10:00:00Z', value: 71 };
        const sync = await page.request.post(base + '/api/health/sync', { headers: { Authorization: 'Bearer ' + token }, data: { samples: [sample], deleted: [] } });
        assert.equal(sync.status(), 200, 'Native API synthetic sample upload');
        await button('Refresh').last().click();
        await button('Weight').click();
        await page.getByText('71.0 kg', { exact: true }).waitFor();
        const fixture = Buffer.from('<?xml version="1.0"?><HealthData><Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Synthetic QA" unit="kg" creationDate="2026-01-01 10:00:00 +0000" startDate="2026-01-01 10:00:00 +0000" endDate="2026-01-01 10:00:00 +0000" value="70"/></HealthData>');
        for (let i = 0; i < 2; i++) {
            await page.locator('input[type=file]').setInputFiles({ name: 'export.xml', mimeType: 'application/xml', buffer: fixture });
            await page.getByText('Import completed', { exact: true }).waitFor();
            await page.getByText('70.0 kg', { exact: true }).waitFor();
        }
        assert.equal(await page.getByText('70.0 kg', { exact: true }).count(), 1, 'Reimport must not duplicate XML rows');
        await layout('health populated');
        await screenshot('health');
        await button('Delete imported data').click();
        await page.getByText('No imported records of this type', { exact: true }).waitFor();
        await button('التبديل إلى العربية').click();
        await page.getByRole('heading', { name: 'صحة Apple', exact: true }).waitFor();
        assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
        await layout('Arabic health');
        assert.equal(await page.getByText('Saved successfully', { exact: true }).count(), 0, 'Notice must follow selected language');
        await screenshot('health-ar');
        await go('نظرة عامة', true);
        await screenshot('overview-ar');
        await page.reload();
        await page.getByRole('heading', { name: 'مرحبًا، QA' }).waitFor();
        assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
        await button('Switch to English').click();
        await go('Activity log');
        await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
        const confirmation = page.getByRole('alertdialog');
        // The button is scoped to the visible confirmation dialog.
        await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
        await page.getByText('Record deleted', { exact: true }).waitFor();
        for (const resource of ['Body metrics', 'Goals']) {
            await go(resource);
            await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
            await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
            await confirmation.waitFor({ state: 'hidden' });
            await page.getByRole('button', { name: 'Delete', exact: true }).waitFor({ state: 'hidden' });
        }
        if (name === 'iphone') {
            await page.setViewportSize({ width: 320, height: 680 });
            await layout('narrow portrait');
            await go('Overview');
            await layout('narrow overview');
            await button('Open menu').click();
            await layout('narrow navigation');
            await button('Sign out').click();
        } else {
            await button('Sign out').click();
        }
        await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
        assert.deepEqual(errors, [], name + ': unhandled browser or server errors');
        console.log('PASS:', name, 'login, CRUD creation/deletion, charts, health sync/import/purge, bilingual layout, reload, logout');
    } finally {
        await browser.close();
    }
}
