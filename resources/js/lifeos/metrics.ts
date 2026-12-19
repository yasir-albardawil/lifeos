import type { Activity, Goal, Measurement } from './panel';

export function localDate(date = new Date()) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
    ].join('-');
}
export function datesInRange(days: number, now = new Date()) {
    return Array.from({ length: days }, (_, index) => {
        const date = new Date(now);
        date.setDate(date.getDate() - (days - 1 - index));
        return localDate(date);
    });
}
export function seconds(duration: string) {
    const parts = duration.split(':').map(Number);
    return parts.reduce((sum, value) => sum * 60 + value, 0);
}
export function pace(value: number | null) {
    if (value === null || !Number.isFinite(value)) return '—';
    const rounded = Math.round(value);
    return Math.floor(rounded / 60) + ':' + String(rounded % 60).padStart(2, '0');
}
export function summary(
    activities: Activity[],
    measurements: Measurement[],
    goals: Goal[],
    days = 7,
    now = new Date(),
) {
    const dates = datesInRange(days, now);
    const recent = activities.filter((a) => a.performed_on >= dates[0] && a.performed_on <= dates[dates.length - 1]);
    const weeklyDates = datesInRange(7, now);
    const weekly = activities.filter((a) => a.performed_on >= weeklyDates[0] && a.performed_on <= weeklyDates[6]);
    const walks = recent.filter((a) => a.activity_type === 'walk');
    const distance = recent.reduce((sum, a) => sum + Number(a.distance_km), 0);
    const duration = recent.reduce((sum, a) => sum + seconds(a.duration), 0);
    const walkDistance = walks.reduce((sum, a) => sum + Number(a.distance_km), 0);
    const walkSeconds = walks.reduce((sum, a) => sum + seconds(a.duration), 0);
    const heart = walks.filter((a) => a.avg_heart_rate !== null && seconds(a.duration) > 0);
    const heartDuration = heart.reduce((sum, a) => sum + seconds(a.duration), 0);
    const weight = [...measurements]
        .filter((m) => m.measured_on <= dates[dates.length - 1])
        .sort((a, b) => a.measured_on.localeCompare(b.measured_on) || a.id - b.id);
    const target = [...goals].filter((g) => g.active).sort((a, b) => b.id - a.id)[0];
    const weeklyMinutes = weekly.reduce((sum, a) => sum + seconds(a.duration) / 60, 0);
    return {
        dates,
        recent,
        distance,
        duration,
        walkPace: walkDistance > 0 ? walkSeconds / walkDistance : null,
        walkSpeed: walkSeconds > 0 ? (walkDistance * 3600) / walkSeconds : null,
        heartRate: heartDuration
            ? heart.reduce((sum, a) => sum + Number(a.avg_heart_rate) * seconds(a.duration), 0) / heartDuration
            : null,
        weight,
        latestWeight: weight.at(-1)?.weight_kg ?? null,
        target,
        weeklyMinutes,
        dailyMinutes: dates.map((date) =>
            recent.filter((a) => a.performed_on === date).reduce((sum, a) => sum + seconds(a.duration) / 60, 0),
        ),
    };
}
