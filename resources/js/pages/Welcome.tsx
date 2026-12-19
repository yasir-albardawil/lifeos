import { Head } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { panel, PanelError } from '../lifeos/panel';
import type { Activity, Goal, Measurement, Owner, Resource } from '../lifeos/panel';
import { localDate, pace, summary } from '../lifeos/metrics';
import { RecordEditor, resourceTitle } from '../lifeos/RecordEditor';
import type { Translate } from '../lifeos/RecordEditor';
import { Brand, Card, Icon, input, primary, secondary } from '../lifeos/ui';
import type { IconName } from '../lifeos/ui';
import { Health } from '../lifeos/Health';
import { useLocale } from '../lifeos/useLocale';

type Tab = 'overview' | 'activities' | 'body-measurements' | 'goals' | 'insights' | 'health';
type Data = { activities: Activity[]; measurements: Measurement[]; goals: Goal[] };
const empty: Data = { activities: [], measurements: [], goals: [] };
const format = (n: number | null, digits = 1) =>
    n === null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: digits });
const dateFmt = (date: string, ar: boolean) =>
    new Date(date + 'T12:00:00').toLocaleDateString(ar ? 'ar-SA-u-ca-gregory' : 'en-GB', {
        month: 'short',
        day: 'numeric',
    });
const typeLabel = (activity: string, t: Translate) =>
    ({ walk: t('المشي', 'Walking'), run: t('الجري', 'Running'), cycle: t('الدراجة', 'Cycling') })[activity] || activity;
