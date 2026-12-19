import { useEffect, useState } from 'react';
import type { Translate } from './RecordEditor';
import { Card, primary, secondary } from './ui';

type Sample = {
    sample_id: string;
    kind: string;
    started_at: string;
    ended_at: string;
    value?: number;
    activity?: string;
    duration_s?: number;
    distance_m?: number;
    calories?: number;
    avg_bpm?: number;
};
type Stored = { source: 'healthkit' | 'export'; sample_id: string; kind: string; started_at: string; payload: string };

function csrf() {
    const cookie = document.cookie.split('; ').find((v) => v.startsWith('XSRF-TOKEN='));
    return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : '';
}

async function request(path: string, method = 'GET', body?: unknown) {
    const response = await fetch(path, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf() },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok || response.redirected) throw new Error('Health request failed');
    return response.json();
}

async function exportId(fields: unknown) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(fields))));
    const hex = Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

// Export XML has no stable HealthKit UUID. Keep its records separate from native sync.
async function parseExport(file: File): Promise<Sample[]> {
    if (file.size > 50 * 1024 * 1024) throw new Error('Large export');
    const raw = await file.text();
    // Remove the standard embedded DTD without expanding external entities.
    const xml = new DOMParser().parseFromString(raw.replace(/<!DOCTYPE\s+HealthData\s*\[[\s\S]*?\]>/, ''), 'application/xml');
    if (xml.querySelector('parsererror') || xml.documentElement.tagName !== 'HealthData' || xml.doctype)
        throw new Error('Invalid export');
    const result: Sample[] = [];
    const toDate = (v: string | null) => new Date((v || '').replace(' ', 'T').replace(' ', '')).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const records = Array.from(xml.documentElement.children);
    for (const node of records) {
        const type = node.getAttribute('type');
        const category = ({
            HKQuantityTypeIdentifierBodyMass: 'weight',
            HKQuantityTypeIdentifierHeartRate: 'heart_rate',
            HKQuantityTypeIdentifierRestingHeartRate: 'resting_heart_rate',
        } as Record<string, string>)[type || ''];
        if (node.tagName !== 'Workout' && (node.tagName !== 'Record' || !category)) continue;
        const started_at = toDate(node.getAttribute('startDate'));
        const ended_at = toDate(node.getAttribute('endDate'));
        const sample: Sample = { sample_id: '', kind: category || 'workout', started_at, ended_at };
        if (node.tagName === 'Workout') {
            const activity = node.getAttribute('workoutActivityType');
            sample.activity = activity === 'HKWorkoutActivityTypeWalking' ? 'walk' : activity === 'HKWorkoutActivityTypeRunning' ? 'run' : activity === 'HKWorkoutActivityTypeCycling' ? 'cycle' : 'other';
            const duration = Number(node.getAttribute('duration'));
            sample.duration_s = duration * (node.getAttribute('durationUnit') === 'min' ? 60 : 1);
            const distance = node.getAttribute('totalDistance');
            const unit = node.getAttribute('totalDistanceUnit');
            if (distance !== null && (unit === 'km' || unit === 'mi' || unit === 'm'))
                sample.distance_m = Number(distance) * (unit === 'km' ? 1000 : unit === 'mi' ? 1609.344 : 1);
            if (node.getAttribute('totalEnergyBurnedUnit') === 'kcal')
                sample.calories = Number(node.getAttribute('totalEnergyBurned'));
            for (const statistic of Array.from(node.children)) {
                if (statistic.tagName !== 'WorkoutStatistics') continue;
                const id = statistic.getAttribute('type');
                const u = statistic.getAttribute('unit');
                const sum = statistic.getAttribute('sum');
                const average = statistic.getAttribute('average');
                if (sum !== null && id === 'HKQuantityTypeIdentifierDistanceWalkingRunning' && ['km', 'mi', 'm'].includes(u || ''))
                    sample.distance_m = Number(sum) * (u === 'km' ? 1000 : u === 'mi' ? 1609.344 : 1);
                if (sum !== null && id === 'HKQuantityTypeIdentifierActiveEnergyBurned' && u === 'kcal') sample.calories = Number(sum);
                if (average !== null && id === 'HKQuantityTypeIdentifierHeartRate' && u === 'count/min') sample.avg_bpm = Number(average);
            }
        } else {
            const unit = node.getAttribute('unit');
            if (category === 'weight' && unit !== 'kg' && unit !== 'lb') continue;
            if (category !== 'weight' && unit !== 'count/min') continue;
            sample.value = Number(node.getAttribute('value')) * (unit === 'lb' ? 0.45359237 : 1);
        }
        if (Object.values(sample).some((v) => typeof v === 'number' && !Number.isFinite(v))) continue;
        sample.sample_id = await exportId([sample, node.getAttribute('sourceName'), node.getAttribute('creationDate')]);
        result.push(sample);
    }
    return result;
}

