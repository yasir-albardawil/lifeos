// The Halogen renderer and this workspace share the same authenticated Inertia
// endpoints. Keep the version negotiation and CSRF handling at this boundary.
export type Owner = { id: number; name: string; email: string };
export type Activity = {
    id: number;
    performed_on: string;
    activity_type: string;
    distance_km: string;
    duration: string;
    pace: string;
    speed: string;
    active_calories: number | null;
    avg_heart_rate: number | null;
};
export type Measurement = {
    id: number;
    measured_on: string;
    weight_kg: number;
    waist_cm: number | null;
};
export type Goal = { id: number; name: string; target_minutes_per_week: number; active: boolean };
export type Resource = 'activities' | 'body-measurements' | 'goals';
export type RecordValue = string | number | boolean | null;
export type RecordData = Record<string, RecordValue>;
type Pagination<T> = { data: T[]; current_page: number; last_page: number };
type PanelPage<T = unknown> = {
    component: string;
    version: string;
    props: {
        auth?: { user: Owner | null };
        records?: Pagination<T>;
        record?: RecordData;
        errors?: Record<string, string | string[]>;
    };
};

export class PanelError extends Error {
    readonly status: number;
    readonly fields: Record<string, string | string[]>;
    constructor(message: string, status: number, fields: Record<string, string | string[]> = {}) {
        super(message);
        this.status = status;
        this.fields = fields;
    }
}
const readCookie = () => {
    const token = document.cookie.split('; ').find((item) => item.startsWith('XSRF-TOKEN='));
    return token ? decodeURIComponent(token.slice('XSRF-TOKEN='.length)) : '';
};

export class PanelClient {
    private version = '';
    private transport: typeof fetch;
    private csrf: () => string;
    constructor(transport: typeof fetch = (...args) => fetch(...args), csrf = readCookie) {
        this.transport = transport;
        this.csrf = csrf;
    }
    private async request<T>(
        path: string,
        method = 'GET',
        data?: Record<string, unknown>,
        retry = true,
    ): Promise<PanelPage<T>> {
        if (!path.startsWith('/admin') || path.startsWith('//')) throw new Error('Invalid panel path');
        const headers: Record<string, string> = {
            Accept: 'application/json',
            'X-Inertia': 'true',
            'X-Inertia-Version': this.version,
            'X-Requested-With': 'XMLHttpRequest',
        };
        if (method !== 'GET') {
            headers['Content-Type'] = 'application/json';
            headers['X-XSRF-TOKEN'] = this.csrf();
        }
        const response = await this.transport(path, {
            method,
            headers,
            credentials: 'same-origin',
            cache: 'no-store',
            body: data ? JSON.stringify(data) : undefined,
        });
        if (response.status === 409) {
            const version = response.headers.get('x-inertia-version');
            if (version && method === 'GET' && retry) {
                this.version = version;
                return this.request<T>(path, method, data, false);
            }
            throw new PanelError('The panel changed. Refresh before trying again.', 409);
        }
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload)
            throw new PanelError(
                payload?.message || 'Unable to connect to LifeOS. Please try again.',
                response.status,
                payload?.errors,
            );
        if (!payload.component || !payload.props)
            throw new PanelError('Unexpected panel response. Refresh and try again.', response.status);
        this.version = payload.version || this.version;
        const errors = payload.props.errors;
        if (errors && Object.keys(errors).length)
            throw new PanelError(Object.values(errors).flat().join(' '), 422, errors);
        return payload;
    }
    async owner() {
        try {
            return (await this.request('/admin')).props.auth?.user ?? null;
        } catch (error) {
            if (error instanceof PanelError && error.status === 401) return null;
            throw error;
        }
    }
    async signIn(email: string, password: string) {
        await this.request('/admin/login');
        const page = await this.request('/admin/login', 'POST', {
            email,
            password,
            remember: false,
        });
        if (!page.props.auth?.user)
            throw new PanelError('Email or password is incorrect, or access is not allowed.', 401);
        return page.props.auth.user;
    }
    async signOut() {
        await this.request('/admin/logout', 'POST', {});
    }
    private authenticated<T>(page: PanelPage<T>) {
        if (!page.props.auth?.user) throw new PanelError('Your session has expired. Sign in again.', 401);
        return page.props;
    }
    async list<T>(resource: Resource): Promise<T[]> {
        const rows: T[] = [];
        let page = 1;
        while (true) {
            const result = this.authenticated(await this.request<T>('/admin/' + resource + '?page=' + page)).records;
            if (!result) throw new PanelError('The record list is unavailable.', 500);
            rows.push(...result.data);
            if (result.current_page >= result.last_page) return rows;
            page = result.current_page + 1;
        }
    }
    async edit(resource: Resource, id: number) {
        const record = this.authenticated(await this.request('/admin/' + resource + '/' + id + '/edit')).record;
        if (!record) throw new PanelError('Record not found.', 404);
        return record;
    }
    async save(resource: Resource, values: RecordData, id?: number) {
        const path = '/admin/' + resource + (id === undefined ? '' : '/' + id);
        this.authenticated(await this.request(path, id === undefined ? 'POST' : 'PATCH', values));
    }
    async remove(resource: Resource, id: number) {
        this.authenticated(
            await this.request('/admin/' + resource + '/' + id + '/actions/delete', 'POST', {
                data: {},
            }),
        );
    }
}
export const panel = new PanelClient();
