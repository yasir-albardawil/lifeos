import type { ReactNode } from 'react';

export type IconName =
    | 'activity'
    | 'home'
    | 'walk'
    | 'weight'
    | 'goal'
    | 'heart'
    | 'clock'
    | 'distance'
    | 'speed'
    | 'plus'
    | 'arrow'
    | 'edit'
    | 'trash'
    | 'logout'
    | 'settings'
    | 'close'
    | 'menu'
    | 'download'
    | 'refresh'
    | 'lock'
    | 'check';
const paths: Record<IconName, string> = {
    activity: 'M3 12h4l3-8 4 16 3-8h4',
    home: 'M3 10 12 3l9 7v10H3z M9 20v-6h6v6',
    walk: 'M13 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M7 21l4-7m3 7-1-7 3-4 3 3 M8 10l4-3 2 3',
    weight: 'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2 M8 9a4 4 0 0 1 8 0 M12 9l2-2',
    goal: 'M12 3a9 9 0 1 0 9 9 M12 7a5 5 0 1 0 5 5 M12 12l8-8 M16 4h4v4',
    heart: 'M20.8 7.7a5 5 0 0 0-8.8-2 5 5 0 0 0-8.8 2c-1.6 5 4.5 9.5 8.8 13 4.3-3.5 10.4-8 8.8-13z',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',
    distance:
        'M5 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4 M19 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4 M7 7h10a4 4 0 0 1 0 8H7a3 3 0 0 0 0 6h4',
    speed: 'M4 17a8 8 0 1 1 16 0 M12 16l5-5 M4 17h16',
    plus: 'M12 5v14 M5 12h14',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    edit: 'M4 20h4L20 8l-4-4L4 16z M13 7l4 4',
    trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 10v7 M14 10v7',
    logout: 'M10 4H4v16h6 M10 12h11m-4-4 4 4-4 4',
    settings: 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l3 3m6 6 3 3m-12 0 3-3m6-6 3-3 M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
    close: 'M6 6l12 12M18 6 6 18',
    menu: 'M4 6h16M4 12h16M4 18h16',
    download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    refresh: 'M20 7v5h-5 M20 12a8 8 0 1 0-2 6',
    lock: 'M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0v3',
    check: 'M5 12l4 4L19 6',
};
export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d={paths[name]} />
        </svg>
    );
}
export function Brand() {
    return (
        <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-[14px] bg-[#d7f99c] text-[#183629]">
                <Icon name="activity" className="size-6" />
            </div>
            <span className="text-[23px] font-bold tracking-[-.055em]">
                LifeOS<span className="text-[#86b36b]">.</span>
            </span>
        </div>
    );
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
    return (
        <section
            className={
                'min-w-0 rounded-[24px] border border-[#e5e9e1] bg-white p-5 shadow-[0_4px_18px_rgba(23,47,32,.025)] sm:p-6 ' +
                className
            }
        >
            {children}
        </section>
    );
}
export const button =
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56804b] disabled:cursor-not-allowed disabled:opacity-55';
export const primary = button + ' bg-[#244c3a] text-white hover:bg-[#326448]';
export const secondary = button + ' border border-[#dfe5db] bg-white text-[#294537] hover:bg-[#f2f6ee]';
export const input =
    'w-full min-w-0 rounded-xl border border-[#d9e1d6] bg-white px-3.5 py-3 text-sm text-[#1a3428] outline-none focus:border-[#739d66] focus:ring-2 focus:ring-[#cce8bd]';