export function Health({ t }: { t: Translate }) {
    const [rows, setRows] = useState<Stored[]>([]);
    const [source, setSource] = useState<'healthkit' | 'export'>('healthkit');
    const [kind, setKind] = useState('workout');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const [ready, setReady] = useState(false);
    const [imported, setImported] = useState(false);
    async function load() {
        setBusy(true);
        setError(false);
        try {
            setRows((await request('/health/samples')).samples);
            setReady(true);
        } catch { setError(true); }
        finally { setBusy(false); }
    }
    useEffect(() => { void load(); }, []);
    async function upload(file: File) {
        setBusy(true); setError(false); setImported(false);
        try {
            const samples = await parseExport(file);
            if (!samples.length) throw new Error('No supported records');
            if (!window.confirm(t('رفع السجلات المحددة إلى خادم LifeOS الخاص بك؟', 'Upload the supported records to your private LifeOS server?') + ' (' + samples.length + ')')) return;
            for (let i = 0; i < samples.length; i += 200)
                await request('/health/import', 'POST', { samples: samples.slice(i, i + 200), deleted: [] });
            setSource('export');
            setImported(true);
            await load();
        } catch { setError(true); }
        finally { setBusy(false); }
    }
    async function purge() {
        if (!window.confirm(t('أوقف المزامنة وألغِ الرمز أولاً. حذف كل السجلات المستوردة من LifeOS؟', 'Disconnect and revoke the token first. Delete all imported records from LifeOS?'))) return;
        setBusy(true); setError(false); setImported(false);
        try { await request('/health/samples', 'DELETE'); await load(); }
        catch { setError(true); }
        finally { setBusy(false); }
    }
    const kinds = [
        ['workout', t('التمارين', 'Workouts')],
        ['weight', t('الوزن', 'Weight')],
        ['heart_rate', t('نبض القلب', 'Heart rate')],
        ['resting_heart_rate', t('نبض الراحة', 'Resting heart rate')],
    ];
    const samples = rows.filter((row) => row.source === source && row.kind === kind).map((row) => JSON.parse(row.payload) as Sample);
    return (
        <div className="space-y-4">
            <Card>
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-bold">{t('ربط صحة Apple', 'Apple Health integration')}</h2>
                        <p className="mt-2 text-sm text-[#718076]">{t('زامن من تطبيق LifeOS Health على الآيفون أو استورد ملف الصحة مجانًا', 'Sync via the LifeOS Health iPhone app or import an Apple Health export for free.')}</p>
                    </div>
                    <button onClick={load} disabled={busy} className={secondary}>{t('تحديث', 'Refresh')}</button>
                </div>
                <div className="mt-5 flex flex-wrap gap-3">
                    <label className={primary + (busy ? ' pointer-events-none opacity-50' : ' cursor-pointer')}>
                        {t('استيراد export.xml', 'Import export.xml')}
                        <input type="file" accept=".xml" className="sr-only" disabled={busy} onChange={(event) => {
                            const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file);
                        }} />
                    </label>
                    <button className={secondary} onClick={purge} disabled={busy}>{t('حذف البيانات المستوردة', 'Delete imported data')}</button>
                </div>
                <p className="mt-3 text-xs text-[#718076]">{t('البيانات المستوردة منفصلة عن سجلاتك اليدوية لتجنب احتساب النشاط مرتين؛ يقرأ التطبيق آخر 100 سجل لكل نوع ومصدر', 'Imported data stays separate from manual logs to avoid double counting. The view shows up to 100 recent records per type and source.')}</p>
                {busy && <p role="status" className="mt-3 text-sm">{t('جارٍ العمل…', 'Working…')}</p>}
                {error && <p role="alert" className="mt-3 text-sm text-red-700">{t('تعذر إكمال العملية. تحقق من الجلسة والملف؛ يمكنك إعادة المحاولة دون تكرار السجلات', 'Unable to complete the request. Check your session and file; retries do not duplicate identical records.')}</p>}
                {imported && <p role="status" className="mt-3 text-sm">{t('تم الاستيراد', 'Import completed')}</p>}
            </Card>
            <Card>
                <div className="flex flex-wrap gap-2">
                    {(['healthkit', 'export'] as const).map((s) => <button key={s} onClick={() => setSource(s)} className={source === s ? primary : secondary}>{s === 'healthkit' ? t('المزامنة المباشرة', 'Native sync') : t('ملف الصحة', 'Health export')}</button>)}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                    {kinds.map(([key, label]) => <button key={key} onClick={() => setKind(key)} className={kind === key ? primary : secondary}>{label}</button>)}
                </div>
                <div className="mt-4 divide-y divide-[#edf0ea]">
                    {ready && samples.length === 0 && <p className="py-10 text-center text-sm text-[#718076]">{t('لا توجد سجلات مستوردة لهذا النوع', 'No imported records of this type')}</p>}
                    {samples.map((sample) => (
                        <div key={sample.sample_id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                            <span className="text-[#718076]">{new Date(sample.started_at).toLocaleString()}</span>
                            <span className="font-semibold" dir="ltr">{kind === 'workout'
                                ? [({ walk: t('مشي', 'Walk'), run: t('جري', 'Run'), cycle: t('دراجة', 'Cycle'), other: t('أخرى', 'Other') })[sample.activity || 'other'], sample.duration_s == null ? null : (sample.duration_s / 60).toFixed(1) + ' min', sample.distance_m == null ? null : (sample.distance_m / 1000).toFixed(2) + ' km', sample.avg_bpm == null ? null : Math.round(sample.avg_bpm) + ' bpm'].filter(Boolean).join(' · ')
                                : sample.value?.toFixed(1) + (kind === 'weight' ? ' kg' : ' bpm')}</span>
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
}