const nav: { tab: Tab; icon: IconName; ar: string; en: string }[] = [
    { tab: 'overview', icon: 'home', ar: 'نظرة عامة', en: 'Overview' },
    { tab: 'activities', icon: 'walk', ar: 'النشاط البدني', en: 'Activity log' },
    { tab: 'body-measurements', icon: 'weight', ar: 'قياسات الجسم', en: 'Body metrics' },
    { tab: 'goals', icon: 'goal', ar: 'الأهداف', en: 'Goals' },
    { tab: 'health', icon: 'heart', ar: 'صحة Apple', en: 'Apple Health' },
    { tab: 'insights', icon: 'activity', ar: 'التحليلات', en: 'Insights' },
];
function Language({ ar, toggle }: { ar: boolean; toggle: () => void }) {
    return (
        <button
            type="button"
            onClick={toggle}
            className={secondary}
            lang={ar ? 'en' : 'ar'}
            aria-label={ar ? 'Switch to English' : 'التبديل إلى العربية'}
        >
            {ar ? 'English' : 'العربية'}
        </button>
    );
}
function Login({
    t,
    ar,
    toggle,
    onLogin,
    initialError,
}: {
    t: Translate;
    ar: boolean;
    toggle: () => void;
    onLogin: (owner: Owner) => void;
    initialError: string;
}) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(initialError);
    async function submit(e: FormEvent) {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
            onLogin(await panel.signIn(email, password));
        } catch (e) {
            setError(e instanceof Error ? e.message : t('تعذر تسجيل الدخول', 'Unable to sign in'));
        } finally {
            setBusy(false);
        }
    }
    return (
        <main dir={ar ? 'rtl' : 'ltr'} className="min-h-screen bg-[#f5f7f2] text-[#1e3527]">
            <header className="mx-auto flex max-w-[1280px] items-center justify-between px-6 py-7">
                <Brand />
                <Language ar={ar} toggle={toggle} />
            </header>
            <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch gap-6 px-6 pb-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <section className="relative hidden min-h-[650px] flex-col justify-between overflow-hidden rounded-[32px] bg-[#1b3b2c] p-8 text-white md:p-12 lg:flex">
                    <div className="pointer-events-none absolute -end-36 -top-28 size-[520px] rounded-full border-[72px] border-[#c9ed91]/10"></div>
                    <div className="pointer-events-none absolute -bottom-44 -start-40 size-[520px] rounded-full border-[100px] border-[#bbeb81]/10"></div>
                    <div className="relative flex size-16 items-center justify-center rounded-[22px] bg-[#d7f99c] text-[#1e3d2b]">
                        <Icon name="activity" className="size-9" />
                    </div>
                    <div className="relative max-w-xl py-9">
                        <h1 className="text-4xl font-bold leading-[1.18] tracking-tight md:text-6xl">
                            {t('صحتك تبدأ بخطوة', 'Every step starts here.')}
                            <span className="block text-[#d5f79c]">
                                {t('واجعلها عادة مدى الحياة', 'Make it a lifelong habit.')}
                            </span>
                        </h1>
                        <p className="mt-7 max-w-md text-lg leading-relaxed text-[#c2d5bd]">
                            {t(
                                'سجّل نشاطك، تابع تغيّر وزنك، وافهم تقدمك مع الوقت في مساحة خاصة بك',
                                'Log your activity, follow your weight and understand your progress over time, in a space that is yours.',
                            )}
                        </p>
                    </div>
                    <div className="relative grid gap-3 sm:grid-cols-3">
                        {[
                            ['walk', t('النشاط', 'Activity')],
                            ['heart', t('مؤشرات القلب', 'Heart rate')],
                            ['goal', t('الأهداف', 'Goals')],
                        ].map(([icon, label]) => (
                            <div
                                className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 p-4"
                                key={label}
                            >
                                <Icon name={icon as IconName} className="size-5 text-[#d2f2a8]" />
                                <span className="text-sm font-medium">{label}</span>
                            </div>
                        ))}
                    </div>
                </section>
                <section className="flex items-center justify-center rounded-[32px] border border-[#e1e7dc] bg-white p-7 sm:p-12">
                    <div className="w-full max-w-sm">
                        <div className="flex size-12 items-center justify-center rounded-2xl bg-[#edf4e7] text-[#3d6944]">
                            <Icon name="lock" />
                        </div>
                        <h2 className="mt-6 text-3xl font-bold">{t('أهلًا بعودتك', 'Welcome back')}</h2>
                        <p className="mt-2 text-sm leading-6 text-[#708074]">
                            {t('سجّل الدخول إلى حسابك الخاص', 'Sign in to your personal workspace.')}
                        </p>
                        <form className="mt-8 flex flex-col gap-5" onSubmit={submit}>
                            {error && (
                                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                                    {error}
                                </p>
                            )}
                            <label className="flex flex-col gap-2 text-sm font-semibold">
                                {t('البريد الإلكتروني', 'Email')}
                                <input
                                    className={input}
                                    dir="ltr"
                                    type="email"
                                    autoComplete="username"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                />
                            </label>
                            <label className="flex flex-col gap-2 text-sm font-semibold">
                                {t('كلمة المرور', 'Password')}
                                <input
                                    className={input}
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </label>
                            <button className={primary + ' !min-h-13 mt-2'} disabled={busy}>
                                {busy ? t('جاري الدخول…', 'Signing in…') : t('تسجيل الدخول', 'Sign in')}
                                <Icon name="arrow" className={'size-4 ' + (ar ? 'rotate-180' : '')} />
                            </button>
                        </form>
                        <p className="mt-7 flex items-center gap-2 text-xs text-[#718076]">
                            <Icon name="lock" className="size-4" />
                            {t('للمالك فقط · لا يوجد تسجيل حسابات عامة', 'Owner only · no public registration')}
                        </p>
                    </div>
                </section>
            </div>
        </main>
    );
}
function Metric({
    label,
    value,
    unit,
    detail,
    icon,
}: {
    label: string;
    value: string;
    unit: string;
    detail: string;
    icon: IconName;
}) {
    return (
        <Card>
            <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-[#6c7c70]">{label}</p>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-[#eef4e8] text-[#52744d]">
                    <Icon name={icon} />
                </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2" dir="ltr">
                <span className="text-[35px] font-bold tracking-[-.06em] tabular-nums">{value}</span>
                <span className="text-xs font-semibold text-[#718076]">{unit}</span>
            </div>
            <p className="mt-1 text-xs leading-5 text-[#78857a]">{detail}</p>
        </Card>
    );
}
function BarChart({
    dates,
    values,
    ar,
    t,
    title,
    unit,
}: {
    dates: string[];
    values: number[];
    ar: boolean;
    t: Translate;
    title: string;
    unit: string;
}) {
    const ceiling = Math.max(1, ...values);
    const any = values.some((v) => v > 0);
    return (
        <Card className="min-w-0">
            <h2 className="text-lg font-bold">{title}</h2>
            <p className="mt-1 text-sm text-[#718076]">{t('حسب اليوم', 'By day')}</p>
            <div
                className="relative mt-6 flex h-[205px] items-end gap-1.5 border-b border-[#e4e9e0] pb-0"
                dir="ltr"
                role="img"
                aria-label={title + ': ' + dates.map((d, i) => d + ' ' + format(values[i], 1) + ' ' + unit).join(', ')}
            >
                <div className="pointer-events-none absolute inset-0 grid grid-rows-4">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="border-t border-dashed border-[#e5e9e1]" />
                    ))}
                </div>
                {!any && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center text-sm text-[#7a877d]">
                        {t('لا توجد بيانات في هذه الفترة', 'No records in this period')}
                    </div>
                )}
                {values.map((v, i) => (
                    <div
                        key={dates[i]}
                        className="relative flex h-full flex-1 items-end justify-center"
                        title={dateFmt(dates[i], ar) + ' · ' + format(v, 1) + ' ' + unit}
                    >
                        <div
                            className={
                                'w-full max-w-10 rounded-t-[6px] transition-all ' +
                                (i === values.length - 1 ? 'bg-[#46754d]' : 'bg-[#a8cf92]')
                            }
                            style={{
                                height: any ? Math.max((v / ceiling) * 88, v > 0 ? 2 : 0) + '%' : '0%',
                            }}
                        />
                    </div>
                ))}
            </div>
            <div dir="ltr" className="mt-3 flex justify-between gap-1 text-[10px] font-medium text-[#758477]">
                {dates
                    .filter((_, i) => dates.length <= 7 || i === 0 || i === dates.length - 1 || i % 7 === 0)
                    .map((d) => (
                        <span key={d}>{dateFmt(d, ar)}</span>
                    ))}
            </div>
        </Card>
    );
}
function WeightTrend({ measurements, ar, t }: { measurements: Measurement[]; ar: boolean; t: Translate }) {
    const rows = [...measurements]
        .filter((m) => m.measured_on <= localDate())
        .sort((a, b) => a.measured_on.localeCompare(b.measured_on) || a.id - b.id)
        .slice(-8);
    const lo = Math.min(...rows.map((r) => r.weight_kg)),
        hi = Math.max(...rows.map((r) => r.weight_kg));
    const range = Math.max(hi - lo, 1);
    return (
        <Card>
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold">{t('اتجاه الوزن', 'Weight trend')}</h2>
                    <p className="mt-1 text-sm text-[#718076]">{t('آخر 8 قياسات', 'Last 8 measurements')}</p>
                </div>
                {rows.length > 0 && (
                    <span className="rounded-lg bg-[#edf3e8] px-3 py-2 text-xs font-semibold text-[#496547]" dir="ltr">
                        {format(rows.at(-1)!.weight_kg)} kg
                    </span>
                )}
            </div>
            {!rows.length ? (
                <div className="grid h-[235px] place-items-center text-sm text-[#78857a]">
                    {t('أضف أول قياس للوزن', 'Add your first weight measurement')}
                </div>
            ) : (
                <>
                    <div
                        className="relative mt-6 flex h-[205px] items-end gap-1.5 border-b border-[#e4e9e0]"
                        dir="ltr"
                        role="img"
                        aria-label={rows.map((r) => r.measured_on + ' ' + r.weight_kg + ' kg').join(', ')}
                    >
                        <div className="pointer-events-none absolute inset-0 grid grid-rows-4">
                            {[0, 1, 2, 3].map((i) => (
                                <div key={i} className="border-t border-dashed border-[#e5e9e1]" />
                            ))}
                        </div>
                        {rows.map((r) => (
                            <div className="relative flex h-full flex-1 items-end justify-center" key={r.id}>
                                <div
                                    title={r.measured_on + ' ' + r.weight_kg + ' kg'}
                                    className="relative w-full max-w-11 rounded-t-md bg-[#c9e1bb]"
                                    style={{ height: 20 + (65 * (r.weight_kg - lo)) / range + '%' }}
                                >
                                    <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-[#496547]">
                                        {format(r.weight_kg)}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div dir="ltr" className="mt-3 flex justify-between text-[10px] text-[#718076]">
                        {rows.map((r) => (
                            <span key={r.id}>{dateFmt(r.measured_on, ar)}</span>
                        ))}
                    </div>
                    <p className="mt-2 text-[11px] text-[#718076]">
                        {t('مقياس نسبي بين القياسات، وليس من الصفر', 'Relative scale between readings, not zero-based')}
                    </p>
                </>
            )}
        </Card>
    );
}
function GoalCard({ goal, minutes, t, onAdd }: { goal?: Goal; minutes: number; t: Translate; onAdd: () => void }) {
    const percentage = goal ? Math.min(100, (minutes / goal.target_minutes_per_week) * 100) : 0;
    return (
        <section className="flex min-w-0 flex-col rounded-[24px] bg-[#1d3f2e] p-6 text-white shadow-lg shadow-[#203e29]/10">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold">{t('هدفك الأسبوعي', 'Your weekly goal')}</h2>
                <span className="rounded-xl bg-white/10 p-2.5 text-[#d4f6a3]">
                    <Icon name="goal" />
                </span>
            </div>
            <div className="my-6 flex flex-1 flex-col items-center justify-center gap-3">
                <div
                    className="grid size-36 place-items-center rounded-full"
                    style={{ background: 'conic-gradient(#d4f6a3 ' + percentage + '%,#45624c 0)' }}
                >
                    <div className="grid size-[116px] place-content-center rounded-full bg-[#1d3f2e] text-center">
                        <p className="text-3xl font-bold tabular-nums" dir="ltr">
                            {goal ? Math.round(percentage) + '%' : '—'}
                        </p>
                        <p className="text-xs text-[#c1d6bd]">{t('من الهدف', 'of goal')}</p>
                    </div>
                </div>
                <p className="max-w-full break-words text-center text-sm font-semibold text-[#e3f0dc]">
                    {goal ? goal.name : t('لم تحدد هدفًا بعد', 'No active goal yet')}
                </p>
            </div>
            <div className="flex justify-between gap-2 border-t border-white/15 pt-4 text-sm">
                <span className="text-[#b9d2b4]">{t('آخر 7 أيام', 'Last 7 days')}</span>
                <span className="font-bold" dir="ltr">
                    {format(minutes, 0)} {goal ? '/ ' + goal.target_minutes_per_week : ''} {t('د', 'min')}
                </span>
            </div>
            {!goal && (
                <button
                    className="mt-4 rounded-xl bg-[#d4f6a3] px-4 py-2.5 text-sm font-bold text-[#213b29]"
                    onClick={onAdd}
                >
                    {t('تحديد هدف', 'Set a goal')}
                </button>
            )}
        </section>
    );
}
function Table({
    head,
    children,
    emptyText,
    emptyState,
}: {
    head: string[];
    children: ReactNode;
    emptyText: string;
    emptyState: boolean;
}) {
    return (
        <div className="w-full min-w-0 max-w-full overflow-x-auto">
            <table className="w-full min-w-[560px] text-start text-sm">
                <thead className="bg-[#f5f7f2] text-xs font-semibold text-[#718076]">
                    <tr>
                        {head.map((h, i) => (
                            <th key={i} className="px-4 py-3 text-start first:rounded-s-xl last:rounded-e-xl">
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ea]">
                    {children}
                    {emptyState && (
                        <tr>
                            <td colSpan={head.length} className="px-4 py-14 text-center text-[#78857a]">
                                {emptyText}
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}
function RowActions({ t, edit, remove }: { t: Translate; edit: () => void; remove: () => void }) {
    return (
        <div className="flex justify-end gap-1">
            <button
                className="rounded-lg p-2 text-[#64776a] hover:bg-[#eaf2e5]"
                title={t('تعديل', 'Edit')}
                aria-label={t('تعديل', 'Edit')}
                onClick={edit}
            >
                <Icon name="edit" className="size-4" />
            </button>
            <button
                className="rounded-lg p-2 text-[#8b5e59] hover:bg-red-50"
                title={t('حذف', 'Delete')}
                aria-label={t('حذف', 'Delete')}
                onClick={remove}
            >
                <Icon name="trash" className="size-4" />
            </button>
        </div>
    );
}
function ActivityTable({
    records,
    t,
    ar,
    onEdit,
    onDelete,
    compact = false,
}: {
    records: Activity[];
    t: Translate;
    ar: boolean;
    onEdit: (id: number) => void;
    onDelete: (id: number) => void;
    compact?: boolean;
}) {
    return (
        <Table
            head={[
                t('النشاط', 'Activity'),
                t('التاريخ', 'Date'),
                t('المسافة', 'Distance'),
                t('المدة', 'Duration'),
                t('الوتيرة', 'Pace'),
                ...(compact ? [] : [t('متوسط النبض', 'Avg HR')]),
                '',
            ]}
            emptyState={!records.length}
            emptyText={t('لا توجد أنشطة مسجلة', 'No activities recorded')}
        >
            {records.map((a) => (
                <tr key={a.id} className="hover:bg-[#fafbf8]">
                    <td className="whitespace-nowrap px-4 py-4">
                        <div className="flex items-center gap-3">
                            <span className="rounded-xl bg-[#edf4e8] p-2.5 text-[#4a7648]">
                                <Icon name="walk" className="size-4" />
                            </span>
                            <span className="font-semibold">{typeLabel(a.activity_type, t)}</span>
                        </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-[#67776b]">{dateFmt(a.performed_on, ar)}</td>
                    <td className="px-4 py-4 font-semibold whitespace-nowrap" dir="ltr">
                        {a.distance_km} km
                    </td>
                    <td className="px-4 py-4 tabular-nums" dir="ltr">
                        {a.duration}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 tabular-nums" dir="ltr">
                        {a.pace}
                    </td>
                    {!compact && (
                        <td className="px-4 py-4 tabular-nums" dir="ltr">
                            {a.avg_heart_rate ?? '—'}
                        </td>
                    )}
                    <td className="px-2 py-3">
                        <RowActions t={t} edit={() => onEdit(a.id)} remove={() => onDelete(a.id)} />
                    </td>
                </tr>
            ))}
        </Table>
    );
}
function download(data: Data) {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), ...data }, null, 2)], {
        type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lifeos-summary-' + localDate() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function Welcome() {
    const { locale, toggle } = useLocale();
    const ar = locale === 'ar';
    const t: Translate = (a, b) => (ar ? a : b);
    const [owner, setOwner] = useState<Owner | null>(null);
    const [checking, setChecking] = useState(true);
    const [initialError, setInitialError] = useState('');
    const [data, setData] = useState<Data>(empty);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState<'' | 'saved' | 'deleted'>('');
    const [tab, setTab] = useState<Tab>('overview');
    const [period, setPeriod] = useState(7);
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [menu, setMenu] = useState(false);
    const [editor, setEditor] = useState<{ resource: Resource; id?: number } | null>(null);
    const [removing, setRemoving] = useState<{ resource: Resource; id: number } | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [dataReady, setDataReady] = useState(false);
    const requestGeneration = useRef(0);
    const expire = useCallback(() => {
        requestGeneration.current += 1;
        setLoading(false);
        setError('');
        setNotice('');
        setOwner(null);
        setData(empty);
        setDataReady(false);
        setEditor(null);
        setRemoving(null);
    }, []);
    useEffect(() => {
        let active = true;
        panel
            .owner()
            .then((value) => {
                if (active) setOwner(value);
            })
            .catch((e) => {
                if (active && !(e instanceof PanelError && e.status === 401)) setInitialError(e.message);
            })
            .finally(() => {
                if (active) setChecking(false);
            });
        return () => {
            active = false;
        };
    }, []);
    const refresh = useCallback(async () => {
        const generation = ++requestGeneration.current;
        setLoading(true);
        setError('');
        try {
            // Sequential after authentication avoids racing session-cookie renewal.
            const activities = await panel.list<Activity>('activities');
            const measurements = await panel.list<Measurement>('body-measurements');
            const goals = await panel.list<Goal>('goals');
            if (generation !== requestGeneration.current) return;
            setData({ activities, measurements, goals });
            setDataReady(true);
        } catch (e) {
            if (generation !== requestGeneration.current) return;
            if (e instanceof PanelError && e.status === 401) expire();
            else setError(e instanceof Error ? e.message : 'Unable to load records');
        } finally {
            if (generation === requestGeneration.current) setLoading(false);
        }
    }, [expire]);
    useEffect(() => {
        if (owner) void refresh();
    }, [owner, refresh]);
    const stats = useMemo(() => summary(data.activities, data.measurements, data.goals, period), [data, period]);
    const recent = useMemo(
        () => [...data.activities].sort((a, b) => b.performed_on.localeCompare(a.performed_on) || b.id - a.id),
        [data],
    );
    const filtered = recent.filter(
        (a) =>
            (filter === 'all' || a.activity_type === filter) &&
            (!search ||
                a.performed_on.includes(search) ||
                typeLabel(a.activity_type, t).toLowerCase().includes(search.toLowerCase())),
    );
    const paged = filtered.slice((page - 1) * 10, page * 10);
    const open = (resource: Resource, id?: number) => {
        setEditor({ resource, id });
    };
    const go = (next: Tab) => {
        setTab(next);
        setMenu(false);
        setPage(1);
        setFilter('all');
        setSearch('');
    };
    const done = () => {
        setEditor(null);
        setNotice('saved');
        void refresh();
    };
    async function remove() {
        if (!removing) return;
        setDeleting(true);
        try {
            await panel.remove(removing.resource, removing.id);
            setRemoving(null);
            setNotice('deleted');
            setPage(1);
            await refresh();
        } catch (e) {
            if (e instanceof PanelError && e.status === 401) expire();
            else setError(e instanceof Error ? e.message : 'Unable to delete');
        } finally {
            setDeleting(false);
        }
    }
    async function logout() {
        try {
            await panel.signOut();
            expire();
            setTab('overview');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Unable to sign out');
        }
    }
    if (checking)
        return (
            <main dir={ar ? 'rtl' : 'ltr'} className="grid min-h-screen place-items-center bg-[#f4f6ef] text-[#274d37]">
                <div className="flex flex-col items-center gap-6">
                    <Brand />
                    <p role="status" className="animate-pulse text-sm">
                        {t('جاري فتح مساحة اللياقة…', 'Opening your fitness workspace…')}
                    </p>
                </div>
            </main>
        );
    if (!owner)
        return (
            <>
                <Head title="LifeOS – Fitness workspace" />
                <Login ar={ar} t={t} toggle={toggle} onLogin={setOwner} initialError={initialError} />
            </>
        );
    const current = nav.find((n) => n.tab === tab)!;
    return (
        <main dir={ar ? 'rtl' : 'ltr'} className="min-h-screen bg-[#f3f5ef] text-[#20372a]">
            <Head title={t(current.ar, current.en) + ' | LifeOS'} />
            <div className="mx-auto flex min-h-screen max-w-[1800px]">
                {menu && (
                    <button
                        className="fixed inset-0 z-30 bg-black/35 lg:hidden"
                        aria-label={t('إغلاق القائمة', 'Close menu')}
                        onClick={() => setMenu(false)}
                    />
                )}
                <aside
                    className={
                        'fixed inset-y-0 start-0 z-40 w-[258px] shrink-0 flex-col overflow-y-auto overscroll-contain border-e border-[#e3e9de] bg-[#fcfdfa] px-5 py-7 lg:sticky lg:top-0 lg:h-screen ' +
                        (menu ? 'flex' : 'hidden lg:flex')
                    }
                >
                    <div className="px-2">
                        <Brand />
                    </div>
                    <nav className="mt-10 flex flex-col gap-1.5">
                        {nav.map((n) => (
                            <button
                                key={n.tab}
                                onClick={() => go(n.tab)}
                                aria-current={tab === n.tab ? 'page' : undefined}
                                className={
                                    'flex items-center gap-3 rounded-xl px-4 py-3.5 text-start text-sm font-semibold transition ' +
                                    (tab === n.tab
                                        ? 'bg-[#e4efda] text-[#294d33]'
                                        : 'text-[#697b6d] hover:bg-[#f0f4ed]')
                                }
                            >
                                <Icon name={n.icon} />
                                {t(n.ar, n.en)}
                            </button>
                        ))}
                    </nav>
                    <div className="mt-auto flex flex-col gap-2">
                        <a
                            href="/admin"
                            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-[#697b6d] hover:bg-[#f0f4ed]"
                        >
                            <Icon name="settings" />
                            {t('إدارة Halogen', 'Halogen admin')}
                        </a>
                        <button
                            disabled={!dataReady || loading}
                            onClick={() => download(data)}
                            className="flex items-center gap-3 rounded-xl px-4 py-3 text-start text-sm font-semibold text-[#697b6d] hover:bg-[#f0f4ed] disabled:opacity-50"
                        >
                            <Icon name="download" />
                            {t('تصدير ملخص البيانات', 'Export data summary')}
                        </button>
                        <div className="mt-2 flex items-center gap-3 border-t border-[#e4e9e0] pt-5">
                            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#dfead4] text-sm font-bold text-[#426441]">
                                {owner.name.slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-bold">{owner.name}</p>
                                <p className="truncate text-xs text-[#78857a]">
                                    {t('مساحتي الخاصة', 'Personal workspace')}
                                </p>
                            </div>
                            <button
                                onClick={logout}
                                disabled={loading || deleting}
                                className="rounded-lg p-2 text-[#668071] hover:bg-[#eef3e9]"
                                aria-label={t('تسجيل الخروج', 'Sign out')}
                                title={t('تسجيل الخروج', 'Sign out')}
                            >
                                <Icon name="logout" />
                            </button>
                        </div>
                    </div>
                </aside>
                <div className="min-w-0 flex-1">
                    <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-3 border-b border-[#e2e8df] bg-[#f3f5ef]/95 px-4 backdrop-blur sm:px-8">
                        <div className="flex items-center gap-3">
                            <button
                                className={secondary + ' !p-2.5 lg:hidden'}
                                onClick={() => setMenu(true)}
                                aria-label={t('فتح القائمة', 'Open menu')}
                            >
                                <Icon name="menu" />
                            </button>
                            <span className="hidden text-sm font-semibold text-[#6e7c70] sm:block">
                                {t('مساحتي', 'My workspace')} <span className="mx-2 text-[#a1ae9d]">/</span>
                                <span className="text-[#264733]">{t(current.ar, current.en)}</span>
                            </span>
                            <span className="text-lg font-bold max-[359px]:hidden sm:hidden">LifeOS</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Language ar={ar} toggle={toggle} />
                            <button onClick={() => open('activities')} className={primary} aria-label={t('تسجيل نشاط', 'Log activity')}>
                                <Icon name="plus" className="size-4" />
                                <span className="max-[359px]:sr-only">{t('تسجيل نشاط', 'Log activity')}</span>
                            </button>
                        </div>
                    </header>
                    <div className="mx-auto max-w-[1460px] space-y-6 p-4 sm:p-7 xl:p-9">
                        <div className="flex flex-wrap items-end justify-between gap-4">
                            <div>
                                <p className="mb-2 text-xs font-semibold text-[#718076]">
                                    {new Date().toLocaleDateString(ar ? 'ar-SA-u-ca-gregory' : 'en-GB', {
                                        weekday: 'long',
                                        day: 'numeric',
                                        month: 'long',
                                        year: 'numeric',
                                    })}
                                </p>
                                <h1 className="text-[30px] font-bold leading-tight tracking-tight sm:text-[36px]">
                                    {tab === 'overview'
                                        ? t('مرحبًا، ' + owner.name.split(' ')[0], 'Hello, ' + owner.name.split(' ')[0])
                                        : t(current.ar, current.en)}
                                </h1>
                                <p className="mt-2 text-sm leading-6 text-[#718076]">
                                    {tab === 'overview'
                                        ? t(
                                              'تابع تقدمك وركز على الاستمرارية',
                                              'Track your progress and build consistency.',
                                          )
                                        : tab === 'insights'
                                          ? t(
                                                'افهم الاتجاهات بناءً على قياساتك المسجلة',
                                                'Understand trends from your recorded measurements.',
                                            )
                                          : t('إدارة سجلاتك الشخصية', 'Manage your personal records.')}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {(tab === 'overview' || tab === 'insights') && (
                                    <div className="flex rounded-xl border border-[#dfe5db] bg-white p-1">
                                        {[7, 30].map((d) => (
                                            <button
                                                key={d}
                                                className={
                                                    'rounded-lg px-3 py-2 text-xs font-semibold ' +
                                                    (period === d ? 'bg-[#e4efda] text-[#264733]' : 'text-[#728076]')
                                                }
                                                onClick={() => setPeriod(d)}
                                            >
                                                {d} {t('أيام', 'days')}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <button
                                    className={secondary + ' !p-3'}
                                    onClick={refresh}
                                    disabled={loading}
                                    title={t('تحديث', 'Refresh')}
                                    aria-label={t('تحديث', 'Refresh')}
                                >
                                    <Icon name="refresh" className={'size-4 ' + (loading ? 'animate-spin' : '')} />
                                </button>
                                {tab !== 'overview' && tab !== 'insights' && tab !== 'health' && (
                                    <button className={primary} onClick={() => open(tab)}>
                                        <Icon name="plus" className="size-4" />
                                        {t('إضافة', 'Add')} {resourceTitle(tab, t)}
                                    </button>
                                )}
                            </div>
                        </div>
                        {error && (
                            <div
                                role="alert"
                                className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
                            >
                                {error}
                                <button className="ms-4 font-bold underline" onClick={refresh}>
                                    {t('إعادة المحاولة', 'Retry')}
                                </button>
                            </div>
                        )}
                        {notice && (
                            <div
                                role="status"
                                className="flex items-center justify-between rounded-xl bg-[#e4efda] p-3 text-sm font-semibold text-[#305437]"
                            >
                                <span className="flex items-center gap-2">
                                    <Icon name="check" className="size-4" />
                                    {notice === 'saved' ? t('تم الحفظ بنجاح', 'Saved successfully') : t('تم الحذف', 'Record deleted')}
                                </span>
                                <button
                                    onClick={() => setNotice('')}
                                    aria-label={t('إغلاق الإشعار', 'Dismiss notification')}
                                >
                                    <Icon name="close" className="size-4" />
                                </button>
                            </div>
                        )}
                        {loading && !dataReady ? (
                            <Card>
                                <p role="status" className="animate-pulse py-8 text-center text-[#718076]">
                                    {t('جاري تحميل سجلاتك…', 'Loading your records…')}
                                </p>
                            </Card>
                        ) : (
                            dataReady && (
                                <>
                                    {(tab === 'overview' || tab === 'insights') && (
                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                            <Metric
                                                icon="clock"
                                                label={t('وقت النشاط', 'Activity time')}
                                                value={format(stats.duration / 60, 0)}
                                                unit={t('دقيقة', 'min')}
                                                detail={
                                                    stats.recent.length +
                                                    ' ' +
                                                    t('جلسة في الفترة', 'sessions in period')
                                                }
                                            />
                                            <Metric
                                                icon="distance"
                                                label={t('إجمالي المسافة', 'Total distance')}
                                                value={format(stats.distance, 2)}
                                                unit="km"
                                                detail={t('جميع الأنشطة المسجلة', 'All recorded activity types')}
                                            />
                                            <Metric
                                                icon="speed"
                                                label={t('متوسط وتيرة المشي', 'Avg walking pace')}
                                                value={pace(stats.walkPace)}
                                                unit="min/km"
                                                detail={t('متوسط موزون بالمسافة', 'Distance-weighted average')}
                                            />
                                            <Metric
                                                icon="weight"
                                                label={t('آخر وزن مسجل', 'Latest weight')}
                                                value={format(stats.latestWeight)}
                                                unit="kg"
                                                detail={
                                                    stats.weight.length
                                                        ? dateFmt(stats.weight.at(-1)!.measured_on, ar)
                                                        : t('لم يسجل بعد', 'Not recorded yet')
                                                }
                                            />
                                        </div>
                                    )}
                                    {tab === 'health' && <Health t={t} />}
                                    {tab === 'overview' && (
                                        <>
                                            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
                                                <BarChart
                                                    dates={stats.dates}
                                                    values={stats.dailyMinutes}
                                                    title={t('نشاطك اليومي', 'Daily activity')}
                                                    unit={t('دقيقة', 'min')}
                                                    ar={ar}
                                                    t={t}
                                                />
                                                <GoalCard
                                                    goal={stats.target}
                                                    minutes={stats.weeklyMinutes}
                                                    t={t}
                                                    onAdd={() => open('goals')}
                                                />
                                            </div>
                                            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                                                <WeightTrend measurements={data.measurements} ar={ar} t={t} />
                                                <Card className="flex flex-col gap-5">
                                                    <div>
                                                        <h2 className="text-lg font-bold">
                                                            {t('مؤشرات المشي', 'Walking metrics')}
                                                        </h2>
                                                        <p className="mt-1 text-sm text-[#718076]">
                                                            {t('خلال الفترة المحددة', 'For the selected period')}
                                                        </p>
                                                    </div>
                                                    {[
                                                        {
                                                            icon: 'heart',
                                                            label: t(
                                                                'متوسط النبض المسجل',
                                                                'Average recorded heart rate',
                                                            ),
                                                            value: format(stats.heartRate, 0),
                                                            unit: 'bpm',
                                                        },
                                                        {
                                                            icon: 'speed',
                                                            label: t('متوسط سرعة المشي', 'Average walking speed'),
                                                            value: format(stats.walkSpeed, 2),
                                                            unit: 'km/h',
                                                        },
                                                        {
                                                            icon: 'walk',
                                                            label: t('متوسط الوتيرة', 'Average pace'),
                                                            value: pace(stats.walkPace),
                                                            unit: 'min/km',
                                                        },
                                                    ].map((m) => (
                                                        <div
                                                            className="flex items-center gap-3 border-b border-[#edf0ea] pb-4 last:border-b-0 last:pb-0"
                                                            key={m.icon}
                                                        >
                                                            <span className="rounded-xl bg-[#edf4e8] p-3 text-[#52744d]">
                                                                <Icon name={m.icon as IconName} />
                                                            </span>
                                                            <span className="flex-1 text-sm font-medium text-[#6a7c6f]">
                                                                {m.label}
                                                            </span>
                                                            <span className="font-bold tabular-nums" dir="ltr">
                                                                {m.value}{' '}
                                                                <small className="text-xs font-medium text-[#718076]">
                                                                    {m.unit}
                                                                </small>
                                                            </span>
                                                        </div>
                                                    ))}
                                                    <p className="mt-auto rounded-xl bg-[#f3f6ef] p-3 text-xs leading-5 text-[#718076]">
                                                        {t(
                                                            'السرعة ليست مقياس الصحة الوحيد. تابع الاستمرارية والراحة أيضًا.',
                                                            'Speed alone does not measure health. Track consistency and comfort too.',
                                                        )}
                                                    </p>
                                                </Card>
                                            </div>
                                            <Card>
                                                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                                                    <h2 className="text-lg font-bold">
                                                        {t('آخر الأنشطة', 'Recent activities')}
                                                    </h2>
                                                    <button onClick={() => go('activities')} className={secondary}>
                                                        {t('عرض الكل', 'View all')}
                                                        <Icon
                                                            name="arrow"
                                                            className={'size-4 ' + (ar ? 'rotate-180' : '')}
                                                        />
                                                    </button>
                                                </div>
                                                <ActivityTable
                                                    records={recent.slice(0, 5)}
                                                    compact
                                                    ar={ar}
                                                    t={t}
                                                    onEdit={(id) => open('activities', id)}
                                                    onDelete={(id) => setRemoving({ resource: 'activities', id })}
                                                />
                                            </Card>
                                        </>
                                    )}
                                    {tab === 'activities' && (
                                        <Card>
                                            <div className="mb-5 flex flex-wrap gap-3">
                                                <input
                                                    aria-label={t('بحث بالنوع أو التاريخ', 'Search type or date')}
                                                    placeholder={t('بحث بالنوع أو التاريخ', 'Search type or date')}
                                                    className={input + ' sm:!w-64'}
                                                    value={search}
                                                    onChange={(e) => {
                                                        setSearch(e.target.value);
                                                        setPage(1);
                                                    }}
                                                />
                                                <select
                                                    aria-label={t('نوع النشاط', 'Activity type')}
                                                    className={input + ' sm:!w-48'}
                                                    value={filter}
                                                    onChange={(e) => {
                                                        setFilter(e.target.value);
                                                        setPage(1);
                                                    }}
                                                >
                                                    <option value="all">{t('كل الأنشطة', 'All activities')}</option>
                                                    {['walk', 'run', 'cycle'].map((v) => (
                                                        <option value={v} key={v}>
                                                            {typeLabel(v, t)}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <ActivityTable
                                                records={paged}
                                                ar={ar}
                                                t={t}
                                                onEdit={(id) => open('activities', id)}
                                                onDelete={(id) => setRemoving({ resource: 'activities', id })}
                                            />
                                            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-[#718076]">
                                                <span>
                                                    {filtered.length} {t('سجل', 'records')}
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        className={secondary}
                                                        disabled={page <= 1}
                                                        onClick={() => setPage((p) => p - 1)}
                                                    >
                                                        {t('السابق', 'Previous')}
                                                    </button>
                                                    <span>
                                                        {page} / {Math.max(1, Math.ceil(filtered.length / 10))}
                                                    </span>
                                                    <button
                                                        className={secondary}
                                                        disabled={page * 10 >= filtered.length}
                                                        onClick={() => setPage((p) => p + 1)}
                                                    >
                                                        {t('التالي', 'Next')}
                                                    </button>
                                                </div>
                                            </div>
                                        </Card>
                                    )}
                                    {tab === 'body-measurements' && (
                                        <>
                                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                                <Metric
                                                    label={t('آخر وزن', 'Latest weight')}
                                                    value={format(stats.latestWeight)}
                                                    unit="kg"
                                                    detail={t('آخر قياس مسجل', 'Most recent reading')}
                                                    icon="weight"
                                                />
                                                <Metric
                                                    label={t('آخر محيط خصر', 'Latest waist')}
                                                    value={format(
                                                        stats.weight.filter((m) => m.waist_cm !== null).at(-1)
                                                            ?.waist_cm ?? null,
                                                    )}
                                                    unit="cm"
                                                    detail={t('آخر قياس متوفر', 'Most recent available reading')}
                                                    icon="activity"
                                                />
                                            </div>
                                            <WeightTrend measurements={data.measurements} ar={ar} t={t} />
                                            <Card>
                                                <h2 className="mb-4 text-lg font-bold">
                                                    {t('سجل القياسات', 'Measurement history')}
                                                </h2>
                                                <Table
                                                    head={[
                                                        t('التاريخ', 'Date'),
                                                        t('الوزن', 'Weight'),
                                                        t('محيط الخصر', 'Waist'),
                                                        '',
                                                    ]}
                                                    emptyState={!data.measurements.length}
                                                    emptyText={t('لا توجد قياسات', 'No measurements')}
                                                >
                                                    {[...data.measurements]
                                                        .sort(
                                                            (a, b) =>
                                                                b.measured_on.localeCompare(a.measured_on) ||
                                                                b.id - a.id,
                                                        )
                                                        .map((m) => (
                                                            <tr key={m.id}>
                                                                <td className="p-4">{dateFmt(m.measured_on, ar)}</td>
                                                                <td className="p-4 font-semibold" dir="ltr">
                                                                    {format(m.weight_kg, 2)} kg
                                                                </td>
                                                                <td className="p-4" dir="ltr">
                                                                    {m.waist_cm === null
                                                                        ? '—'
                                                                        : format(m.waist_cm, 2) + ' cm'}
                                                                </td>
                                                                <td className="p-3">
                                                                    <RowActions
                                                                        t={t}
                                                                        edit={() => open('body-measurements', m.id)}
                                                                        remove={() =>
                                                                            setRemoving({
                                                                                resource: 'body-measurements',
                                                                                id: m.id,
                                                                            })
                                                                        }
                                                                    />
                                                                </td>
                                                            </tr>
                                                        ))}
                                                </Table>
                                            </Card>
                                        </>
                                    )}
                                    {tab === 'goals' && (
                                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[330px_minmax(0,1fr)]">
                                            <GoalCard
                                                goal={stats.target}
                                                minutes={stats.weeklyMinutes}
                                                t={t}
                                                onAdd={() => open('goals')}
                                            />
                                            <Card>
                                                <h2 className="mb-5 text-lg font-bold">
                                                    {t('أهداف النشاط', 'Activity goals')}
                                                </h2>
                                                <p className="mb-4 text-sm text-[#718076]">
                                                    {t(
                                                        'آخر هدف نشط هو المستخدم لحساب التقدم',
                                                        'Your most recently created active goal determines progress.',
                                                    )}
                                                </p>
                                                <Table
                                                    head={[
                                                        t('الهدف', 'Goal'),
                                                        t('دقيقة أسبوعيًا', 'Minutes/week'),
                                                        t('الحالة', 'Status'),
                                                        '',
                                                    ]}
                                                    emptyState={!data.goals.length}
                                                    emptyText={t('لا توجد أهداف', 'No goals')}
                                                >
                                                    {[...data.goals]
                                                        .sort((a, b) => b.id - a.id)
                                                        .map((g) => (
                                                            <tr key={g.id}>
                                                                <td className="p-4 font-semibold">{g.name}</td>
                                                                <td className="p-4">{g.target_minutes_per_week}</td>
                                                                <td className="p-4">
                                                                    <span
                                                                        className={
                                                                            'rounded-full px-3 py-1 text-xs font-semibold ' +
                                                                            (g.active
                                                                                ? 'bg-[#e5f0dc] text-[#3b663b]'
                                                                                : 'bg-[#efefed] text-[#777]')
                                                                        }
                                                                    >
                                                                        {g.active
                                                                            ? t('نشط', 'Active')
                                                                            : t('غير نشط', 'Inactive')}
                                                                    </span>
                                                                </td>
                                                                <td className="p-3">
                                                                    <RowActions
                                                                        t={t}
                                                                        edit={() => open('goals', g.id)}
                                                                        remove={() =>
                                                                            setRemoving({
                                                                                resource: 'goals',
                                                                                id: g.id,
                                                                            })
                                                                        }
                                                                    />
                                                                </td>
                                                            </tr>
                                                        ))}
                                                </Table>
                                            </Card>
                                        </div>
                                    )}
                                    {tab === 'insights' && (
                                        <>
                                            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                                                <BarChart
                                                    dates={stats.dates}
                                                    values={stats.dailyMinutes}
                                                    title={t('دقائق النشاط', 'Activity minutes')}
                                                    unit="min"
                                                    ar={ar}
                                                    t={t}
                                                />
                                                <BarChart
                                                    dates={stats.dates}
                                                    values={stats.dates.map((d) =>
                                                        stats.recent
                                                            .filter((a) => a.performed_on === d)
                                                            .reduce((s, a) => s + Number(a.distance_km), 0),
                                                    )}
                                                    title={t('المسافة اليومية', 'Daily distance')}
                                                    unit="km"
                                                    ar={ar}
                                                    t={t}
                                                />
                                                <WeightTrend measurements={data.measurements} ar={ar} t={t} />
                                                <Card>
                                                    <h2 className="text-lg font-bold">
                                                        {t('مقارنة جلسات المشي', 'Walking sessions')}
                                                    </h2>
                                                    <p className="mt-1 text-sm text-[#718076]">
                                                        {t('آخر 6 جلسات في الفترة', 'Last 6 sessions in the period')}
                                                    </p>
                                                    <div className="mt-5 space-y-4">
                                                        {recent
                                                            .filter(
                                                                (a) =>
                                                                    a.activity_type === 'walk' &&
                                                                    stats.dates.includes(a.performed_on),
                                                            )
                                                            .slice(0, 6)
                                                            .map((a) => (
                                                                <div
                                                                    key={a.id}
                                                                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f4f7f0] p-3 text-sm"
                                                                >
                                                                    <span className="font-semibold">
                                                                        {dateFmt(a.performed_on, ar)}
                                                                    </span>
                                                                    <span dir="ltr">{a.pace}</span>
                                                                    <span dir="ltr">{a.speed} km/h</span>
                                                                    <span dir="ltr">{a.avg_heart_rate ?? '—'} bpm</span>
                                                                </div>
                                                            ))}
                                                        {!stats.recent.some((a) => a.activity_type === 'walk') && (
                                                            <p className="py-12 text-center text-sm text-[#718076]">
                                                                {t('لا توجد جلسات مشي', 'No walking sessions')}
                                                            </p>
                                                        )}
                                                    </div>
                                                </Card>
                                            </div>
                                        </>
                                    )}
                                </>
                            )
                        )}
                    </div>
                </div>
            </div>
            {editor && (
                <RecordEditor
                    key={editor.resource + ':' + (editor.id ?? 'new')}
                    {...editor}
                    t={t}
                    onClose={() => setEditor(null)}
                    onSaved={done}
                    onExpired={expire}
                />
            )}
            {removing && (
                <div className="fixed inset-0 z-50 grid place-items-center bg-[#14291f]/55 p-4">
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="delete-heading"
                        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
                    >
                        <h2 id="delete-heading" className="text-lg font-bold">
                            {t('حذف السجل؟', 'Delete record?')}
                        </h2>
                        <p className="mt-3 text-sm leading-6 text-[#718076]">
                            {t(
                                'سيتم حذف هذا السجل نهائيًا من قاعدة البيانات',
                                'This record will be permanently deleted from the database.',
                            )}
                        </p>
                        {error && <p className="mt-3 text-xs text-red-700">{error}</p>}
                        <div className="mt-6 flex justify-end gap-2">
                            <button className={secondary} disabled={deleting} onClick={() => setRemoving(null)}>
                                {t('إلغاء', 'Cancel')}
                            </button>
                            <button autoFocus className={primary + ' !bg-red-700'} disabled={deleting} onClick={remove}>
                                {deleting ? t('جاري الحذف…', 'Deleting…') : t('حذف', 'Delete')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}
