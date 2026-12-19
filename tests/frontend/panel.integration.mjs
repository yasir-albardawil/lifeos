// Run against an independently provisioned EMPTY, disposable LifeOS instance.
// Never run against personal records. The test creates and removes synthetic rows.
import assert from 'node:assert/strict';
import { PanelClient, PanelError } from '../../resources/js/lifeos/panel.ts';

const base = process.env.LIFEOS_TEST_URL;
const email = process.env.LIFEOS_TEST_EMAIL;
const password = process.env.LIFEOS_TEST_PASSWORD;
if (!base || !email || !password) throw new Error('Set test instance URL and disposable owner credentials.');
const cookies = new Map();
async function transport(path, init = {}) {
    const headers = new Headers(init.headers);
    headers.set('Cookie', [...cookies].map(([key, value]) => key + '=' + value).join('; '));
    const response = await fetch(new URL(path, base), { ...init, headers, redirect: 'manual' });
    for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(';')[0];
        const at = pair.indexOf('=');
        cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
        const next = new URL(response.headers.get('location'), base);
        assert.equal(next.origin, new URL(base).origin);
        return transport(next.pathname + next.search, {
            ...init,
            method: response.status === 307 || response.status === 308 ? init.method : 'GET',
            body: response.status === 307 || response.status === 308 ? init.body : undefined,
        });
    }
    return response;
}
const panel = new PanelClient(transport, () => decodeURIComponent(cookies.get('XSRF-TOKEN') || ''));
assert.equal(await panel.owner(), null);
await assert.rejects(panel.list('activities'), (error) => error instanceof PanelError && error.status === 401);
await assert.rejects(panel.signIn(email, 'incorrect-disposable-password'));
assert.equal((await panel.signIn(email, password)).email, email);
for (const resource of ['activities', 'body-measurements', 'goals']) {
    assert.equal((await panel.list(resource)).length, 0, 'Integration tests require an empty disposable database.');
}
const activity = {
    performed_on: '2026-12-19',
    activity_type: 'walk',
    distance_m: 2400,
    duration_s: 1800,
    active_calories: null,
    avg_heart_rate: 110,
    max_heart_rate: null,
    exertion: 2,
    notes: 'Synthetic integration test',
};
await assert.rejects(
    panel.save('activities', { ...activity, distance_m: 0 }),
    (error) => error instanceof PanelError && error.status === 422,
);
await panel.save('activities', activity);
const a = (await panel.list('activities')).find((row) => row.distance_km === '2.40');
assert.ok(a);
assert.equal((await panel.edit('activities', a.id)).notes, activity.notes);
const record = await panel.edit('activities', a.id);
await panel.save('activities', { ...activity, distance_m: 2500, version: record.version }, a.id);
assert.equal((await panel.edit('activities', a.id)).distance_m, 2500);
await panel.save('body-measurements', {
    measured_on: '2026-12-19',
    weight_kg: 82.1,
    waist_cm: null,
});
const measurement = (await panel.list('body-measurements')).find((row) => row.weight_kg === 82.1);
assert.ok(measurement);
await panel.save('body-measurements', { measured_on: '2026-12-19', weight_kg: 82.2, waist_cm: null }, measurement.id);
assert.equal((await panel.edit('body-measurements', measurement.id)).weight_kg, 82.2);
await panel.save('goals', {
    name: 'Synthetic test goal',
    target_minutes_per_week: 120,
    active: true,
});
const goal = (await panel.list('goals')).find((row) => row.name === 'Synthetic test goal');
assert.ok(goal);
await panel.save('goals', { name: 'Synthetic test goal', target_minutes_per_week: 150, active: true }, goal.id);
assert.equal((await panel.edit('goals', goal.id)).target_minutes_per_week, 150);
for (const [resource, id] of [
    ['activities', a.id],
    ['body-measurements', measurement.id],
    ['goals', goal.id],
]) {
    await panel.remove(resource, id);
    assert.ok(!(await panel.list(resource)).some((row) => row.id === id));
}
await panel.signOut();
assert.equal(await panel.owner(), null);
console.log('PASS: guest restrictions, login, validation, all three CRUD resources, logout');
