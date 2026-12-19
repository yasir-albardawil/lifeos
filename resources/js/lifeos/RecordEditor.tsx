import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { panel, PanelError } from './panel';
import type { RecordData, RecordValue, Resource } from './panel';
import { localDate } from './metrics';
import { Icon, input, primary, secondary } from './ui';

export type Translate = (ar: string, en: string) => string;
type Field = {
    name: string;
    label: string;
    kind?: 'number' | 'date' | 'select' | 'textarea' | 'checkbox';
    min?: number;
    max?: number;
    step?: number;
    required?: boolean;
    options?: [string, string][];
    limit?: number;
};
export function resourceTitle(resource: Resource, t: Translate) {
    return resource === 'activities'
        ? t('نشاط', 'Activity')
        : resource === 'body-measurements'
          ? t('قياس الجسم', 'Body measurement')
          : t('هدف', 'Goal');
}
function fieldsFor(resource: Resource, t: Translate): Field[] {
    if (resource === 'activities')
        return [
            { name: 'performed_on', label: t('التاريخ', 'Date'), kind: 'date', required: true },
            {
                name: 'activity_type',
                label: t('نوع النشاط', 'Activity type'),
                kind: 'select',
                required: true,
                options: [
                    ['walk', t('مشي', 'Walking')],
                    ['run', t('جري', 'Running')],
                    ['cycle', t('دراجة', 'Cycling')],
                ],
            },
            {
                name: 'distance_km',
                label: t('المسافة (كم)', 'Distance (km)'),
                kind: 'number',
                min: 0.001,
                max: 1000,
                step: 0.001,
                required: true,
            },
            {
                name: 'duration_min',
                label: t('الدقائق', 'Minutes'),
                kind: 'number',
                min: 0,
                max: 1440,
                step: 1,
                required: true,
            },
            {
                name: 'duration_sec',
                label: t('الثواني الإضافية', 'Additional seconds'),
                kind: 'number',
                min: 0,
                max: 59,
                step: 1,
                required: true,
            },
            {
                name: 'active_calories',
                label: t('السعرات النشطة (اختياري)', 'Active calories (optional)'),
                kind: 'number',
                min: 0,
                max: 20000,
                step: 1,
            },
            {
                name: 'avg_heart_rate',
                label: t('متوسط النبض (اختياري)', 'Average heart rate (optional)'),
                kind: 'number',
                min: 1,
                max: 300,
                step: 1,
            },
            {
                name: 'max_heart_rate',
                label: t('أقصى نبض (اختياري)', 'Maximum heart rate (optional)'),
                kind: 'number',
                min: 1,
                max: 300,
                step: 1,
            },
            {
                name: 'exertion',
                label: t('مستوى الجهد (1–10، اختياري)', 'Effort (1–10, optional)'),
                kind: 'number',
                min: 1,
                max: 10,
                step: 1,
            },
            { name: 'notes', label: t('ملاحظات', 'Notes'), kind: 'textarea', limit: 2000 },
        ];
    if (resource === 'body-measurements')
        return [
            { name: 'measured_on', label: t('تاريخ القياس', 'Date'), kind: 'date', required: true },
            {
                name: 'weight_kg',
                label: t('الوزن (كجم)', 'Weight (kg)'),
                kind: 'number',
                min: 1,
                max: 500,
                step: 0.01,
                required: true,
            },
            {
                name: 'waist_cm',
                label: t('محيط الخصر (سم، اختياري)', 'Waist (cm, optional)'),
                kind: 'number',
                min: 1,
                max: 400,
                step: 0.01,
            },
        ];
    return [
        { name: 'name', label: t('اسم الهدف', 'Goal name'), required: true, limit: 120 },
        {
            name: 'target_minutes_per_week',
            label: t('دقائق النشاط أسبوعيًا', 'Activity minutes per week'),
            kind: 'number',
            min: 1,
            max: 10080,
            step: 1,
            required: true,
        },
        { name: 'active', label: t('هدف نشط', 'Active goal'), kind: 'checkbox' },
    ];
}
function defaults(resource: Resource): RecordData {
    if (resource === 'activities')
        return {
            performed_on: localDate(),
            activity_type: 'walk',
            distance_km: '',
            duration_min: 0,
            duration_sec: 0,
            active_calories: '',
            avg_heart_rate: '',
            max_heart_rate: '',
            exertion: '',
            notes: '',
        };
    if (resource === 'body-measurements') return { measured_on: localDate(), weight_kg: '', waist_cm: '' };
    return { name: '', target_minutes_per_week: '', active: true };
}
function displayValues(resource: Resource, record: RecordData) {
    const values = { ...defaults(resource), ...record };
    if (resource === 'activities') {
        values.distance_km = Number(record.distance_m) / 1000;
        values.duration_min = Math.floor(Number(record.duration_s) / 60);
        values.duration_sec = Number(record.duration_s) % 60;
    }
    return values;
}
function payload(resource: Resource, values: RecordData): RecordData {
    const data: RecordData = {};
    for (const field of fieldsFor(resource, (_, en) => en)) {
        const value = values[field.name];
        data[field.name] =
            field.kind === 'number'
                ? value === '' || value == null
                    ? null
                    : Number(value)
                : value === '' && !field.required
                  ? null
                  : value;
    }
    if (resource === 'activities') {
        data.distance_m = Math.round(Number(data.distance_km) * 1000);
        data.duration_s = Number(data.duration_min) * 60 + Number(data.duration_sec);
        delete data.distance_km;
        delete data.duration_min;
        delete data.duration_sec;
    }
    if (values.version) data.version = values.version;
    return data;
}
export function RecordEditor({
    resource,
    id,
    t,
    onClose,
    onSaved,
    onExpired,
}: {
    resource: Resource;
    id?: number;
    t: Translate;
    onClose: () => void;
    onSaved: () => void;
    onExpired: () => void;
}) {
    const [values, setValues] = useState<RecordData>(() => defaults(resource));
    const [loading, setLoading] = useState(id !== undefined);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string | string[]>>({});
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        dialog.current?.showModal();
    }, []);
    useEffect(() => {
        if (id === undefined) return;
        let active = true;
        panel
            .edit(resource, id)
            .then((record) => {
                if (active) setValues(displayValues(resource, record));
            })
            .catch((error) => {
                if (active) {
                    if (error instanceof PanelError && error.status === 401) onExpired();
                    else setError(error.message);
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [resource, id, onExpired]);
    const change = (name: string, value: RecordValue) => setValues((v) => ({ ...v, [name]: value }));
    async function save(e: FormEvent) {
        e.preventDefault();
        setError('');
        setFieldErrors({});
        const data = payload(resource, values);
        if (resource === 'activities' && (Number(data.duration_s) < 1 || Number(data.duration_s) > 86400)) {
            setError(t('أدخل مدة من ثانية واحدة إلى 24 ساعة', 'Enter a duration between one second and 24 hours'));
            return;
        }
        if (
            resource === 'activities' &&
            data.avg_heart_rate !== null &&
            data.max_heart_rate !== null &&
            Number(data.max_heart_rate) < Number(data.avg_heart_rate)
        ) {
            setError(t('أقصى نبض لا يمكن أن يكون أقل من المتوسط', 'Maximum heart rate cannot be below the average'));
            return;
        }
        setBusy(true);
        try {
            await panel.save(resource, data, id);
            onSaved();
        } catch (e) {
            if (e instanceof PanelError && e.status === 401) {
                onExpired();
                return;
            }
            setError(e instanceof Error ? e.message : t('تعذر الحفظ', 'Unable to save'));
            if (e instanceof PanelError) setFieldErrors(e.fields);
        } finally {
            setBusy(false);
        }
    }
    return (
        <dialog
            ref={dialog}
            onCancel={(e) => {
                e.preventDefault();
                if (!busy) onClose();
            }}
            className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-3xl border border-[#dce5d8] bg-white p-0 text-[#20382a] shadow-2xl backdrop:bg-[#15281f]/55"
        >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#e8ece5] bg-white px-6 py-5">
                <div>
                    <h2 className="text-xl font-bold">
                        {id === undefined ? t('إضافة', 'Add') : t('تعديل', 'Edit')} {resourceTitle(resource, t)}
                    </h2>
                    <p className="mt-1 text-sm text-[#718076]">
                        {t('ستحفظ البيانات في قاعدة بياناتك المحلية', 'Saved to your local database')}
                    </p>
                </div>
                <button
                    type="button"
                    className={secondary + ' !p-2.5'}
                    aria-label={t('إغلاق', 'Close')}
                    onClick={onClose}
                    disabled={busy}
                >
                    <Icon name="close" />
                </button>
            </div>
            {loading ? (
                <div className="p-8 text-center text-[#718076]">{t('جاري التحميل…', 'Loading…')}</div>
            ) : (
                <form onSubmit={save} className="flex flex-col gap-5 p-6">
                    {error && (
                        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                            {error}
                        </p>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        {fieldsFor(resource, t).map((f) => (
                            <label
                                key={f.name}
                                className={
                                    'flex flex-col gap-2 text-sm font-semibold ' +
                                    (f.kind === 'textarea' ? 'sm:col-span-2' : '')
                                }
                            >
                                {f.kind === 'checkbox' ? (
                                    <span className="flex items-center gap-2 rounded-xl bg-[#f2f6ef] p-4">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(values[f.name])}
                                            onChange={(e) => change(f.name, e.target.checked)}
                                            className="size-5 accent-[#366843]"
                                        />
                                        {f.label}
                                    </span>
                                ) : (
                                    <>
                                        {f.label}
                                        {f.required && <span className="sr-only">{t('مطلوب', 'Required')}</span>}
                                        {f.kind === 'select' ? (
                                            <select
                                                className={input}
                                                value={String(values[f.name] ?? '')}
                                                onChange={(e) => change(f.name, e.target.value)}
                                                required
                                            >
                                                {f.options?.map(([v, l]) => (
                                                    <option key={v} value={v}>
                                                        {l}
                                                    </option>
                                                ))}
                                            </select>
                                        ) : f.kind === 'textarea' ? (
                                            <textarea
                                                className={input + ' min-h-24 resize-y'}
                                                maxLength={f.limit}
                                                value={String(values[f.name] ?? '')}
                                                onChange={(e) => change(f.name, e.target.value)}
                                            />
                                        ) : (
                                            <input
                                                className={input}
                                                type={f.kind || 'text'}
                                                min={f.min}
                                                max={f.max}
                                                step={f.step}
                                                maxLength={f.limit}
                                                required={f.required}
                                                value={String(values[f.name] ?? '')}
                                                onChange={(e) => change(f.name, e.target.value)}
                                            />
                                        )}
                                    </>
                                )}
                                {fieldErrors[f.name] && (
                                    <span className="text-xs text-red-700">{String(fieldErrors[f.name])}</span>
                                )}
                            </label>
                        ))}
                    </div>
                    <div className="flex flex-wrap justify-end gap-3 border-t border-[#e8ece5] pt-5">
                        <button type="button" className={secondary} onClick={onClose} disabled={busy}>
                            {t('إلغاء', 'Cancel')}
                        </button>
                        <button className={primary} disabled={busy || Boolean(id !== undefined && error && !values.id)}>
                            {busy ? t('جاري الحفظ…', 'Saving…') : t('حفظ', 'Save')}
                        </button>
                    </div>
                </form>
            )}
        </dialog>
    );
}
