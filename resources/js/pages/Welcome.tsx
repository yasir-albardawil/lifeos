import { Head } from '@inertiajs/react';
import { useState } from 'react';

export default function Welcome() {
    const [locale, setLocale] = useState<'en' | 'ar'>('en');
    const ar = locale === 'ar';
    return (
        <main dir={ar ? 'rtl' : 'ltr'} className="min-h-screen bg-[#0b1918] text-[#ecf6ed]">
            <Head title="LifeOS" />
            <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-8">
                <span className="flex items-center gap-3 text-2xl font-bold"><span className="rounded-xl bg-[#c7ef93] px-3 py-1 text-[#102322]">L</span> LifeOS</span>
                <button className="rounded-full border border-[#53716a] px-4 py-2" onClick={() => setLocale(ar ? 'en' : 'ar')}>{ar ? 'English' : 'العربية'}</button>
            </header>
            <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:py-28">
                <div className="flex flex-col items-start gap-7">
                    <p className="font-medium text-[#b4dd93]">{ar ? 'صحتك، على مدى الحياة' : 'Health for the long run'}</p>
                    <h1 className="text-5xl font-semibold leading-tight tracking-tight md:text-7xl">{ar ? 'حياة أكثر نشاطًا، خطوة بخطوة' : 'A healthier life, one step at a time.'}</h1>
                    <p className="max-w-lg text-lg leading-relaxed text-[#adc4bb]">{ar ? 'تابع المشي والجري والوزن والأهداف في مساحة خاصة. ركز على الاستمرارية بدلًا من النتائج السريعة.' : 'Track your movement, weight and goals in one private space. Build consistency without chasing quick results.'}</p>
                    <a className="rounded-xl bg-[#c7ef93] px-7 py-4 font-semibold text-[#122321] hover:bg-[#e1ffc0]" href="/admin">{ar ? 'فتح لوحة التحكم' : 'Open my dashboard'}</a>
                </div>
                <div className="grid gap-4 rounded-3xl border border-[#2b514a] bg-[#122b28] p-6 md:p-9">
                    <div className="text-xl font-semibold">{ar ? 'رحلتك الصحية' : 'Your personal fitness space'}</div>
                    {[
                        ['01', ar ? 'النشاط البدني' : 'Activity', ar ? 'المسافة والمدة والسرعة والوتيرة' : 'Distance, duration, speed and pace'],
                        ['02', ar ? 'قياسات الجسم' : 'Body measurements', ar ? 'تتبع الوزن ومحيط الخصر' : 'Weight and waist trends'],
                        ['03', ar ? 'الأهداف' : 'Goals', ar ? 'أهداف أسبوعية مرنة' : 'Flexible weekly movement targets'],
                    ].map(([num, title, detail]) => (
                        <div key={num} className="flex gap-4 rounded-2xl border border-[#345850] bg-[#0d211e] p-5">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#25443a] text-[#c7ef93]">{num}</span>
                            <div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-[#adc4bb]">{detail}</p></div>
                        </div>
                    ))}
                </div>
            </section>
        </main>
    );
}
