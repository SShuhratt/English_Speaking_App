import { useMemo, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import {
    Building2,
    CheckCircle2,
    Copy,
    PauseCircle,
    PlayCircle,
    Plus,
    RefreshCw,
    Search,
    Send,
    ShieldCheck,
    Ticket,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '@/hooks/use-translation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    destroy,
    share,
    store,
    toggle,
} from '@/actions/App/Http/Controllers/AdminPromoCodeController';

interface TargetUser {
    id: string;
    full_name: string;
    email: string;
    price?: number;
    visibility_scope?: string;
}

interface TargetOrg {
    id: string;
    name: string;
    partner_code?: string;
    type?: string;
}

interface PromoCodeItem {
    id: string;
    code: string;
    title: string | null;
    description: string | null;
    discount_type: 'percent' | 'fixed_uzs';
    discount_value: number;
    has_discount?: boolean;
    discount_label: string;
    funding_mode: 'platform_funded' | 'shared_split';
    teacher_scope: 'all' | 'centers' | 'specific';
    pupil_scope: 'all' | 'specific';
    exclude_trials: boolean;
    max_uses: number | null;
    max_uses_per_pupil: number | null;
    used_count: number;
    starts_at: string | null;
    expires_at: string | null;
    is_active: boolean;
    is_scheduled?: boolean;
    is_currently_available: boolean;
    last_shared_at: string | null;
    created_at: string | null;
    created_by_name: string | null;
    teachers: TargetUser[];
    partner_organizations: TargetOrg[];
    pupils: TargetUser[];
}

interface Props {
    promoCodes: PromoCodeItem[];
    teachers: TargetUser[];
    partnerOrganizations: TargetOrg[];
    pupils: TargetUser[];
}

const formatUzs = (amount: number): string =>
    `${new Intl.NumberFormat('en-US').format(amount)} UZS`;

const formatDate = (iso: string | null): string => {
    if (!iso) {
        return '—';
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
        return '—';
    }
    return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

const generateRandomCode = (): string => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
        suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `CM-${suffix}`;
};

export default function AdminPromoCodes({
    promoCodes,
    teachers,
    partnerOrganizations,
    pupils,
}: Props) {
    const { t } = useTranslation();
    const [showCreateForm, setShowCreateForm] = useState(promoCodes.length === 0);
    const [submitting, setSubmitting] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [listSearch, setListSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'scheduled' | 'paused' | 'ended'>('all');

    const [teacherSearch, setTeacherSearch] = useState('');
    const [centerSearch, setCenterSearch] = useState('');
    const [pupilSearch, setPupilSearch] = useState('');

    const [form, setForm] = useState({
        code: '',
        title: '',
        description: '',
        apply_discount: true,
        discount_type: 'percent' as 'percent' | 'fixed_uzs',
        discount_value: '20',
        funding_mode: 'platform_funded' as 'platform_funded' | 'shared_split',
        teacher_scope: 'specific' as 'all' | 'centers' | 'specific',
        teacher_ids: [] as string[],
        partner_organization_ids: [] as string[],
        pupil_scope: 'all' as 'all' | 'specific',
        pupil_ids: [] as string[],
        max_uses: '',
        max_uses_per_pupil: '',
        starts_at: '',
        expires_at: '',
        send_notification: true,
    });

    const filteredTeachers = useMemo(() => {
        const q = teacherSearch.trim().toLowerCase();
        if (!q) {
            return teachers;
        }
        return teachers.filter(
            (t) =>
                t.full_name.toLowerCase().includes(q) ||
                t.email.toLowerCase().includes(q),
        );
    }, [teachers, teacherSearch]);

    const filteredCenters = useMemo(() => {
        const q = centerSearch.trim().toLowerCase();
        if (!q) {
            return partnerOrganizations;
        }
        return partnerOrganizations.filter((c) => c.name.toLowerCase().includes(q));
    }, [partnerOrganizations, centerSearch]);

    const filteredPupils = useMemo(() => {
        const q = pupilSearch.trim().toLowerCase();
        if (!q) {
            return pupils;
        }
        return pupils.filter(
            (p) =>
                p.full_name.toLowerCase().includes(q) ||
                p.email.toLowerCase().includes(q),
        );
    }, [pupils, pupilSearch]);

    const filteredPromoCodes = useMemo(() => {
        const q = listSearch.trim().toLowerCase();
        return promoCodes.filter((item) => {
            if (statusFilter === 'active' && !item.is_currently_available) {
                return false;
            }
            if (statusFilter === 'scheduled' && !item.is_scheduled) {
                return false;
            }
            if (statusFilter === 'paused' && item.is_active) {
                return false;
            }
            if (statusFilter === 'ended' && (!item.is_active || item.is_currently_available || item.is_scheduled)) {
                return false;
            }
            if (!q) {
                return true;
            }
            const teacherMatch = item.teachers.some((t) =>
                t.full_name.toLowerCase().includes(q),
            );
            const centerMatch = item.partner_organizations.some((c) =>
                c.name.toLowerCase().includes(q),
            );
            const pupilMatch = item.pupils.some((p) =>
                p.full_name.toLowerCase().includes(q),
            );
            return (
                item.code.toLowerCase().includes(q) ||
                (item.title ?? '').toLowerCase().includes(q) ||
                teacherMatch ||
                centerMatch ||
                pupilMatch
            );
        });
    }, [promoCodes, listSearch, statusFilter]);

    const summary = useMemo(() => {
        const activeNow = promoCodes.filter((p) => p.is_currently_available).length;
        const totalRedemptions = promoCodes.reduce((acc, p) => acc + p.used_count, 0);
        const teacherPinned = promoCodes.filter((p) => p.teacher_scope !== 'all').length;
        return {
            total: promoCodes.length,
            activeNow,
            totalRedemptions,
            teacherPinned,
        };
    }, [promoCodes]);

    const toggleIdInList = (list: string[], id: string): string[] =>
        list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

    const handleCopyCode = async (code: string) => {
        try {
            await navigator.clipboard.writeText(code);
            toast.success(t('promo.toast_copied', { code }));
        } catch {
            toast.error('Could not copy to clipboard');
        }
    };

    const handleCreateSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (form.teacher_scope === 'specific' && form.teacher_ids.length === 0) {
            toast.error('Select at least one teacher or change teacher scope.');
            return;
        }
        if (form.teacher_scope === 'centers' && form.partner_organization_ids.length === 0) {
            toast.error('Select at least one learning center or change teacher scope.');
            return;
        }
        if (form.pupil_scope === 'specific' && form.pupil_ids.length === 0) {
            toast.error('Select at least one student or switch student access to open.');
            return;
        }

        setSubmitting(true);
        router.post(
            store.url(),
            {
                code: form.code.trim().toUpperCase(),
                title: form.title.trim() || null,
                description: form.description.trim() || null,
                apply_discount: form.apply_discount,
                discount_type: form.discount_type,
                discount_value: form.apply_discount ? Number(form.discount_value || 0) : 0,
                funding_mode: form.funding_mode,
                teacher_scope: form.teacher_scope,
                teacher_ids: form.teacher_scope === 'specific' ? form.teacher_ids : [],
                partner_organization_ids: form.partner_organization_ids,
                pupil_scope: form.pupil_scope,
                pupil_ids: form.pupil_scope === 'specific' ? form.pupil_ids : [],
                max_uses: form.max_uses.trim() ? Number(form.max_uses) : null,
                max_uses_per_pupil: form.max_uses_per_pupil.trim()
                    ? Number(form.max_uses_per_pupil)
                    : null,
                starts_at: form.starts_at || null,
                expires_at: form.expires_at || null,
                send_notification: form.send_notification,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Promo code created successfully.');
                    setForm({
                        code: '',
                        title: '',
                        description: '',
                        apply_discount: true,
                        discount_type: 'percent',
                        discount_value: '20',
                        funding_mode: 'platform_funded',
                        teacher_scope: 'specific',
                        teacher_ids: [],
                        partner_organization_ids: [],
                        pupil_scope: 'all',
                        pupil_ids: [],
                        max_uses: '',
                        max_uses_per_pupil: '',
                        starts_at: '',
                        expires_at: '',
                        send_notification: true,
                    });
                    setShowCreateForm(false);
                },
                onError: (errors) => {
                    const first = Object.values(errors)[0];
                    toast.error(typeof first === 'string' ? first : 'Failed to create promo code.');
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const handleToggle = (promo: PromoCodeItem) => {
        setBusyId(promo.id);
        router.patch(
            toggle.url(promo.id),
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        promo.is_active
                            ? `Paused ${promo.code}`
                            : `Activated ${promo.code}`,
                    ),
                onError: () => toast.error('Could not update promo code status.'),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleShare = (promo: PromoCodeItem) => {
        setBusyId(promo.id);
        router.post(
            share.url(promo.id),
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success(`Shared ${promo.code} notifications.`),
                onError: () => toast.error('Could not share notifications.'),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleDelete = (promo: PromoCodeItem) => {
        setBusyId(promo.id);
        router.delete(destroy.url(promo.id), {
            preserveScroll: true,
            onSuccess: () =>
                toast.success(
                    promo.used_count > 0
                        ? `Paused ${promo.code} (existing redemptions preserved).`
                        : `Deleted ${promo.code}.`,
                ),
            onError: () => toast.error('Could not remove promo code.'),
            onFinish: () => setBusyId(null),
        });
    };

    return (
        <>
            <Head title={t('promo.page_title')} />

            <div className="mx-auto w-full min-w-0 max-w-7xl space-y-8 p-4 md:p-8">
                {/* Header Hero */}
                <div className="relative overflow-hidden rounded-3xl bg-brand-navy p-8 text-white shadow-xl shadow-brand-navy/10">
                    <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="flex items-center gap-4">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10">
                                <Ticket className="h-7 w-7 text-amber-300" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                                    {t('promo.hero_title')}
                                </h1>
                                <p className="mt-1 text-sm text-white/80">
                                    {t('promo.hero_desc')}
                                </p>
                            </div>
                        </div>
                        <Button
                            type="button"
                            onClick={() => setShowCreateForm((prev) => !prev)}
                            className="gap-2 bg-amber-400 text-slate-950 hover:bg-amber-300"
                        >
                            {showCreateForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                            {showCreateForm ? t('promo.btn_close_builder') : t('promo.btn_new')}
                        </Button>
                    </div>
                </div>

                {/* KPI Row */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>{t('promo.kpi_total')}</CardDescription>
                            <CardTitle className="text-2xl tabular-nums">{summary.total}</CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {t('promo.kpi_pinned', { count: summary.teacherPinned })}
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>{t('promo.kpi_active')}</CardDescription>
                            <CardTitle className="text-2xl tabular-nums text-emerald-600 dark:text-emerald-400">
                                {summary.activeNow}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {t('promo.kpi_active_desc')}
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>{t('promo.kpi_redemptions')}</CardDescription>
                            <CardTitle className="text-2xl tabular-nums">{summary.totalRedemptions}</CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {t('promo.kpi_redemptions_desc')}
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>{t('promo.kpi_policy')}</CardDescription>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                                {t('promo.kpi_policy_title')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {t('promo.kpi_policy_desc')}
                        </CardContent>
                    </Card>
                </div>

                {/* Create Builder */}
                {showCreateForm && (
                    <Card className="border-amber-200/70 shadow-sm dark:border-amber-500/20">
                        <CardHeader>
                            <CardTitle>{t('promo.builder_title')}</CardTitle>
                            <CardDescription>
                                {t('promo.builder_desc')}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleCreateSubmit} className="space-y-6">
                                {/* Row 1: Code, Title, Description */}
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                    <div className="space-y-2">
                                        <Label htmlFor="promo-code-input">{t('promo.field_code')}</Label>
                                        <div className="flex gap-2">
                                            <Input
                                                id="promo-code-input"
                                                placeholder="e.g. ALI20 or SPRING50K"
                                                value={form.code}
                                                onChange={(e) =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        code: e.target.value.toUpperCase().replace(/[^A-Z0-9._!@#*:+\-/]/g, ''),
                                                    }))
                                                }
                                                maxLength={32}
                                                className="font-mono uppercase"
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() =>
                                                    setForm((prev) => ({ ...prev, code: generateRandomCode() }))
                                                }
                                                title="Generate random code"
                                            >
                                                <RefreshCw className="h-4 w-4" />
                                            </Button>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {t('promo.field_code_hint')}
                                        </p>
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="promo-title-input">{t('promo.field_title')}</Label>
                                        <Input
                                            id="promo-title-input"
                                            placeholder="e.g. Ali's Speaking Club Offer"
                                            value={form.title}
                                            onChange={(e) =>
                                                setForm((prev) => ({ ...prev, title: e.target.value }))
                                            }
                                            maxLength={120}
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="promo-desc-input">{t('promo.field_desc')}</Label>
                                        <Input
                                            id="promo-desc-input"
                                            placeholder={t('promo.field_desc_ph')}
                                            value={form.description}
                                            onChange={(e) =>
                                                setForm((prev) => ({ ...prev, description: e.target.value }))
                                            }
                                            maxLength={500}
                                        />
                                    </div>
                                </div>

                                {/* Row 2: Optional Discount Toggle + Discount Type, Value, Funding Mode */}
                                <div className="space-y-4 rounded-2xl border p-4">
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                            <Label className="text-sm font-semibold">{t('promo.mode_label')}</Label>
                                            <p className="text-xs text-muted-foreground">
                                                {t('promo.mode_desc')}
                                            </p>
                                        </div>
                                        <div
                                            role="group"
                                            aria-label={t('promo.mode_label')}
                                            className="inline-grid grid-cols-2 rounded-xl border bg-muted/40 p-1"
                                        >
                                            <button
                                                type="button"
                                                aria-pressed={form.apply_discount}
                                                onClick={() =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        apply_discount: true,
                                                    }))
                                                }
                                                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                                                    form.apply_discount
                                                        ? 'bg-brand-navy text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                                                        : 'text-muted-foreground hover:text-foreground'
                                                }`}
                                            >
                                                {t('promo.mode_discount')}
                                            </button>
                                            <button
                                                type="button"
                                                aria-pressed={!form.apply_discount}
                                                onClick={() =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        apply_discount: false,
                                                    }))
                                                }
                                                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                                                    !form.apply_discount
                                                        ? 'bg-brand-navy text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                                                        : 'text-muted-foreground hover:text-foreground'
                                                }`}
                                            >
                                                {t('promo.mode_tracking')}
                                            </button>
                                        </div>
                                    </div>

                                    {form.apply_discount ? (
                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                            <div className="space-y-2">
                                                <Label>{t('promo.discount_format')}</Label>
                                                <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        discount_type: 'percent',
                                                        discount_value:
                                                            Number(prev.discount_value) > 100
                                                                ? '20'
                                                                : prev.discount_value,
                                                    }))
                                                }
                                                className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                                                    form.discount_type === 'percent'
                                                        ? 'border-brand-navy bg-brand-navy text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                                        : 'border-border bg-background hover:bg-muted'
                                                }`}
                                            >
                                                {t('promo.format_percent')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        discount_type: 'fixed_uzs',
                                                        discount_value:
                                                            Number(prev.discount_value) <= 100
                                                                ? '25000'
                                                                : prev.discount_value,
                                                    }))
                                                }
                                                className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                                                    form.discount_type === 'fixed_uzs'
                                                        ? 'border-brand-navy bg-brand-navy text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                                        : 'border-border bg-background hover:bg-muted'
                                                }`}
                                            >
                                                {t('promo.format_fixed')}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="promo-value-input">
                                            {form.discount_type === 'percent' ? t('promo.value_percent') : t('promo.value_fixed')}
                                        </Label>
                                        <Input
                                            id="promo-value-input"
                                            type="number"
                                            min={1}
                                            max={form.discount_type === 'percent' ? 100 : 10000000}
                                            required
                                            value={form.discount_value}
                                            onChange={(e) =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    discount_value: e.target.value,
                                                }))
                                            }
                                            className="tabular-nums"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label>{t('promo.settlement_label')}</Label>
                                        <div className="grid grid-cols-1 gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        funding_mode: 'platform_funded',
                                                    }))
                                                }
                                                className={`rounded-2xl border px-3 py-2 text-left text-xs transition ${
                                                    form.funding_mode === 'platform_funded'
                                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-400 dark:bg-emerald-950/40 dark:text-emerald-100'
                                                        : 'border-border bg-background hover:bg-muted'
                                                }`}
                                            >
                                                <div className="font-semibold">
                                                    {t('promo.settlement_platform')}
                                                </div>
                                                <div className="text-[11px] opacity-80">
                                                    {t('promo.settlement_platform_desc')}
                                                </div>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        funding_mode: 'shared_split',
                                                    }))
                                                }
                                                className={`rounded-2xl border px-3 py-2 text-left text-xs transition ${
                                                    form.funding_mode === 'shared_split'
                                                        ? 'border-brand-navy bg-brand-navy/5 text-foreground dark:border-amber-400 dark:bg-amber-400/10'
                                                        : 'border-border bg-background hover:bg-muted'
                                                }`}
                                            >
                                                <div className="font-semibold">
                                                    {t('promo.settlement_shared')}
                                                </div>
                                                    <div className="text-[11px] opacity-80">
                                                        {t('promo.settlement_shared_desc')}
                                                    </div>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                    ) : (
                                        <p className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                                            {t('promo.mode_tracking_note')}
                                        </p>
                                    )}
                                </div>

                                {/* Optional Partner Learning Center Link */}
                                {partnerOrganizations.length > 0 && (
                                    <div className="space-y-3 rounded-2xl border p-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <Label className="text-sm font-semibold">{t('promo.partner_center_opt')}</Label>
                                                <p className="text-xs text-muted-foreground">
                                                    {t('promo.partner_center_desc')}
                                                </p>
                                            </div>
                                            {form.partner_organization_ids.length > 0 && (
                                                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                                                    {t('promo.centers_linked', { count: form.partner_organization_ids.length })}
                                                </span>
                                            )}
                                        </div>
                                        {partnerOrganizations.length > 5 && (
                                            <div className="relative">
                                                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                                <Input
                                                    placeholder={t('promo.filter_centers')}
                                                    value={centerSearch}
                                                    onChange={(e) => setCenterSearch(e.target.value)}
                                                    className="pl-9"
                                                />
                                            </div>
                                        )}
                                        <div className="flex flex-wrap gap-2">
                                            {filteredCenters.map((center) => {
                                                const selected = form.partner_organization_ids.includes(center.id);
                                                return (
                                                    <button
                                                        key={center.id}
                                                        type="button"
                                                        onClick={() =>
                                                            setForm((prev) => ({
                                                                ...prev,
                                                                partner_organization_ids: toggleIdInList(
                                                                    prev.partner_organization_ids,
                                                                    center.id,
                                                                ),
                                                            }))
                                                        }
                                                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                                                            selected
                                                                ? 'border-brand-navy bg-brand-navy text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                                                : 'border-border bg-background hover:bg-muted'
                                                        }`}
                                                    >
                                                        <Building2 className="h-3.5 w-3.5" />
                                                        <span>{center.name}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Row 3: Teacher Scope & Pupil Scope */}
                                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                                    {/* Teacher Scope */}
                                    <div className="space-y-3 rounded-2xl border p-4">
                                        <div>
                                            <Label className="text-sm font-semibold">{t('promo.teacher_elig')}</Label>
                                            <p className="text-xs text-muted-foreground">
                                                {t('promo.teacher_elig_desc')}
                                            </p>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {[
                                                { key: 'specific', label: t('promo.scope_specific_teachers') },
                                                { key: 'all', label: t('promo.scope_all_teachers') },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.key}
                                                    type="button"
                                                    onClick={() =>
                                                        setForm((prev) => ({
                                                            ...prev,
                                                            teacher_scope: opt.key as 'all' | 'specific',
                                                        }))
                                                    }
                                                    className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                                                        form.teacher_scope === opt.key
                                                            ? 'border-brand-navy bg-brand-navy text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                                            : 'border-border bg-background hover:bg-muted'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>

                                        {form.teacher_scope === 'specific' && (
                                            <div className="space-y-2">
                                                <div className="relative">
                                                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                                    <Input
                                                        placeholder={t('promo.filter_teachers')}
                                                        value={teacherSearch}
                                                        onChange={(e) => setTeacherSearch(e.target.value)}
                                                        className="pl-9"
                                                    />
                                                </div>
                                                <div className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border p-2">
                                                    {filteredTeachers.length === 0 ? (
                                                        <p className="p-2 text-xs text-muted-foreground">
                                                            {t('promo.no_teachers')}
                                                        </p>
                                                    ) : (
                                                        filteredTeachers.map((teacher) => {
                                                            const checked = form.teacher_ids.includes(teacher.id);
                                                            return (
                                                                <label
                                                                    key={teacher.id}
                                                                    className={`flex cursor-pointer items-center justify-between rounded-sm px-2.5 py-1.5 text-xs transition ${
                                                                        checked
                                                                            ? 'bg-amber-50 dark:bg-amber-500/10'
                                                                            : 'hover:bg-muted/60'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={checked}
                                                                            onChange={() =>
                                                                                setForm((prev) => ({
                                                                                    ...prev,
                                                                                    teacher_ids: toggleIdInList(
                                                                                        prev.teacher_ids,
                                                                                        teacher.id,
                                                                                    ),
                                                                                }))
                                                                            }
                                                                            className="rounded border-border"
                                                                        />
                                                                        <span className="truncate font-medium">
                                                                            {teacher.full_name}
                                                                        </span>
                                                                    </div>
                                                                    <span className="shrink-0 tabular-nums text-muted-foreground">
                                                                        {teacher.price ? formatUzs(teacher.price) : 'Free'}
                                                                    </span>
                                                                </label>
                                                            );
                                                        })
                                                    )}
                                                </div>
                                                <p className="text-xs text-muted-foreground tabular-nums">
                                                    {t('promo.teachers_selected', { count: form.teacher_ids.length })}
                                                </p>
                                            </div>
                                        )}

                                        {form.teacher_scope === 'centers' && (
                                            <div className="space-y-2">
                                                <div className="relative">
                                                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                                    <Input
                                                        placeholder="Filter active learning centers..."
                                                        value={centerSearch}
                                                        onChange={(e) => setCenterSearch(e.target.value)}
                                                        className="pl-9"
                                                    />
                                                </div>
                                                <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border p-2">
                                                    {filteredCenters.length === 0 ? (
                                                        <p className="p-2 text-xs text-muted-foreground">
                                                            No active centers found.
                                                        </p>
                                                    ) : (
                                                        filteredCenters.map((org) => {
                                                            const checked = form.partner_organization_ids.includes(
                                                                org.id,
                                                            );
                                                            return (
                                                                <label
                                                                    key={org.id}
                                                                    className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition ${
                                                                        checked
                                                                            ? 'bg-amber-50 dark:bg-amber-500/10'
                                                                            : 'hover:bg-muted/60'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={checked}
                                                                            onChange={() =>
                                                                                setForm((prev) => ({
                                                                                    ...prev,
                                                                                    partner_organization_ids:
                                                                                        toggleIdInList(
                                                                                            prev.partner_organization_ids,
                                                                                            org.id,
                                                                                        ),
                                                                                }))
                                                                            }
                                                                            className="rounded border-border"
                                                                        />
                                                                        <span className="font-medium">{org.name}</span>
                                                                    </div>
                                                                </label>
                                                            );
                                                        })
                                                    )}
                                                </div>
                                                <p className="text-xs text-muted-foreground tabular-nums">
                                                    {form.partner_organization_ids.length} center(s) selected
                                                </p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Pupil Scope */}
                                    <div className="space-y-3 rounded-2xl border p-4">
                                        <div>
                                            <Label className="text-sm font-semibold">{t('promo.student_elig')}</Label>
                                            <p className="text-xs text-muted-foreground">
                                                {t('promo.student_elig_desc')}
                                            </p>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {[
                                                { key: 'all', label: t('promo.scope_any_student') },
                                                { key: 'specific', label: t('promo.scope_specific_students') },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.key}
                                                    type="button"
                                                    onClick={() =>
                                                        setForm((prev) => ({
                                                            ...prev,
                                                            pupil_scope: opt.key as 'all' | 'specific',
                                                        }))
                                                    }
                                                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                                                        form.pupil_scope === opt.key
                                                            ? 'border-brand-navy bg-brand-navy text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                                            : 'border-border bg-background hover:bg-muted'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>

                                        {form.pupil_scope === 'specific' ? (
                                            <div className="space-y-2">
                                                <div className="relative">
                                                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                                    <Input
                                                        placeholder={t('promo.filter_students')}
                                                        value={pupilSearch}
                                                        onChange={(e) => setPupilSearch(e.target.value)}
                                                        className="pl-9"
                                                    />
                                                </div>
                                                <div className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border p-2">
                                                    {filteredPupils.length === 0 ? (
                                                        <p className="p-2 text-xs text-muted-foreground">
                                                            {t('promo.no_students')}
                                                        </p>
                                                    ) : (
                                                        filteredPupils.map((pupil) => {
                                                            const checked = form.pupil_ids.includes(pupil.id);
                                                            return (
                                                                <label
                                                                    key={pupil.id}
                                                                    className={`flex cursor-pointer items-center justify-between rounded-sm px-2.5 py-1.5 text-xs transition ${
                                                                        checked
                                                                            ? 'bg-amber-50 dark:bg-amber-500/10'
                                                                            : 'hover:bg-muted/60'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={checked}
                                                                            onChange={() =>
                                                                                setForm((prev) => ({
                                                                                    ...prev,
                                                                                    pupil_ids: toggleIdInList(
                                                                                        prev.pupil_ids,
                                                                                        pupil.id,
                                                                                    ),
                                                                                }))
                                                                            }
                                                                            className="rounded border-border"
                                                                        />
                                                                        <span className="truncate font-medium">
                                                                            {pupil.full_name}
                                                                        </span>
                                                                    </div>
                                                                    <span className="truncate pl-2 text-muted-foreground">
                                                                        {pupil.email}
                                                                    </span>
                                                                </label>
                                                            );
                                                        })
                                                    )}
                                                </div>
                                                <p className="text-xs text-muted-foreground tabular-nums">
                                                    {t('promo.students_selected', { count: form.pupil_ids.length })}
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="rounded-2xl bg-muted/50 p-3 text-xs text-muted-foreground">
                                                {t('promo.open_students_note')}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Row 4: Limits & Schedule */}
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="max-uses-input">{t('promo.max_uses')}</Label>
                                        <Input
                                            id="max-uses-input"
                                            type="number"
                                            min={1}
                                            placeholder={t('promo.unlimited')}
                                            value={form.max_uses}
                                            onChange={(e) =>
                                                setForm((prev) => ({ ...prev, max_uses: e.target.value }))
                                            }
                                            className="tabular-nums"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="max-uses-pupil-input">{t('promo.max_uses_pupil')}</Label>
                                        <Input
                                            id="max-uses-pupil-input"
                                            type="number"
                                            min={1}
                                            max={100}
                                            placeholder={t('promo.unlimited')}
                                            value={form.max_uses_per_pupil}
                                            onChange={(e) =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    max_uses_per_pupil: e.target.value,
                                                }))
                                            }
                                            className="tabular-nums"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="starts-at-input">{t('promo.starts_at')}</Label>
                                        <Input
                                            id="starts-at-input"
                                            type="datetime-local"
                                            value={form.starts_at}
                                            onChange={(e) =>
                                                setForm((prev) => ({ ...prev, starts_at: e.target.value }))
                                            }
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="expires-at-input">{t('promo.expires_at')}</Label>
                                        <Input
                                            id="expires-at-input"
                                            type="datetime-local"
                                            value={form.expires_at}
                                            onChange={(e) =>
                                                setForm((prev) => ({ ...prev, expires_at: e.target.value }))
                                            }
                                        />
                                    </div>
                                </div>

                                {/* Submit Bar */}
                                <div className="flex flex-col gap-4 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                                        <input
                                            type="checkbox"
                                            checked={form.send_notification}
                                            onChange={(e) =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    send_notification: e.target.checked,
                                                }))
                                            }
                                            className="rounded border-border"
                                        />
                                        <span>
                                            {t('promo.notify_now')}
                                        </span>
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setShowCreateForm(false)}
                                        >
                                            {t('partners.btn_cancel')}
                                        </Button>
                                        <Button type="submit" disabled={submitting} className="gap-2">
                                            <Ticket className="h-4 w-4" />
                                            {submitting ? t('promo.btn_creating') : t('promo.btn_create')}
                                        </Button>
                                    </div>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                )}

                {/* Filter & List */}
                <Card>
                    <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle>{t('promo.dir_title')}</CardTitle>
                            <CardDescription>
                                {t('promo.dir_desc')}
                            </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder={t('promo.search_ph')}
                                    value={listSearch}
                                    onChange={(e) => setListSearch(e.target.value)}
                                    className="w-56 pl-9"
                                />
                            </div>
                            <div className="flex rounded-xl border p-0.5 text-xs">
                                {[
                                    { key: 'all', label: t('promo.filter_all') },
                                    { key: 'active', label: t('promo.filter_active') },
                                    { key: 'scheduled', label: t('promo.filter_scheduled') },
                                    { key: 'paused', label: t('promo.filter_paused') },
                                    { key: 'ended', label: t('promo.filter_ended') },
                                ].map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() =>
                                            setStatusFilter(
                                                tab.key as 'all' | 'active' | 'scheduled' | 'paused' | 'ended',
                                            )
                                        }
                                        className={`rounded-lg px-2.5 py-1 font-medium transition ${
                                            statusFilter === tab.key
                                                ? 'bg-brand-navy text-white dark:bg-amber-400 dark:text-slate-950'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {filteredPromoCodes.length === 0 ? (
                            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-12 text-center">
                                <Ticket className="mb-3 h-10 w-10 text-muted-foreground/60" />
                                <p className="font-medium">{t('promo.empty_title')}</p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {t('promo.empty_desc')}
                                </p>
                                {!showCreateForm && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        className="mt-4 gap-2"
                                        onClick={() => setShowCreateForm(true)}
                                    >
                                        <Plus className="h-4 w-4" />
                                        {t('promo.btn_create_first')}
                                    </Button>
                                )}
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {filteredPromoCodes.map((promo) => (
                                    <div
                                        key={promo.id}
                                        className="flex flex-col gap-4 rounded-2xl border p-4 transition hover:border-border/80 lg:flex-row lg:items-center lg:justify-between"
                                    >
                                        <div className="min-w-0 space-y-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyCode(promo.code)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy/10 px-2.5 py-1 font-mono text-sm font-bold text-brand-navy transition hover:bg-brand-navy/20 dark:bg-amber-400/15 dark:text-amber-300"
                                                    title="Copy promo code"
                                                >
                                                    {promo.code}
                                                    <Copy className="h-3.5 w-3.5" />
                                                </button>

                                                <Badge variant="secondary" className="tabular-nums font-semibold">
                                                    {promo.discount_label}
                                                </Badge>

                                                {(promo.has_discount ?? promo.discount_value > 0) && (
                                                    <Badge
                                                        variant="outline"
                                                        className={
                                                            promo.funding_mode === 'platform_funded'
                                                                ? 'border-emerald-300 text-emerald-700 dark:border-emerald-700 dark:text-emerald-300'
                                                                : 'border-amber-300 text-amber-800 dark:border-amber-700 dark:text-amber-300'
                                                        }
                                                    >
                                                        {promo.funding_mode === 'platform_funded'
                                                            ? t('promo.badge_platform')
                                                            : t('promo.badge_shared')}
                                                    </Badge>
                                                )}

                                                {promo.is_currently_available ? (
                                                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                                                        <CheckCircle2 className="mr-1 h-3 w-3" />
                                                        {t('promo.badge_active')}
                                                    </Badge>
                                                ) : !promo.is_active ? (
                                                    <Badge variant="outline" className="text-muted-foreground">
                                                        {t('promo.badge_paused')}
                                                    </Badge>
                                                ) : promo.is_scheduled ? (
                                                    <Badge className="bg-sky-600 text-white hover:bg-sky-600">
                                                        {t('promo.badge_scheduled')}
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="destructive">{t('promo.badge_expired')}</Badge>
                                                )}

                                                {promo.title && (
                                                    <span className="truncate text-sm font-medium">
                                                        {promo.title}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                                <span className="inline-flex items-center gap-1">
                                                    {promo.teacher_scope === 'centers' ? (
                                                        <Building2 className="h-3.5 w-3.5" />
                                                    ) : (
                                                        <Users className="h-3.5 w-3.5" />
                                                    )}
                                                    {promo.teacher_scope === 'all' && t('promo.all_verified_teachers')}
                                                    {promo.teacher_scope === 'specific' &&
                                                        `${t('partners.detail_col_teacher')}: ${promo.teachers.map((t) => t.full_name).join(', ')}`}
                                                    {promo.teacher_scope === 'centers' &&
                                                        `${t('partners.col_ledger_center')}: ${promo.partner_organizations.map((o) => o.name).join(', ')}`}
                                                </span>

                                                {promo.partner_organizations.length > 0 && promo.teacher_scope !== 'centers' && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Building2 className="h-3.5 w-3.5" />
                                                        Partner: {promo.partner_organizations.map((o) => o.name).join(', ')}
                                                    </span>
                                                )}

                                                <span>
                                                    Students:{' '}
                                                    {promo.pupil_scope === 'all'
                                                        ? t('promo.students_open')
                                                        : promo.pupils.map((p) => p.full_name).join(', ')}
                                                </span>

                                                <span className="tabular-nums">
                                                    Uses: {promo.used_count} / {promo.max_uses ?? '∞'} ({promo.max_uses_per_pupil ?? '∞'}/student)
                                                </span>

                                                {promo.starts_at && promo.is_scheduled && (
                                                    <span className="tabular-nums">
                                                        Starts: {formatDate(promo.starts_at)}
                                                    </span>
                                                )}

                                                {promo.expires_at && (
                                                    <span className="tabular-nums">
                                                        Expires: {formatDate(promo.expires_at)}
                                                    </span>
                                                )}

                                                {promo.last_shared_at && (
                                                    <span className="tabular-nums">
                                                        Shared: {formatDate(promo.last_shared_at)}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                                            {(promo.teacher_scope !== 'all' || promo.pupil_scope === 'specific') && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={busyId === promo.id}
                                                    onClick={() => handleShare(promo)}
                                                    className="gap-1.5"
                                                >
                                                    <Send className="h-3.5 w-3.5" />
                                                    {t('promo.btn_notify')}
                                                </Button>
                                            )}

                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={busyId === promo.id}
                                                onClick={() => handleToggle(promo)}
                                                className="gap-1.5"
                                            >
                                                {promo.is_active ? (
                                                    <>
                                                        <PauseCircle className="h-3.5 w-3.5" />
                                                        {t('promo.btn_pause')}
                                                    </>
                                                ) : (
                                                    <>
                                                        <PlayCircle className="h-3.5 w-3.5" />
                                                        {t('promo.btn_resume')}
                                                    </>
                                                )}
                                            </Button>

                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                disabled={busyId === promo.id}
                                                onClick={() => handleDelete(promo)}
                                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                title={
                                                    promo.used_count > 0
                                                        ? 'Pause promo code (redemptions exist)'
                                                        : 'Delete promo code'
                                                }
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </>
    );
}

