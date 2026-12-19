import assert from 'node:assert/strict';
import test from 'node:test';
import { datesInRange, pace, seconds, summary } from '../../resources/js/lifeos/metrics.ts';

test('pace and duration correctly handle minute boundaries', () => {
    assert.equal(pace(719.8), '12:00');
    assert.equal(pace(null), '—');
    assert.equal(seconds('60:02'), 3602);
});
test('activity and heart-rate averages are weighted, without inventing missing readings', () => {
    const today = new Date(2026, 11, 19, 12);
    const rows = [
        {
            id: 1,
            performed_on: '2026-12-19',
            activity_type: 'walk',
            distance_km: '2.00',
            duration: '20:00',
            avg_heart_rate: 100,
        },
        {
            id: 2,
            performed_on: '2026-12-18',
            activity_type: 'walk',
            distance_km: '3.00',
            duration: '40:00',
            avg_heart_rate: 130,
        },
        {
            id: 3,
            performed_on: '2026-12-17',
            activity_type: 'cycle',
            distance_km: '10.00',
            duration: '30:00',
            avg_heart_rate: null,
        },
        {
            id: 4,
            performed_on: '2026-12-01',
            activity_type: 'walk',
            distance_km: '10.00',
            duration: '90:00',
            avg_heart_rate: null,
        },
    ];
    const result = summary(rows, [], [{ id: 1, active: true, target_minutes_per_week: 120 }], 7, today);
    assert.equal(result.distance, 15);
    assert.equal(result.duration, 5400);
    assert.equal(result.walkPace, 720);
    assert.equal(result.walkSpeed, 5);
    assert.equal(result.heartRate, 120);
    assert.equal(result.weeklyMinutes, 90);
    assert.equal(result.latestWeight, null);
    assert.deepEqual(datesInRange(2, today), ['2026-12-18', '2026-12-19']);
    assert.equal(summary([], [], [], 7, today).heartRate, null);
});
