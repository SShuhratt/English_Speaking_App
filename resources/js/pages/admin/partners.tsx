import { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Building2,
    CheckCircle2,
    ChevronRight,
    Clock,
    Copy,
    Crown,
    Download,
    Edit,
    GraduationCap,
    Plus,
    RefreshCw,
    Search,
    Ticket,
    Trash2,
    Users,
    Wallet,
    X,
    XCircle,
    AlertTriangle,
} from 'lucide-react';
import AdminPagination, { PaginationLink } from '@/components/AdminPagination';
import {
    activatePassBatch,
    activateVoucherBatch,
    confirmRetailPass,
    destroyStaff,
    exportPayoutCsv,
    generatePayouts,
    index as partnersIndex,
    markPayoutPaid,
    rejectRetailPass,
    storePartner,
    storePassBatch,
    storeStaff,
    storeVoucherBatch,
    syncCompletedAppointments,
    toggleStaffStatus,
    updateMonetizationSettings,
    updatePartner,
    voidUnstartedAppointment,
} from '@/actions/App/Http/Controllers/AdminPartnerController';
import { toast } from 'sonner';
import { useTranslation } from '@/hooks/use-translation';

interface LinkedPromoCode {
    id: string;
    code: string;
    title: string | null;
    discount_label: string;
    has_discount?: boolean;
    is_active: boolean;
    is_scheduled?: boolean;
    is_currently_available: boolean;
    used_count?: number;
}

interface PromoTeacherBreakdown {
    id: string;
    full_name: string;
    email: string;
    sessions_count: number;
    total_duration_minutes: number;
    teacher_earnings_uzs: number;
    partner_income_uzs: number;
    promo_codes: string[];
}

interface PromoStudentBreakdown {
    id: string;
    full_name: string;
    email: string;
    sessions_count: number;
    total_duration_minutes: number;
    paid_total_uzs: number;
    partner_income_uzs: number;
    promo_codes: string[];
}

interface VerifiedTeacherOption {
    id: string;
    full_name: string;
    email: string;
    price: number;
}

interface PartnerOrg {
    id: string;
    name: string;
    legal_name: string;
    legal_type: 'mchj' | 'yatt';
    inn_stir?: string | null;
    bank_account?: string | null;
    bank_mfo?: string | null;
    bank_name?: string | null;
    contact_phone?: string | null;
    contact_email?: string | null;
    partner_code: string;
    commission_rate_bps: number;
    contract_number?: string | null;
    notes?: string | null;
    status: 'active' | 'paused' | 'terminated';
    attributions_count: number;
    voucher_batches_count: number;
    staff_memberships_count?: number;
    staff_memberships?: StaffMembership[];
    accrued_balance_uzs?: number | null;
    paid_total_uzs?: number | null;
    linked_promo_codes?: LinkedPromoCode[];
    bound_teacher_ids?: string[];
    total_teachers?: number;
    total_students?: number;
    related_sessions_count?: number;
    related_duration_minutes?: number;
    calculated_income_uzs?: number;
    promo_teachers_breakdown?: PromoTeacherBreakdown[];
    promo_students_breakdown?: PromoStudentBreakdown[];
}

interface StaffMembership {
    id: string;
    staff_role: 'director' | 'manager' | 'accountant';
    is_active: boolean;
    user?: {
        id: string;
        full_name: string;
        email: string;
        phone_number?: string | null;
    };
}

interface PartnerVoucherItem {
    id: string;
    code: string;
    status: 'available' | 'redeemed' | 'expired' | 'voided';
}

interface VoucherBatch {
    id: string;
    title: string;
    bundle_type: 'mock_speaking' | 'lesson_1on1';
    lesson_duration_minutes: number;
    max_lesson_price_uzs: number;
    unit_face_value_uzs: number;
    wholesale_discount_percent: number;
    unit_wholesale_price_uzs: number;
    quantity: number;
    total_paid_upfront_uzs: number;
    payment_status: 'pending' | 'paid' | 'cancelled';
    valid_until: string;
    available_count: number;
    redeemed_count: number;
    expired_count: number;
    partner_organization?: { id: string; name: string; partner_code: string };
    vouchers: PartnerVoucherItem[];
}

interface CommissionEntry {
    id: string;
    entry_source: 'direct_lesson' | 'package_lesson' | 'b2c_partner_pass';
    meeting_started: boolean;
    gross_lesson_value: number;
    gateway_fee_bps: number;
    gateway_fee_amount: number;
    net_cash_basis: number;
    teacher_amount: number;
    platform_amount: number;
    partner_amount: number;
    status: 'accrued' | 'included_in_payout' | 'paid' | 'voided';
    accrued_at: string;
    partner_organization?: { id: string; name: string; partner_code: string };
    pupil?: { id: string; full_name: string; email: string };
    teacher?: { id: string; full_name: string };
    appointment?: {
        id: string;
        start_at: string;
        end_at: string;
        duration_minutes: number;
        meeting_started: boolean;
        status: string;
        completion_voided_at?: string | null;
    };
}

interface UnstartedAppointment {
    id: string;
    start_at: string;
    end_at: string;
    duration_minutes: number;
    price: number;
    is_package_booking: boolean;
    pupil?: { id: string; full_name: string; email: string };
    teacher?: { id: string; full_name: string; email: string };
    partner_commission_entry?: {
        id: string;
        partner_amount: number;
        status: string;
    } | null;
}

interface PartnerPayoutItem {
    id: string;
    period_year: number;
    period_month: number;
    total_lessons_count: number;
    total_net_cash_gmv: number;
    total_commission_amount: number;
    didox_document_id?: string | null;
    payment_reference?: string | null;
    status: 'draft' | 'invoiced' | 'paid' | 'cancelled';
    paid_at?: string | null;
    partner_organization?: {
        id: string;
        name: string;
        legal_name: string;
        inn_stir?: string | null;
        bank_account?: string | null;
        bank_mfo?: string | null;
    };
}

interface Paginated<T> {
    data: T[];
    links: PaginationLink[];
    from?: number | null;
    to?: number | null;
    total: number;
    per_page?: number;
    current_page?: number;
    last_page?: number;
}

interface PartnerPassItem {
    id: string;
    activation_code?: string | null;
    status: string;
    source: string;
    gross_amount: number;
    net_cash_amount: number;
    duration_days: number;
    payment_status: string;
    receipt_path?: string | null;
    receipt_data?: { note?: string; submitted_at?: string } | null;
    created_at: string;
    user?: { id: string; full_name: string; email: string; phone_number?: string };
    partner_organization?: { id: string; name: string; partner_code: string };
}

interface PartnerPassBatchItem {
    id: string;
    title: string;
    duration_days: number;
    unit_retail_price_uzs: number;
    unit_wholesale_price_uzs: number;
    quantity: number;
    total_paid_upfront_uzs: number;
    payment_status: 'pending' | 'paid' | 'cancelled';
    unclaimed_count: number;
    active_count: number;
    expired_count: number;
    partner_organization?: { id: string; name: string; partner_code: string };
    passes: PartnerPassItem[];
}

interface PricingConfig {
    partner_pass_b2c_price_uzs: number;
    partner_pass_b2b_default_price_uzs: number;
    partner_pass_b2b_min_price_uzs: number;
    partner_pass_default_days: number;
    p2p_free_daily_minutes: number;
    p2p_attributed_daily_minutes: number;
}

interface Props {
    partners: PartnerOrg[];
    allPromoCodes?: LinkedPromoCode[];
    verifiedTeachers?: VerifiedTeacherOption[];
    batches: VoucherBatch[];
    passBatches: PartnerPassBatchItem[];
    pendingRetailPasses: PartnerPassItem[];
    pricingConfig: PricingConfig;
    commissionEntries: Paginated<CommissionEntry>;
    unstartedReviewAppointments: UnstartedAppointment[];
    payouts: Paginated<PartnerPayoutItem>;
    summary: {
        active_partners: number;
        attributed_pupils: number;
        total_accrued_uzs: number;
        total_paid_uzs: number;
        unstarted_completed_count: number;
        track_b2_upfront_uzs: number;
        track_b1_upfront_uzs: number;
        active_partner_passes: number;
        pending_retail_passes_count: number;
        minimum_payout_uzs: number;
        gateway_fee_percent: number;
    };
    meetingFilter: 'all' | 'started' | 'unstarted';
    partnerPassEnabled?: boolean;
    prepaidVouchersEnabled?: boolean;
}

const formatUzs = (amount: number | null | undefined): string =>
    `${new Intl.NumberFormat('en-US').format(amount ?? 0)} UZS`;

const formatDuration = (minutes: number | null | undefined): string => {
    const total = Math.max(0, Math.round(minutes ?? 0));
    if (total === 0) return '0m';
    const hrs = Math.floor(total / 60);
    const mins = total % 60;
    if (hrs === 0) return `${mins}m`;
    if (mins === 0) return `${hrs}h`;
    return `${hrs}h ${mins}m`;
};

const VerifiedTeacherSelector = ({
    teachers,
    selectedIds,
    onToggle,
    label,
    searchPlaceholder,
    emptyText,
}: {
    teachers: VerifiedTeacherOption[];
    selectedIds: string[];
    onToggle: (teacherId: string) => void;
    label: string;
    searchPlaceholder: string;
    emptyText: string;
}) => {
    const [search, setSearch] = useState('');
    const normalized = search.trim().toLowerCase();
    const filtered = normalized
        ? teachers.filter(
              (teacher) =>
                  teacher.full_name.toLowerCase().includes(normalized) ||
                  teacher.email.toLowerCase().includes(normalized),
          )
        : teachers;

    return (
        <div className="min-w-0 space-y-2 md:col-span-3">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <Label>{label}</Label>
                {teachers.length > 0 && (
                    <div className="relative w-full min-w-0 sm:w-80">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={searchPlaceholder}
                            className="h-8 pl-8 pr-7 text-xs"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch('')}
                                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                aria-label="Clear search"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                )}
            </div>
            {teachers.length === 0 ? (
                <p className="rounded-2xl border border-dashed p-3 text-xs text-muted-foreground">
                    {emptyText}
                </p>
            ) : (
                <div className="max-h-60 w-full min-w-0 divide-y overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border bg-background">
                    {filtered.map((teacher) => {
                        const selected = selectedIds.includes(teacher.id);
                        return (
                            <label
                                key={teacher.id}
                                className={`flex min-w-0 cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition ${
                                    selected
                                        ? 'bg-brand-navy/5 text-foreground dark:bg-amber-400/10'
                                        : 'hover:bg-muted/60'
                                }`}
                            >
                                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                                    <input
                                        type="checkbox"
                                        checked={selected}
                                        onChange={() => onToggle(teacher.id)}
                                        className="h-4 w-4 shrink-0 rounded border-border accent-brand-navy dark:accent-amber-400"
                                    />
                                    <span className="truncate font-semibold text-foreground">
                                        {teacher.full_name}
                                    </span>
                                </span>
                                <span className="max-w-[48%] truncate text-right text-[11px] text-muted-foreground">
                                    {teacher.email}
                                </span>
                            </label>
                        );
                    })}
                    {filtered.length === 0 && (
                        <p className="px-3 py-3 text-center text-xs text-muted-foreground">
                            {emptyText}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
};

export default function AdminPartners({
    partners,
    allPromoCodes = [],
    verifiedTeachers = [],
    batches,
    passBatches = [],
    pendingRetailPasses = [],
    pricingConfig,
    commissionEntries,
    unstartedReviewAppointments,
    payouts,
    summary,
    meetingFilter,
    partnerPassEnabled = false,
    prepaidVouchersEnabled = false,
}: Props) {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<'partners' | 'ledger' | 'payouts' | 'vouchers' | 'passes'>('partners');
    const [showPartnerForm, setShowPartnerForm] = useState(false);
    const [editingPartner, setEditingPartner] = useState<PartnerOrg | null>(null);
    const [detailPartnerId, setDetailPartnerId] = useState<string | null>(null);
    const [detailViewMode, setDetailViewMode] = useState<'teachers' | 'students'>('teachers');
    const [batchTargetPartner, setBatchTargetPartner] = useState<PartnerOrg | null>(null);
    const [passTargetPartner, setPassTargetPartner] = useState<PartnerOrg | null>(null);
    const [voidTarget, setVoidTarget] = useState<UnstartedAppointment | null>(null);
    const [voidReason, setVoidReason] = useState('Teacher did not start the lesson on time');
    const [payoutModal, setPayoutModal] = useState<PartnerPayoutItem | null>(null);
    const [didoxId, setDidoxId] = useState('');
    const [paymentRef, setPaymentRef] = useState('');
    const [staffPartnerId, setStaffPartnerId] = useState<string | null>(null);
    const [staffForm, setStaffForm] = useState({
        full_name: '',
        email: '',
        phone_number: '',
        staff_role: 'manager' as 'director' | 'manager' | 'accountant',
        password: '',
    });

    const staffTargetPartner = staffPartnerId
        ? partners.find((p) => p.id === staffPartnerId) || null
        : null;

    const detailTargetPartner = detailPartnerId
        ? partners.find((p) => p.id === detailPartnerId) || null
        : null;

    const now = new Date();
    const [payoutYear, setPayoutYear] = useState(String(now.getFullYear()));
    const [payoutMonth, setPayoutMonth] = useState(String(now.getMonth() + 1));

    const [partnerForm, setPartnerForm] = useState({
        name: '',
        legal_name: '',
        legal_type: 'mchj',
        inn_stir: '',
        bank_account: '',
        bank_mfo: '',
        bank_name: '',
        contact_phone: '',
        contact_email: '',
        commission_rate_percent: '5',
        contract_number: '',
        notes: '',
        promo_code_ids: [] as string[],
        teacher_ids: [] as string[],
    });

    const [editPartnerForm, setEditPartnerForm] = useState({
        name: '',
        legal_name: '',
        legal_type: 'mchj' as 'mchj' | 'yatt',
        inn_stir: '',
        bank_account: '',
        bank_mfo: '',
        bank_name: '',
        contact_phone: '',
        contact_email: '',
        commission_rate_percent: '5',
        contract_number: '',
        status: 'active' as 'active' | 'paused' | 'terminated',
        notes: '',
        promo_code_ids: [] as string[],
        teacher_ids: [] as string[],
    });

    const [batchForm, setBatchForm] = useState({
        title: 'Official Speaking Mock Pack',
        bundle_type: 'mock_speaking',
        lesson_duration_minutes: '30',
        max_lesson_price_uzs: '60000',
        unit_face_value_uzs: '60000',
        wholesale_discount_percent: '15',
        quantity: '50',
        validity_days: '60',
        mark_paid: true,
    });

    const [settingsForm, setSettingsForm] = useState({
        partner_pass_b2c_price_uzs: String(pricingConfig?.partner_pass_b2c_price_uzs ?? 30000),
        partner_pass_b2b_default_price_uzs: String(pricingConfig?.partner_pass_b2b_default_price_uzs ?? 25000),
        partner_pass_b2b_min_price_uzs: String(pricingConfig?.partner_pass_b2b_min_price_uzs ?? 20000),
        partner_pass_default_days: String(pricingConfig?.partner_pass_default_days ?? 30),
        p2p_free_daily_minutes: String(pricingConfig?.p2p_free_daily_minutes ?? 60),
        p2p_attributed_daily_minutes: String(pricingConfig?.p2p_attributed_daily_minutes ?? 120),
    });

    const [passBatchForm, setPassBatchForm] = useState({
        title: 'Monthly Partner Pass Cohort',
        duration_days: String(pricingConfig?.partner_pass_default_days ?? 30),
        unit_wholesale_price_uzs: String(pricingConfig?.partner_pass_b2b_default_price_uzs ?? 25000),
        quantity: '30',
        mark_paid: true,
    });

    const copyText = (text: string, label: string) => {
        navigator.clipboard.writeText(text);
        toast.success(`${label} copied`);
    };

    const toggleIdInList = (list: string[], id: string): string[] =>
        list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

    const handleCreatePartner = (e: React.FormEvent) => {
        e.preventDefault();
        const ratePercent = Number(partnerForm.commission_rate_percent || 5);
        router.post(
            storePartner.url(),
            {
                name: partnerForm.name,
                legal_name: partnerForm.legal_name,
                legal_type: partnerForm.legal_type,
                inn_stir: partnerForm.inn_stir || null,
                bank_account: partnerForm.bank_account || null,
                bank_mfo: partnerForm.bank_mfo || null,
                bank_name: partnerForm.bank_name || null,
                contact_phone: partnerForm.contact_phone || null,
                contact_email: partnerForm.contact_email || null,
                commission_rate_bps: Math.round(ratePercent * 100),
                contract_number: partnerForm.contract_number || null,
                notes: partnerForm.notes || null,
                promo_code_ids: partnerForm.promo_code_ids,
                teacher_ids: partnerForm.teacher_ids,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Partner learning center registered');
                    setShowPartnerForm(false);
                    setPartnerForm({
                        name: '',
                        legal_name: '',
                        legal_type: 'mchj',
                        inn_stir: '',
                        bank_account: '',
                        bank_mfo: '',
                        bank_name: '',
                        contact_phone: '',
                        contact_email: '',
                        commission_rate_percent: '5',
                        contract_number: '',
                        notes: '',
                        promo_code_ids: [],
                        teacher_ids: [],
                    });
                },
                onError: (errors) => {
                    toast.error(Object.values(errors)[0] || 'Could not register partner center');
                },
            },
        );
    };

    const openEditPartner = (partner: PartnerOrg) => {
        setEditingPartner(partner);
        setEditPartnerForm({
            name: partner.name,
            legal_name: partner.legal_name,
            legal_type: partner.legal_type,
            inn_stir: partner.inn_stir ?? '',
            bank_account: partner.bank_account ?? '',
            bank_mfo: partner.bank_mfo ?? '',
            bank_name: partner.bank_name ?? '',
            contact_phone: partner.contact_phone ?? '',
            contact_email: partner.contact_email ?? '',
            commission_rate_percent: String((partner.commission_rate_bps ?? 500) / 100),
            contract_number: partner.contract_number ?? '',
            status: partner.status,
            notes: partner.notes ?? '',
            promo_code_ids: (partner.linked_promo_codes ?? []).map((p) => p.id),
            teacher_ids: partner.bound_teacher_ids ?? [],
        });
    };

    const handleUpdatePartnerSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingPartner) return;
        const ratePercent = Number(editPartnerForm.commission_rate_percent || 5);
        router.put(
            updatePartner.url(editingPartner.id),
            {
                name: editPartnerForm.name,
                legal_name: editPartnerForm.legal_name,
                legal_type: editPartnerForm.legal_type,
                inn_stir: editPartnerForm.inn_stir || null,
                bank_account: editPartnerForm.bank_account || null,
                bank_mfo: editPartnerForm.bank_mfo || null,
                bank_name: editPartnerForm.bank_name || null,
                contact_phone: editPartnerForm.contact_phone || null,
                contact_email: editPartnerForm.contact_email || null,
                commission_rate_bps: Math.round(ratePercent * 100),
                contract_number: editPartnerForm.contract_number || null,
                status: editPartnerForm.status,
                notes: editPartnerForm.notes || null,
                promo_code_ids: editPartnerForm.promo_code_ids,
                teacher_ids: editPartnerForm.teacher_ids,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(t('partners.toast_updated'));
                    setEditingPartner(null);
                },
                onError: (errors) => {
                    toast.error(Object.values(errors)[0] || 'Could not update partner center');
                },
            },
        );
    };

    const handleTogglePartnerStatus = (partner: PartnerOrg) => {
        const nextStatus = partner.status === 'active' ? 'paused' : 'active';
        router.put(
            updatePartner.url(partner.id),
            { status: nextStatus },
            {
                preserveScroll: true,
                onSuccess: () => toast.success(t('partners.toast_status_updated', { status: t(`partners.status_${nextStatus}`) })),
            },
        );
    };

    const handleCreateBatch = (e: React.FormEvent) => {
        e.preventDefault();
        if (!batchTargetPartner) return;

        router.post(
            storeVoucherBatch.url(batchTargetPartner.id),
            {
                ...batchForm,
                lesson_duration_minutes: Number(batchForm.lesson_duration_minutes),
                max_lesson_price_uzs: Number(batchForm.max_lesson_price_uzs),
                unit_face_value_uzs: Number(batchForm.unit_face_value_uzs),
                wholesale_discount_percent: Number(batchForm.wholesale_discount_percent),
                quantity: Number(batchForm.quantity),
                validity_days: Number(batchForm.validity_days),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Wholesale voucher batch created');
                    setBatchTargetPartner(null);
                },
                onError: (errors) => {
                    toast.error(Object.values(errors)[0] || 'Could not create voucher batch');
                },
            },
        );
    };

    const handleVoidSubmit = () => {
        if (!voidTarget) return;
        router.post(
            voidUnstartedAppointment.url(voidTarget.id),
            { reason: voidReason },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Session voided as teacher no-show');
                    setVoidTarget(null);
                },
                onError: (errors) => {
                    toast.error(Object.values(errors)[0] || 'Could not void session');
                },
            },
        );
    };

    const handleGeneratePayouts = () => {
        router.post(
            generatePayouts.url(),
            { year: Number(payoutYear), month: Number(payoutMonth) },
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Monthly payout run completed'),
            },
        );
    };

    const handleCreateStaff = (e: React.FormEvent) => {
        e.preventDefault();
        if (!staffTargetPartner) return;
        router.post(
            storeStaff.url(staffTargetPartner.id),
            {
                ...staffForm,
                password: staffForm.password.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Partner staff login provisioned');
                    setStaffForm({
                        full_name: '',
                        email: '',
                        phone_number: '',
                        staff_role: 'manager',
                        password: '',
                    });
                },
                onError: (errors) => {
                    toast.error(Object.values(errors)[0] || 'Could not add partner staff account');
                },
            },
        );
    };

    const handleToggleStaff = (membershipId: string) => {
        router.patch(
            toggleStaffStatus.url(membershipId),
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Staff login status updated'),
            },
        );
    };

    const handleRemoveStaff = (membershipId: string) => {
        router.delete(destroyStaff.url(membershipId), {
            preserveScroll: true,
            onSuccess: () => toast.success('Staff login removed'),
        });
    };

    const handleSaveSettings = (e: React.FormEvent) => {
        e.preventDefault();
        router.post(
            updateMonetizationSettings.url(),
            {
                partner_pass_b2c_price_uzs: Number(settingsForm.partner_pass_b2c_price_uzs),
                partner_pass_b2b_default_price_uzs: Number(settingsForm.partner_pass_b2b_default_price_uzs),
                partner_pass_b2b_min_price_uzs: Number(settingsForm.partner_pass_b2b_min_price_uzs),
                partner_pass_default_days: Number(settingsForm.partner_pass_default_days),
                p2p_free_daily_minutes: Number(settingsForm.p2p_free_daily_minutes),
                p2p_attributed_daily_minutes: Number(settingsForm.p2p_attributed_daily_minutes),
            },
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Partner Pass pricing & P2P limits updated'),
                onError: (errors) => toast.error(Object.values(errors)[0] || 'Could not update settings'),
            },
        );
    };

    const handleCreatePassBatch = (e: React.FormEvent) => {
        e.preventDefault();
        if (!passTargetPartner) return;
        router.post(
            storePassBatch.url(passTargetPartner.id),
            {
                title: passBatchForm.title,
                duration_days: Number(passBatchForm.duration_days),
                unit_wholesale_price_uzs: Number(passBatchForm.unit_wholesale_price_uzs),
                quantity: Number(passBatchForm.quantity),
                payment_status: passBatchForm.mark_paid ? 'paid' : 'pending',
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Partner Pass batch created');
                    setPassTargetPartner(null);
                },
                onError: (errors) => toast.error(Object.values(errors)[0] || 'Could not create Partner Pass batch'),
            },
        );
    };

    const handleMarkPayoutPaid = (e: React.FormEvent) => {
        e.preventDefault();
        if (!payoutModal) return;

        router.post(
            markPayoutPaid.url(payoutModal.id),
            {
                didox_document_id: didoxId,
                payment_reference: paymentRef || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Corporate payout marked as paid');
                    setPayoutModal(null);
                    setDidoxId('');
                    setPaymentRef('');
                },
                onError: (errors) => toast.error(Object.values(errors)[0] || 'Failed to mark paid'),
            },
        );
    };

    return (
        <>
            <Head title={t('partners.page_title')} />

            <div className="mx-auto w-full min-w-0 max-w-7xl space-y-8 p-4 md:p-8">
                <div className="relative overflow-hidden rounded-3xl bg-brand-navy p-8 text-white shadow-xl shadow-brand-navy/10">
                    <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="flex items-center gap-4">
                            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
                                <Building2 className="h-7 w-7 text-amber-300" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                                    {t('partners.hero_title')}
                                </h1>
                                <p className="mt-1 text-sm text-white/80">
                                    {t('partners.hero_desc', {
                                        fee: summary.gateway_fee_percent,
                                        min: formatUzs(summary.minimum_payout_uzs),
                                    })}
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="secondary"
                                onClick={() => router.post(syncCompletedAppointments.url(), {}, { preserveScroll: true, onSuccess: () => toast.success(t('partners.toast_synced')) })}
                                className="gap-2"
                            >
                                <RefreshCw className="h-4 w-4" />
                                {t('partners.btn_sync')}
                            </Button>
                            <Button
                                onClick={() => {
                                    setActiveTab('partners');
                                    setShowPartnerForm((prev) => !prev);
                                }}
                                className="gap-2 bg-amber-400 text-slate-950 hover:bg-amber-300"
                            >
                                <Plus className="h-4 w-4" />
                                {t('partners.btn_new')}
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Summary KPI Grid */}
                <div
                    className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
                        prepaidVouchersEnabled ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
                    }`}
                >
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>{t('partners.kpi_active')}</CardDescription>
                            <CardTitle className="text-2xl">{summary.active_partners}</CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {t('partners.kpi_attributed', { count: summary.attributed_pupils })}
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>{t('partners.kpi_accrued')}</CardDescription>
                            <CardTitle className="text-2xl">{formatUzs(summary.total_accrued_uzs)}</CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {t('partners.kpi_min_transfer', { min: formatUzs(summary.minimum_payout_uzs) })}
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>{t('partners.kpi_paid')}</CardDescription>
                            <CardTitle className="text-2xl">{formatUzs(summary.total_paid_uzs)}</CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {t('partners.kpi_settled_via')}
                        </CardContent>
                    </Card>
                    {prepaidVouchersEnabled && (
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription>{t('partners.kpi_vouchers_cash')}</CardDescription>
                                <CardTitle className="text-2xl">{formatUzs(summary.track_b2_upfront_uzs)}</CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                {t('partners.kpi_vouchers_desc')}
                            </CardContent>
                        </Card>
                    )}
                    <Card className={summary.unstarted_completed_count > 0 ? 'border-amber-400' : ''}>
                        <CardHeader className="pb-2">
                            <CardDescription>{t('partners.kpi_unstarted')}</CardDescription>
                            <CardTitle className="text-2xl">{summary.unstarted_completed_count}</CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {t('partners.kpi_flagged')}
                        </CardContent>
                    </Card>
                </div>

                {/* Navigation Tabs */}
                <div className="flex flex-wrap gap-2 border-b pb-3">
                    {[
                        { key: 'partners', label: t('partners.tab_partners'), icon: Building2 },
                        { key: 'ledger', label: t('partners.tab_ledger'), icon: CheckCircle2 },
                        { key: 'payouts', label: t('partners.tab_payouts'), icon: Wallet },
                        ...(prepaidVouchersEnabled
                            ? [{ key: 'vouchers', label: t('partners.tab_vouchers'), icon: Ticket }]
                            : []),
                        ...(partnerPassEnabled
                            ? [
                                  {
                                      key: 'passes',
                                      label: t('partners.tab_passes', { count: summary.active_partner_passes ?? 0 }),
                                      icon: Crown,
                                  },
                              ]
                            : []),
                    ].map(({ key, label, icon: Icon }) => (
                        <Button
                            key={key}
                            variant={activeTab === key ? 'default' : 'outline'}
                            onClick={() => setActiveTab(key as typeof activeTab)}
                            className="gap-2"
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </Button>
                    ))}
                </div>

                {/* TAB 1: Partner Organizations */}
                {activeTab === 'partners' && (
                    <div className="min-w-0 space-y-6">
                        {showPartnerForm && (
                            <Card className="min-w-0 overflow-hidden">
                                <CardHeader>
                                    <CardTitle>{t('partners.form_register_title')}</CardTitle>
                                    <CardDescription>
                                        {t('partners.form_register_desc')}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="min-w-0">
                                    <form onSubmit={handleCreatePartner} className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
                                        <div>
                                            <Label>{t('partners.field_display_name')}</Label>
                                            <Input
                                                required
                                                value={partnerForm.name}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, name: e.target.value })}
                                                placeholder="Cambridge Learning Center"
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_legal_name')}</Label>
                                            <Input
                                                required
                                                value={partnerForm.legal_name}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, legal_name: e.target.value })}
                                                placeholder="Cambridge Education MChJ"
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_legal_type')}</Label>
                                            <select
                                                value={partnerForm.legal_type}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, legal_type: e.target.value })}
                                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                            >
                                                <option value="mchj">{t('partners.legal_mchj')}</option>
                                                <option value="yatt">{t('partners.legal_yatt')}</option>
                                            </select>
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_inn')}</Label>
                                            <Input
                                                value={partnerForm.inn_stir}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, inn_stir: e.target.value })}
                                                placeholder="309123456"
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_bank_account')}</Label>
                                            <Input
                                                value={partnerForm.bank_account}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, bank_account: e.target.value })}
                                                placeholder="20208000..."
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_bank_mfo')}</Label>
                                            <Input
                                                value={partnerForm.bank_mfo}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, bank_mfo: e.target.value })}
                                                placeholder="00444"
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_share_rate')}</Label>
                                            <Input
                                                type="number"
                                                min={0}
                                                max={50}
                                                step="0.5"
                                                value={partnerForm.commission_rate_percent}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, commission_rate_percent: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_contract')}</Label>
                                            <Input
                                                value={partnerForm.contract_number}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, contract_number: e.target.value })}
                                                placeholder="AG-2026-001"
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_phone')}</Label>
                                            <Input
                                                value={partnerForm.contact_phone}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, contact_phone: e.target.value })}
                                                placeholder="+998 90 123 45 67"
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_email')}</Label>
                                            <Input
                                                type="email"
                                                value={partnerForm.contact_email}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, contact_email: e.target.value })}
                                                placeholder="partner@center.uz"
                                            />
                                        </div>
                                        <div>
                                            <Label>{t('partners.field_bank_name')}</Label>
                                            <Input
                                                value={partnerForm.bank_name}
                                                onChange={(e) => setPartnerForm({ ...partnerForm, bank_name: e.target.value })}
                                                placeholder="Kapitalbank"
                                            />
                                        </div>
                                        {allPromoCodes.length > 0 && (
                                            <div className="min-w-0 space-y-2 md:col-span-3">
                                                <Label>{t('partners.field_linked_promos')}</Label>
                                                <div className="flex min-w-0 flex-wrap gap-2 rounded-2xl border p-3">
                                                    {allPromoCodes.map((promo) => {
                                                        const selected = partnerForm.promo_code_ids.includes(promo.id);
                                                        return (
                                                            <button
                                                                key={promo.id}
                                                                type="button"
                                                                onClick={() =>
                                                                    setPartnerForm((prev) => ({
                                                                        ...prev,
                                                                        promo_code_ids: toggleIdInList(prev.promo_code_ids, promo.id),
                                                                    }))
                                                                }
                                                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                                                                    selected
                                                                        ? 'border-brand-navy bg-brand-navy text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                                                        : 'border-border bg-background hover:bg-muted'
                                                                }`}
                                                            >
                                                                <span className="font-mono font-bold">{promo.code}</span>
                                                                <span className="opacity-75">· {promo.discount_label}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                        <VerifiedTeacherSelector
                                            teachers={verifiedTeachers}
                                            selectedIds={partnerForm.teacher_ids}
                                            onToggle={(teacherId) =>
                                                setPartnerForm((prev) => ({
                                                    ...prev,
                                                    teacher_ids: toggleIdInList(prev.teacher_ids, teacherId),
                                                }))
                                            }
                                            label={t('partners.field_verified_teachers_count', { count: partnerForm.teacher_ids.length })}
                                            searchPlaceholder={t('partners.search_verified_teachers')}
                                            emptyText={t('partners.no_verified_teachers')}
                                        />
                                        <div className="flex items-end gap-2 md:col-span-3">
                                            <Button type="submit">{t('partners.btn_save_center')}</Button>
                                            <Button type="button" variant="outline" onClick={() => setShowPartnerForm(false)}>
                                                {t('partners.btn_cancel')}
                                            </Button>
                                        </div>
                                    </form>
                                </CardContent>
                            </Card>
                        )}

                        <Card className="overflow-hidden">
                            <CardContent className="p-0">
                                {partners.length === 0 ? (
                                    <div className="p-8 text-center text-sm text-muted-foreground">
                                        {t('partners.empty_centers')}
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full border-collapse text-sm">
                                            <thead>
                                                <tr className="border-b bg-muted/40 text-left text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                                    <th className="px-4 py-3 whitespace-nowrap">{t('partners.col_center')}</th>
                                                    <th className="px-3 py-3 text-right whitespace-nowrap">{t('partners.col_teachers')}</th>
                                                    <th className="px-3 py-3 text-right whitespace-nowrap">{t('partners.col_students')}</th>
                                                    <th className="px-3 py-3 text-right whitespace-nowrap">{t('partners.col_conversations')}</th>
                                                    <th className="px-3 py-3 text-right whitespace-nowrap">{t('partners.col_income')}</th>
                                                    <th className="px-4 py-3 text-right whitespace-nowrap">{t('partners.col_actions')}</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {partners.map((partner) => {
                                                    const referralLink =
                                                        typeof window !== 'undefined'
                                                            ? `${window.location.origin}/register?partner=${encodeURIComponent(partner.partner_code)}`
                                                            : `/register?partner=${encodeURIComponent(partner.partner_code)}`;
                                                    const linkedPromos = partner.linked_promo_codes ?? [];
                                                    const totalTeachers = partner.total_teachers ?? 0;
                                                    const totalStudents = partner.total_students ?? 0;
                                                    const relatedSessions = partner.related_sessions_count ?? 0;
                                                    const relatedDurationMins = partner.related_duration_minutes ?? 0;
                                                    const calculatedIncome = partner.calculated_income_uzs ?? 0;
                                                    const staffCount =
                                                        partner.staff_memberships_count ??
                                                        partner.staff_memberships?.length ??
                                                        0;

                                                    return (
                                                        <tr
                                                            key={partner.id}
                                                            role="button"
                                                            tabIndex={0}
                                                            onClick={() => {
                                                                setDetailViewMode('teachers');
                                                                setDetailPartnerId(partner.id);
                                                            }}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter' || e.key === ' ') {
                                                                    e.preventDefault();
                                                                    setDetailViewMode('teachers');
                                                                    setDetailPartnerId(partner.id);
                                                                }
                                                            }}
                                                            className="cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/50 focus-visible:outline-none"
                                                        >
                                                            <td className="px-4 py-3 whitespace-nowrap">
                                                                <div className="flex items-center gap-2 whitespace-nowrap">
                                                                    <span className="font-semibold text-foreground">
                                                                        {partner.name}
                                                                    </span>
                                                                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                                                    <Badge
                                                                        variant={partner.status === 'active' ? 'default' : 'secondary'}
                                                                        className="px-2 py-0 text-[10px]"
                                                                    >
                                                                        {t(`partners.status_${partner.status}`)}
                                                                    </Badge>
                                                                    <span className="text-xs text-muted-foreground tabular-nums">
                                                                        · {partner.commission_rate_bps / 100}%
                                                                    </span>
                                                                    {linkedPromos.map((promo) => (
                                                                        <button
                                                                            key={promo.id}
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                copyText(promo.code, `Promo code ${promo.code}`);
                                                                            }}
                                                                            title={`Copy ${promo.code} (${promo.discount_label})`}
                                                                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border bg-background px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground transition hover:bg-muted"
                                                                        >
                                                                            {promo.code}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </td>
                                                            <td className="px-3 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                                                                {totalTeachers}
                                                            </td>
                                                            <td className="px-3 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                                                                {totalStudents}
                                                            </td>
                                                            <td className="px-3 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                                                                {relatedSessions}{' '}
                                                                <span className="text-xs font-normal text-muted-foreground">
                                                                    ({formatDuration(relatedDurationMins)})
                                                                </span>
                                                            </td>
                                                            <td className="px-3 py-3 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap dark:text-emerald-400">
                                                                {formatUzs(calculatedIncome)}
                                                            </td>
                                                            <td
                                                                className="px-4 py-3 text-right whitespace-nowrap"
                                                                onClick={(e) => e.stopPropagation()}
                                                            >
                                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="ghost"
                                                                        onClick={() => copyText(referralLink, 'Referral link')}
                                                                        title={t('partners.btn_copy_referral')}
                                                                        className="h-7 px-2"
                                                                    >
                                                                        <Copy className="h-3.5 w-3.5" />
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => openEditPartner(partner)}
                                                                        className="h-7 gap-1 px-2 text-xs"
                                                                    >
                                                                        <Edit className="h-3 w-3" />
                                                                        {t('partners.btn_edit')}
                                                                    </Button>
                                                                    {prepaidVouchersEnabled && (
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            variant="outline"
                                                                            onClick={() => {
                                                                                setBatchTargetPartner(partner);
                                                                                setActiveTab('vouchers');
                                                                            }}
                                                                            className="h-7 gap-1 px-2 text-xs"
                                                                        >
                                                                            <Ticket className="h-3 w-3" />
                                                                            Track B2
                                                                        </Button>
                                                                    )}
                                                                    {partnerPassEnabled && (
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            variant="outline"
                                                                            onClick={() => {
                                                                                setPassTargetPartner(partner);
                                                                                setActiveTab('passes');
                                                                            }}
                                                                            className="h-7 gap-1 px-2 text-xs"
                                                                        >
                                                                            <Crown className="h-3 w-3" />
                                                                            Pass
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => handleTogglePartnerStatus(partner)}
                                                                        className="h-7 px-2 text-xs"
                                                                    >
                                                                        {partner.status === 'active' ? t('partners.btn_pause') : t('partners.btn_activate')}
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => setStaffPartnerId(partner.id)}
                                                                        className="h-7 gap-1 px-2 text-xs"
                                                                    >
                                                                        <Users className="h-3 w-3" />
                                                                        {staffCount}
                                                                    </Button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* TAB 2: Commissions & Session Check */}
                {activeTab === 'ledger' && (
                    <div className="space-y-6">
                        {unstartedReviewAppointments.length > 0 && (
                            <Card className="border-amber-300 bg-amber-50/40 dark:bg-amber-950/10">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <AlertTriangle className="h-5 w-5 text-amber-600" />
                                        {t('partners.unstarted_title', { count: unstartedReviewAppointments.length })}
                                    </CardTitle>
                                    <CardDescription>
                                        {t('partners.unstarted_desc')}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-2">
                                    {unstartedReviewAppointments.map((apt) => (
                                        <div
                                            key={apt.id}
                                            className="flex flex-col justify-between gap-2 rounded-2xl border bg-background p-3 sm:flex-row sm:items-center"
                                        >
                                            <div className="text-sm">
                                                <div className="font-medium">
                                                    {apt.pupil?.full_name || 'Student'} / {apt.teacher?.full_name || 'Teacher'}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {new Date(apt.start_at).toLocaleString()} · {apt.duration_minutes} min ·{' '}
                                                    {apt.partner_commission_entry
                                                        ? t('partners.unstarted_accrued', {
                                                              amount: formatUzs(apt.partner_commission_entry.partner_amount),
                                                          })
                                                        : t('partners.unstarted_organic')}
                                                </div>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant="destructive"
                                                onClick={() => setVoidTarget(apt)}
                                            >
                                                {t('partners.btn_void_refund')}
                                            </Button>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        )}

                        <Card>
                            <CardHeader>
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <CardTitle>{t('partners.ledger_title')}</CardTitle>
                                        <CardDescription>
                                            {t('partners.ledger_desc')}
                                        </CardDescription>
                                    </div>
                                    <div className="flex gap-2">
                                        {(['all', 'started', 'unstarted'] as const).map((filter) => (
                                            <Button
                                                key={filter}
                                                size="sm"
                                                variant={meetingFilter === filter ? 'default' : 'outline'}
                                                onClick={() =>
                                                    router.get(
                                                        partnersIndex.url(),
                                                        { meeting: filter },
                                                        { preserveState: true, replace: true },
                                                    )
                                                }
                                            >
                                                {filter === 'all'
                                                    ? t('partners.filter_all')
                                                    : filter === 'started'
                                                      ? t('partners.filter_started')
                                                      : t('partners.filter_unstarted')}
                                            </Button>
                                        ))}
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead>
                                            <tr className="border-b text-xs text-muted-foreground">
                                                <th className="py-2 pr-3">{t('partners.col_ledger_center')}</th>
                                                <th className="py-2 pr-3">{t('partners.col_ledger_people')}</th>
                                                <th className="py-2 pr-3">{t('partners.col_ledger_source')}</th>
                                                <th className="py-2 pr-3">{t('partners.col_ledger_meeting')}</th>
                                                <th className="py-2 pr-3">{t('partners.col_ledger_basis')}</th>
                                                <th className="py-2 pr-3">{t('partners.col_ledger_share')}</th>
                                                <th className="py-2">{t('partners.col_ledger_status')}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {commissionEntries.data.map((entry) => (
                                                <tr key={entry.id} className="border-b last:border-0">
                                                    <td className="py-3 pr-3 font-medium">
                                                        {entry.partner_organization?.name}
                                                    </td>
                                                    <td className="py-3 pr-3">
                                                        <div>{entry.pupil?.full_name}</div>
                                                        <div className="text-xs text-muted-foreground">{entry.teacher?.full_name}</div>
                                                    </td>
                                                    <td className="py-3 pr-3 text-xs">
                                                        {entry.entry_source === 'package_lesson'
                                                            ? t('partners.source_package')
                                                            : t('partners.source_direct')}
                                                    </td>
                                                    <td className="py-3 pr-3">
                                                        {entry.meeting_started ? (
                                                            <Badge className="bg-emerald-600">{t('partners.badge_started')}</Badge>
                                                        ) : (
                                                            <Badge variant="destructive">{t('partners.badge_never_started')}</Badge>
                                                        )}
                                                    </td>
                                                    <td className="py-3 pr-3">
                                                        <div>{formatUzs(entry.net_cash_basis)}</div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {t('partners.gross_fee', {
                                                                gross: formatUzs(entry.gross_lesson_value),
                                                                fee: formatUzs(entry.gateway_fee_amount),
                                                            })}
                                                        </div>
                                                    </td>
                                                    <td className="py-3 pr-3 font-semibold">{formatUzs(entry.partner_amount)}</td>
                                                    <td className="py-3">
                                                        <Badge variant={entry.status === 'voided' ? 'destructive' : 'secondary'}>
                                                            {entry.status}
                                                        </Badge>
                                                    </td>
                                                </tr>
                                            ))}
                                            {commissionEntries.data.length === 0 && (
                                                <tr>
                                                    <td colSpan={7} className="py-8 text-center text-muted-foreground">
                                                        {t('partners.ledger_empty')}
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <AdminPagination
                                    links={commissionEntries.links}
                                    from={commissionEntries.from}
                                    to={commissionEntries.to}
                                    total={commissionEntries.total}
                                    perPage={commissionEntries.per_page ?? 15}
                                />
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* TAB 3: Monthly Corporate Payouts */}
                {activeTab === 'payouts' && (
                    <div className="space-y-6">
                        <Card>
                            <CardHeader>
                                <CardTitle>{t('partners.payout_gen_title')}</CardTitle>
                                <CardDescription>
                                    {t('partners.payout_gen_desc', { min: formatUzs(summary.minimum_payout_uzs) })}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="flex flex-wrap items-end gap-3">
                                <div>
                                    <Label>{t('partners.field_year')}</Label>
                                    <Input
                                        type="number"
                                        value={payoutYear}
                                        onChange={(e) => setPayoutYear(e.target.value)}
                                        className="w-28"
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_month')}</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        max={12}
                                        value={payoutMonth}
                                        onChange={(e) => setPayoutMonth(e.target.value)}
                                        className="w-24"
                                    />
                                </div>
                                <Button onClick={handleGeneratePayouts}>{t('partners.btn_run_payout')}</Button>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle>{t('partners.payout_statements')}</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {payouts.data.map((payout) => (
                                    <div
                                        key={payout.id}
                                        className="flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
                                    >
                                        <div>
                                            <div className="flex items-center gap-2 font-semibold">
                                                <span>{payout.partner_organization?.name}</span>
                                                <Badge variant={payout.status === 'paid' ? 'default' : 'secondary'}>
                                                    {payout.status}
                                                </Badge>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {t('partners.payout_period', {
                                                    period: `${payout.period_year}-${String(payout.period_month).padStart(2, '0')}`,
                                                    lessons: payout.total_lessons_count,
                                                    gmv: formatUzs(payout.total_net_cash_gmv),
                                                })}
                                            </div>
                                            {payout.didox_document_id && (
                                                <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                                                    Didox: {payout.didox_document_id}
                                                    {payout.payment_reference ? ` · Ref: ${payout.payment_reference}` : ''}
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <div className="mr-2 text-lg font-bold">{formatUzs(payout.total_commission_amount)}</div>
                                            <a href={exportPayoutCsv.url(payout.id)}>
                                                <Button size="sm" variant="outline" className="gap-1.5">
                                                    <Download className="h-3.5 w-3.5" />
                                                    CSV
                                                </Button>
                                            </a>
                                            {payout.status !== 'paid' && payout.status !== 'cancelled' && (
                                                <Button size="sm" onClick={() => setPayoutModal(payout)}>
                                                    {t('partners.btn_mark_paid')}
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                                {payouts.data.length === 0 && (
                                    <div className="py-8 text-center text-sm text-muted-foreground">
                                        {t('partners.payout_empty')}
                                    </div>
                                )}
                                <AdminPagination
                                    links={payouts.links}
                                    from={payouts.from}
                                    to={payouts.to}
                                    total={payouts.total}
                                    perPage={payouts.per_page ?? 12}
                                />
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* TAB 4: Track B2 Wholesale Bulk Vouchers */}
                {activeTab === 'vouchers' && (
                    <div className="space-y-6">
                        {batchTargetPartner && (
                            <Card>
                                <CardHeader>
                                    <CardTitle>Issue Track B2 Wholesale Batch for {batchTargetPartner.name}</CardTitle>
                                    <CardDescription>
                                        Single-use codes (1 voucher = 1 lesson), 10–15% wholesale discount, 30–90 day validity.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <form onSubmit={handleCreateBatch} className="grid grid-cols-1 gap-4 md:grid-cols-4">
                                        <div className="md:col-span-2">
                                            <Label>Batch Title *</Label>
                                            <Input
                                                required
                                                value={batchForm.title}
                                                onChange={(e) => setBatchForm({ ...batchForm, title: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label>Bundle Type</Label>
                                            <select
                                                value={batchForm.bundle_type}
                                                onChange={(e) => setBatchForm({ ...batchForm, bundle_type: e.target.value })}
                                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                            >
                                                <option value="mock_speaking">Speaking Mock Interview</option>
                                                <option value="lesson_1on1">1-on-1 Speaking Lesson</option>
                                            </select>
                                        </div>
                                        <div>
                                            <Label>Duration (minutes)</Label>
                                            <select
                                                value={batchForm.lesson_duration_minutes}
                                                onChange={(e) => setBatchForm({ ...batchForm, lesson_duration_minutes: e.target.value })}
                                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                            >
                                                <option value="20">20 min</option>
                                                <option value="30">30 min</option>
                                                <option value="45">45 min</option>
                                                <option value="60">60 min</option>
                                            </select>
                                        </div>
                                        <div>
                                            <Label>Unit Face Value (UZS)</Label>
                                            <Input
                                                type="number"
                                                required
                                                value={batchForm.unit_face_value_uzs}
                                                onChange={(e) => setBatchForm({ ...batchForm, unit_face_value_uzs: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label>Max Teacher Lesson Cap (UZS)</Label>
                                            <Input
                                                type="number"
                                                required
                                                value={batchForm.max_lesson_price_uzs}
                                                onChange={(e) => setBatchForm({ ...batchForm, max_lesson_price_uzs: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label>Wholesale Discount (10–15%)</Label>
                                            <Input
                                                type="number"
                                                min={10}
                                                max={15}
                                                required
                                                value={batchForm.wholesale_discount_percent}
                                                onChange={(e) => setBatchForm({ ...batchForm, wholesale_discount_percent: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label>Quantity</Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                max={1000}
                                                required
                                                value={batchForm.quantity}
                                                onChange={(e) => setBatchForm({ ...batchForm, quantity: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label>Validity (30–90 days)</Label>
                                            <Input
                                                type="number"
                                                min={30}
                                                max={90}
                                                required
                                                value={batchForm.validity_days}
                                                onChange={(e) => setBatchForm({ ...batchForm, validity_days: e.target.value })}
                                            />
                                        </div>
                                        <div className="flex items-center gap-2 pt-6">
                                            <input
                                                id="mark_paid_batch"
                                                type="checkbox"
                                                checked={batchForm.mark_paid}
                                                onChange={(e) => setBatchForm({ ...batchForm, mark_paid: e.target.checked })}
                                            />
                                            <Label htmlFor="mark_paid_batch">Paid Upfront (generate codes now)</Label>
                                        </div>
                                        <div className="flex items-end gap-2 md:col-span-2">
                                            <Button type="submit">Create Wholesale Batch</Button>
                                            <Button type="button" variant="outline" onClick={() => setBatchTargetPartner(null)}>
                                                Cancel
                                            </Button>
                                        </div>
                                    </form>
                                </CardContent>
                            </Card>
                        )}

                        <div className="space-y-4">
                            {batches.map((batch) => (
                                <Card key={batch.id}>
                                    <CardHeader>
                                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                                            <div>
                                                <CardTitle className="text-base">
                                                    {batch.title} — {batch.partner_organization?.name}
                                                </CardTitle>
                                                <CardDescription>
                                                    {batch.quantity} × {batch.lesson_duration_minutes}m · Max cap {formatUzs(batch.max_lesson_price_uzs)} ·{' '}
                                                    {batch.wholesale_discount_percent}% wholesale ({formatUzs(batch.unit_wholesale_price_uzs)}/ea ={' '}
                                                    {formatUzs(batch.total_paid_upfront_uzs)} total) · Expires{' '}
                                                    {new Date(batch.valid_until).toLocaleDateString()}
                                                </CardDescription>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Badge variant={batch.payment_status === 'paid' ? 'default' : 'secondary'}>
                                                    {batch.payment_status}
                                                </Badge>
                                                {batch.payment_status === 'pending' && (
                                                    <Button
                                                        size="sm"
                                                        onClick={() =>
                                                            router.post(activateVoucherBatch.url(batch.id), {}, {
                                                                preserveScroll: true,
                                                                onSuccess: () => toast.success('Voucher codes generated'),
                                                            })
                                                        }
                                                    >
                                                        Confirm Payment & Generate Codes
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        <div className="flex flex-wrap gap-4 text-xs">
                                            <span>Available: <strong>{batch.available_count}</strong></span>
                                            <span>Redeemed: <strong>{batch.redeemed_count}</strong></span>
                                            <span>Expired (Breakage): <strong>{batch.expired_count}</strong></span>
                                        </div>
                                        {batch.vouchers.length > 0 && (
                                            <div className="flex flex-wrap gap-2">
                                                {batch.vouchers.map((voucher) => (
                                                    <button
                                                        key={voucher.id}
                                                        type="button"
                                                        onClick={() => copyText(voucher.code, 'Voucher code')}
                                                        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs hover:bg-muted"
                                                    >
                                                        <span>{voucher.code}</span>
                                                        <span className="text-[10px] uppercase text-muted-foreground">
                                                            ({voucher.status})
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            ))}
                            {batches.length === 0 && (
                                <Card>
                                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                                        No wholesale voucher batches issued yet. Select "Issue Track B2 Batch" on any active partner center.
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    </div>
                )}

                {/* TAB 5: Track B1 Partner Pass & Configurable Pricing */}
                {activeTab === 'passes' && (
                    <div className="space-y-6">
                        <Card>
                            <CardHeader>
                                <CardTitle>Partner Pass Pricing & Daily P2P Quotas</CardTitle>
                                <CardDescription>
                                    Configure retail B2C price, B2B wholesale pricing, pass validity, and daily peer speaking minutes.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleSaveSettings} className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                    <div>
                                        <Label>B2C Retail Price (UZS)</Label>
                                        <Input
                                            type="number"
                                            value={settingsForm.partner_pass_b2c_price_uzs}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, partner_pass_b2c_price_uzs: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <Label>B2B Default Seat Price (UZS)</Label>
                                        <Input
                                            type="number"
                                            value={settingsForm.partner_pass_b2b_default_price_uzs}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, partner_pass_b2b_default_price_uzs: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <Label>B2B Wholesale Floor (UZS)</Label>
                                        <Input
                                            type="number"
                                            value={settingsForm.partner_pass_b2b_min_price_uzs}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, partner_pass_b2b_min_price_uzs: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <Label>Default Pass Duration (days)</Label>
                                        <Input
                                            type="number"
                                            value={settingsForm.partner_pass_default_days}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, partner_pass_default_days: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <Label>Standard Daily P2P Limit (min)</Label>
                                        <Input
                                            type="number"
                                            value={settingsForm.p2p_free_daily_minutes}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, p2p_free_daily_minutes: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <Label>Attributed Center Pupil Limit (min)</Label>
                                        <Input
                                            type="number"
                                            value={settingsForm.p2p_attributed_daily_minutes}
                                            onChange={(e) => setSettingsForm({ ...settingsForm, p2p_attributed_daily_minutes: e.target.value })}
                                        />
                                    </div>
                                    <div className="md:col-span-3 flex justify-end">
                                        <Button type="submit">Save Pricing & Quota Settings</Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>

                        {pendingRetailPasses.length > 0 && (
                            <Card className="border-amber-500/40">
                                <CardHeader>
                                    <CardTitle>Pending B2C Partner Pass Verifications ({pendingRetailPasses.length})</CardTitle>
                                    <CardDescription>
                                        Confirm student Humo receipts to activate unlimited P2P access and accrue 5% partner share where attributed.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {pendingRetailPasses.map((item) => (
                                        <div
                                            key={item.id}
                                            className="flex flex-col justify-between gap-3 rounded-2xl border p-3 sm:flex-row sm:items-center"
                                        >
                                            <div className="space-y-1 text-sm">
                                                <div className="font-semibold">
                                                    {item.user?.full_name} ({item.user?.email}) · {formatUzs(item.gross_amount)}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {item.duration_days} days ·{' '}
                                                    {item.partner_organization
                                                        ? `Attributed to ${item.partner_organization.name} (5% on Net Cash)`
                                                        : 'Direct student purchase'}
                                                </div>
                                                {item.receipt_data?.note && (
                                                    <div className="text-xs text-muted-foreground">Ref: {item.receipt_data.note}</div>
                                                )}
                                                {item.receipt_path && (
                                                    <a
                                                        href={`/storage/${item.receipt_path}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-block text-xs font-medium text-primary underline"
                                                    >
                                                        View Uploaded Receipt
                                                    </a>
                                                )}
                                            </div>
                                            <div className="flex gap-2">
                                                <Button
                                                    size="sm"
                                                    onClick={() =>
                                                        router.post(confirmRetailPass.url(item.id), {}, {
                                                            preserveScroll: true,
                                                            onSuccess: () => toast.success('Partner Pass activated'),
                                                        })
                                                    }
                                                >
                                                    Confirm & Activate
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="destructive"
                                                    onClick={() =>
                                                        router.post(rejectRetailPass.url(item.id), {}, {
                                                            preserveScroll: true,
                                                            onSuccess: () => toast.success('Partner Pass order rejected'),
                                                        })
                                                    }
                                                >
                                                    Reject
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        )}

                        {passTargetPartner && (
                            <Card>
                                <CardHeader>
                                    <CardTitle>Issue Track B1 Partner Pass Seats for {passTargetPartner.name}</CardTitle>
                                    <CardDescription>
                                        Generate wholesale PASS codes (0% extra Track A commission; wholesale discount priced upfront).
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <form onSubmit={handleCreatePassBatch} className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                        <div>
                                            <Label>Cohort / Batch Title *</Label>
                                            <Input
                                                required
                                                value={passBatchForm.title}
                                                onChange={(e) => setPassBatchForm({ ...passBatchForm, title: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label>Pass Duration (days)</Label>
                                            <Input
                                                type="number"
                                                value={passBatchForm.duration_days}
                                                onChange={(e) => setPassBatchForm({ ...passBatchForm, duration_days: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <Label>Wholesale Unit Price (UZS)</Label>
                                            <Input
                                                type="number"
                                                value={passBatchForm.unit_wholesale_price_uzs}
                                                onChange={(e) =>
                                                    setPassBatchForm({ ...passBatchForm, unit_wholesale_price_uzs: e.target.value })
                                                }
                                            />
                                        </div>
                                        <div>
                                            <Label>Seats Quantity</Label>
                                            <Input
                                                type="number"
                                                value={passBatchForm.quantity}
                                                onChange={(e) => setPassBatchForm({ ...passBatchForm, quantity: e.target.value })}
                                            />
                                        </div>
                                        <div className="flex items-end gap-2">
                                            <input
                                                id="pass-mark-paid"
                                                type="checkbox"
                                                checked={passBatchForm.mark_paid}
                                                onChange={(e) => setPassBatchForm({ ...passBatchForm, mark_paid: e.target.checked })}
                                            />
                                            <Label htmlFor="pass-mark-paid">Payment received — generate codes now</Label>
                                        </div>
                                        <div className="md:col-span-3 flex justify-end gap-2">
                                            <Button type="button" variant="outline" onClick={() => setPassTargetPartner(null)}>
                                                Cancel
                                            </Button>
                                            <Button type="submit">Create Partner Pass Batch</Button>
                                        </div>
                                    </form>
                                </CardContent>
                            </Card>
                        )}

                        <div className="space-y-4">
                            {passBatches.map((batch) => (
                                <Card key={batch.id}>
                                    <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3">
                                        <div>
                                            <CardTitle className="text-base">{batch.title}</CardTitle>
                                            <CardDescription>
                                                {batch.partner_organization?.name} · {batch.quantity} seats ×{' '}
                                                {formatUzs(batch.unit_wholesale_price_uzs)} = {formatUzs(batch.total_paid_upfront_uzs)} ·{' '}
                                                {batch.duration_days} days
                                            </CardDescription>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Badge variant={batch.payment_status === 'paid' ? 'default' : 'secondary'}>
                                                {batch.payment_status}
                                            </Badge>
                                            {batch.payment_status === 'pending' && (
                                                <Button
                                                    size="sm"
                                                    onClick={() =>
                                                        router.post(activatePassBatch.url(batch.id), {}, {
                                                            preserveScroll: true,
                                                            onSuccess: () => toast.success('Partner Pass codes generated'),
                                                        })
                                                    }
                                                >
                                                    Mark Paid & Issue Codes
                                                </Button>
                                            )}
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                                            <span>Unclaimed: {batch.unclaimed_count}</span>
                                            <span>Active: {batch.active_count}</span>
                                            <span>Expired: {batch.expired_count}</span>
                                        </div>
                                        {batch.passes.length > 0 && (
                                            <div className="flex flex-wrap gap-2">
                                                {batch.passes.map((p) => (
                                                    <button
                                                        type="button"
                                                        key={p.id}
                                                        onClick={() => p.activation_code && copyText(p.activation_code, 'Pass code')}
                                                        className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1 font-mono text-xs hover:bg-muted"
                                                    >
                                                        <span>{p.activation_code}</span>
                                                        <span className="text-[10px] uppercase text-muted-foreground">
                                                            ({p.status})
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            ))}
                            {passBatches.length === 0 && (
                                <Card>
                                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                                        No B2B Partner Pass batches issued yet. Select "Issue Partner Pass" on any active center.
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Void Unstarted Session Modal */}
            {voidTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <Card className="w-full max-w-md">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <XCircle className="h-5 w-5 text-destructive" />
                                {t('partners.void_modal_title')}
                            </CardTitle>
                            <CardDescription>
                                {t('partners.void_modal_desc', { pupil: voidTarget.pupil?.full_name || 'Student' })}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div>
                                <Label>{t('partners.void_reason')}</Label>
                                <Input value={voidReason} onChange={(e) => setVoidReason(e.target.value)} />
                            </div>
                            <div className="flex justify-end gap-2">
                                <Button variant="outline" onClick={() => setVoidTarget(null)}>
                                    {t('partners.btn_cancel')}
                                </Button>
                                <Button variant="destructive" onClick={handleVoidSubmit}>
                                    {t('partners.btn_confirm_void')}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Mark Payout Paid Modal */}
            {payoutModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <Card className="w-full max-w-md">
                        <CardHeader>
                            <CardTitle>{t('partners.paid_modal_title')}</CardTitle>
                            <CardDescription>
                                {payoutModal.partner_organization?.legal_name} · {formatUzs(payoutModal.total_commission_amount)}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleMarkPayoutPaid} className="space-y-4">
                                <div>
                                    <Label>{t('partners.didox_id')}</Label>
                                    <Input
                                        required
                                        value={didoxId}
                                        onChange={(e) => setDidoxId(e.target.value)}
                                        placeholder="DIDOX-2026-88412"
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.bank_ref')}</Label>
                                    <Input
                                        value={paymentRef}
                                        onChange={(e) => setPaymentRef(e.target.value)}
                                        placeholder="PP-99102"
                                    />
                                </div>
                                <div className="flex justify-end gap-2">
                                    <Button type="button" variant="outline" onClick={() => setPayoutModal(null)}>
                                        {t('partners.btn_cancel')}
                                    </Button>
                                    <Button type="submit">{t('partners.btn_confirm_paid')}</Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Partner Staff Logins Modal */}
            {staffTargetPartner && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Users className="h-5 w-5" />
                                {t('partners.staff_modal_title', { name: staffTargetPartner.name })}
                            </CardTitle>
                            <CardDescription>
                                {t('partners.staff_modal_desc')}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="space-y-2">
                                <h4 className="text-sm font-medium">{t('partners.staff_current')}</h4>
                                {!staffTargetPartner.staff_memberships?.length ? (
                                    <p className="rounded-2xl border border-dashed p-3 text-sm text-muted-foreground">
                                        {t('partners.staff_empty')}
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {staffTargetPartner.staff_memberships.map((member) => (
                                            <div
                                                key={member.id}
                                                className="flex flex-col justify-between gap-2 rounded-2xl border p-3 sm:flex-row sm:items-center"
                                            >
                                                <div className="text-sm">
                                                    <div className="flex items-center gap-2 font-medium">
                                                        <span>{member.user?.full_name || 'Staff Member'}</span>
                                                        <Badge variant="outline" className="capitalize">
                                                            {member.staff_role}
                                                        </Badge>
                                                        <Badge variant={member.is_active ? 'default' : 'secondary'}>
                                                            {member.is_active ? t('partners.staff_active') : t('partners.staff_suspended')}
                                                        </Badge>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {member.user?.email}
                                                        {member.user?.phone_number ? ` · ${member.user.phone_number}` : ''}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => handleToggleStaff(member.id)}
                                                    >
                                                        {member.is_active ? t('partners.staff_suspend') : t('partners.staff_enable')}
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={() => handleRemoveStaff(member.id)}
                                                        className="text-destructive hover:text-destructive"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <form onSubmit={handleCreateStaff} className="space-y-4 border-t pt-4">
                                <h4 className="text-sm font-medium">{t('partners.staff_add_title')}</h4>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div>
                                        <Label>{t('partners.staff_full_name')}</Label>
                                        <Input
                                            required
                                            value={staffForm.full_name}
                                            onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
                                            placeholder="Dilshod Karimov"
                                        />
                                    </div>
                                    <div>
                                        <Label>{t('partners.staff_role')}</Label>
                                        <select
                                            value={staffForm.staff_role}
                                            onChange={(e) =>
                                                setStaffForm({
                                                    ...staffForm,
                                                    staff_role: e.target.value as 'director' | 'manager' | 'accountant',
                                                })
                                            }
                                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                        >
                                            <option value="director">{t('partners.staff_role_director')}</option>
                                            <option value="manager">{t('partners.staff_role_manager')}</option>
                                            <option value="accountant">{t('partners.staff_role_accountant')}</option>
                                        </select>
                                    </div>
                                    <div>
                                        <Label>{t('partners.staff_email')}</Label>
                                        <Input
                                            type="email"
                                            required
                                            value={staffForm.email}
                                            onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                                            placeholder="director@center.uz"
                                        />
                                    </div>
                                    <div>
                                        <Label>{t('partners.staff_phone')}</Label>
                                        <Input
                                            value={staffForm.phone_number}
                                            onChange={(e) => setStaffForm({ ...staffForm, phone_number: e.target.value })}
                                            placeholder="+998901234567"
                                        />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <Label>{t('partners.staff_password')}</Label>
                                        <Input
                                            type="password"
                                            minLength={8}
                                            value={staffForm.password}
                                            onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                                            placeholder={t('partners.staff_password_ph')}
                                        />
                                    </div>
                                </div>
                                <div className="flex justify-end gap-2">
                                    <Button type="button" variant="outline" onClick={() => setStaffPartnerId(null)}>
                                        {t('partners.btn_close')}
                                    </Button>
                                    <Button type="submit">{t('partners.btn_save_staff')}</Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Edit Partner Modal */}
            {editingPartner && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                    onClick={() => setEditingPartner(null)}
                >
                    <Card
                        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <CardHeader className="flex flex-row items-start justify-between gap-3">
                            <div>
                                <CardTitle className="flex items-center gap-2">
                                    <Edit className="h-5 w-5" />
                                    {t('partners.edit_modal_title', { name: editingPartner.name })}
                                </CardTitle>
                                <CardDescription>
                                    {t('partners.edit_modal_desc')}
                                </CardDescription>
                            </div>
                            <Button type="button" size="sm" variant="ghost" onClick={() => setEditingPartner(null)}>
                                <X className="h-4 w-4" />
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleUpdatePartnerSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                <div>
                                    <Label>{t('partners.field_display_name')}</Label>
                                    <Input
                                        required
                                        value={editPartnerForm.name}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_legal_name')}</Label>
                                    <Input
                                        required
                                        value={editPartnerForm.legal_name}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, legal_name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_legal_type')}</Label>
                                    <select
                                        value={editPartnerForm.legal_type}
                                        onChange={(e) =>
                                            setEditPartnerForm({
                                                ...editPartnerForm,
                                                legal_type: e.target.value as 'mchj' | 'yatt',
                                            })
                                        }
                                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                    >
                                        <option value="mchj">{t('partners.legal_mchj')}</option>
                                        <option value="yatt">{t('partners.legal_yatt')}</option>
                                    </select>
                                </div>
                                <div>
                                    <Label>{t('partners.field_share_rate_req')}</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={50}
                                        step="0.5"
                                        required
                                        value={editPartnerForm.commission_rate_percent}
                                        onChange={(e) =>
                                            setEditPartnerForm({ ...editPartnerForm, commission_rate_percent: e.target.value })
                                        }
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_status')}</Label>
                                    <select
                                        value={editPartnerForm.status}
                                        onChange={(e) =>
                                            setEditPartnerForm({
                                                ...editPartnerForm,
                                                status: e.target.value as 'active' | 'paused' | 'terminated',
                                            })
                                        }
                                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                    >
                                        <option value="active">{t('partners.status_active')}</option>
                                        <option value="paused">{t('partners.status_paused')}</option>
                                        <option value="terminated">{t('partners.status_terminated')}</option>
                                    </select>
                                </div>
                                <div>
                                    <Label>{t('partners.field_inn')}</Label>
                                    <Input
                                        value={editPartnerForm.inn_stir}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, inn_stir: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_bank_account')}</Label>
                                    <Input
                                        value={editPartnerForm.bank_account}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, bank_account: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_bank_mfo')}</Label>
                                    <Input
                                        value={editPartnerForm.bank_mfo}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, bank_mfo: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_bank_name')}</Label>
                                    <Input
                                        value={editPartnerForm.bank_name}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, bank_name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_contract')}</Label>
                                    <Input
                                        value={editPartnerForm.contract_number}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, contract_number: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_phone')}</Label>
                                    <Input
                                        value={editPartnerForm.contact_phone}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, contact_phone: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <Label>{t('partners.field_email')}</Label>
                                    <Input
                                        type="email"
                                        value={editPartnerForm.contact_email}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, contact_email: e.target.value })}
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <Label>{t('partners.field_notes')}</Label>
                                    <Input
                                        value={editPartnerForm.notes}
                                        onChange={(e) => setEditPartnerForm({ ...editPartnerForm, notes: e.target.value })}
                                        placeholder={t('partners.field_notes_ph')}
                                    />
                                </div>

                                <div className="space-y-2 md:col-span-3">
                                    <Label>{t('partners.field_linked_promos_count', { count: editPartnerForm.promo_code_ids.length })}</Label>
                                    {allPromoCodes.length === 0 ? (
                                        <p className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
                                            {t('partners.no_promos_yet')}
                                        </p>
                                    ) : (
                                        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-2xl border p-3">
                                            {allPromoCodes.map((promo) => {
                                                const selected = editPartnerForm.promo_code_ids.includes(promo.id);
                                                return (
                                                    <button
                                                        key={promo.id}
                                                        type="button"
                                                        onClick={() =>
                                                            setEditPartnerForm((prev) => ({
                                                                ...prev,
                                                                promo_code_ids: toggleIdInList(prev.promo_code_ids, promo.id),
                                                            }))
                                                        }
                                                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                                                            selected
                                                                ? 'border-brand-navy bg-brand-navy text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                                                                : 'border-border bg-background hover:bg-muted'
                                                        }`}
                                                    >
                                                        <span className="font-mono font-bold">{promo.code}</span>
                                                        <span className="opacity-75">· {promo.discount_label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <VerifiedTeacherSelector
                                    teachers={verifiedTeachers}
                                    selectedIds={editPartnerForm.teacher_ids}
                                    onToggle={(teacherId) =>
                                        setEditPartnerForm((prev) => ({
                                            ...prev,
                                            teacher_ids: toggleIdInList(prev.teacher_ids, teacherId),
                                        }))
                                    }
                                    label={t('partners.field_verified_teachers_count', { count: editPartnerForm.teacher_ids.length })}
                                    searchPlaceholder={t('partners.search_verified_teachers')}
                                    emptyText={t('partners.no_verified_teachers')}
                                />

                                <div className="flex justify-end gap-2 md:col-span-3">
                                    <Button type="button" variant="outline" onClick={() => setEditingPartner(null)}>
                                        {t('partners.btn_cancel')}
                                    </Button>
                                    <Button type="submit">{t('partners.btn_save_changes')}</Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Partner Breakdown Drill-Down Modal (Teachers by default, Students selectable) */}
            {detailTargetPartner && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                    onClick={() => setDetailPartnerId(null)}
                >
                    <Card
                        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-xl">
                                    <Building2 className="h-5 w-5" />
                                    {detailTargetPartner.name}
                                </CardTitle>
                                <CardDescription>
                                    {detailTargetPartner.legal_name} ({detailTargetPartner.legal_type.toUpperCase()}) ·{' '}
                                    {detailTargetPartner.commission_rate_bps / 100}%
                                </CardDescription>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        const target = detailTargetPartner;
                                        setDetailPartnerId(null);
                                        openEditPartner(target);
                                    }}
                                    className="gap-1.5"
                                >
                                    <Edit className="h-3.5 w-3.5" />
                                    {t('partners.btn_edit_partner')}
                                </Button>
                                <Button type="button" size="sm" variant="ghost" onClick={() => setDetailPartnerId(null)}>
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-5">
                            {/* Partner Summary KPIs */}
                            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted/50 p-4 sm:grid-cols-5">
                                <div>
                                    <div className="text-xs text-muted-foreground">{t('partners.detail_kpi_teachers')}</div>
                                    <div className="text-lg font-bold tabular-nums">
                                        {detailTargetPartner.total_teachers ?? 0}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-xs text-muted-foreground">{t('partners.detail_kpi_students')}</div>
                                    <div className="text-lg font-bold tabular-nums">
                                        {detailTargetPartner.total_students ?? 0}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-xs text-muted-foreground">{t('partners.col_conversations')}</div>
                                    <div className="text-lg font-bold tabular-nums">
                                        {detailTargetPartner.related_sessions_count ?? 0}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-xs text-muted-foreground">{t('partners.detail_kpi_duration')}</div>
                                    <div className="flex items-center gap-1 text-lg font-bold tabular-nums">
                                        <Clock className="h-4 w-4 text-muted-foreground" />
                                        {formatDuration(detailTargetPartner.related_duration_minutes)}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-xs text-muted-foreground">{t('partners.col_income')}</div>
                                    <div className="text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                        {formatUzs(detailTargetPartner.calculated_income_uzs)}
                                    </div>
                                </div>
                            </div>

                            {/* Teachers vs Students Toggle */}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="inline-grid grid-cols-2 rounded-xl border bg-muted/40 p-1">
                                    <button
                                        type="button"
                                        onClick={() => setDetailViewMode('teachers')}
                                        className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                                            detailViewMode === 'teachers'
                                                ? 'bg-brand-navy text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        <GraduationCap className="h-3.5 w-3.5" />
                                        {t('partners.detail_teachers_tab', { count: detailTargetPartner.promo_teachers_breakdown?.length ?? 0 })}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDetailViewMode('students')}
                                        className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                                            detailViewMode === 'students'
                                                ? 'bg-brand-navy text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                                                : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        <Users className="h-3.5 w-3.5" />
                                        {t('partners.detail_students_tab', { count: detailTargetPartner.promo_students_breakdown?.length ?? 0 })}
                                    </button>
                                </div>

                                {(detailTargetPartner.linked_promo_codes?.length ?? 0) > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                        <span className="text-muted-foreground">{t('partners.detail_linked_promos')}</span>
                                        {detailTargetPartner.linked_promo_codes!.map((promo) => (
                                            <Badge key={promo.id} variant="outline" className="font-mono">
                                                {promo.code}
                                            </Badge>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Teachers List (Default) */}
                            {detailViewMode === 'teachers' && (
                                <div className="overflow-x-auto rounded-2xl border">
                                    {(detailTargetPartner.promo_teachers_breakdown?.length ?? 0) === 0 ? (
                                        <div className="p-8 text-center text-sm text-muted-foreground">
                                            {t('partners.detail_no_teachers')}
                                        </div>
                                    ) : (
                                        <table className="w-full text-left text-sm">
                                            <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                                                <tr>
                                                    <th className="px-4 py-3">{t('partners.detail_col_teacher')}</th>
                                                    <th className="px-4 py-3 text-right">{t('partners.col_conversations')}</th>
                                                    <th className="px-4 py-3 text-right">{t('partners.detail_col_duration')}</th>
                                                    <th className="px-4 py-3 text-right">{t('partners.detail_col_teacher_earnings')}</th>
                                                    <th className="px-4 py-3 text-right">
                                                        {t('partners.detail_col_partner_income', { rate: detailTargetPartner.commission_rate_bps / 100 })}
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {detailTargetPartner.promo_teachers_breakdown!.map((row) => (
                                                    <tr key={row.id} className="hover:bg-muted/30">
                                                        <td className="px-4 py-3">
                                                            <div className="font-semibold">{row.full_name}</div>
                                                            <div className="text-xs text-muted-foreground">{row.email}</div>
                                                            {row.promo_codes.length > 0 && (
                                                                <div className="mt-1 flex flex-wrap gap-1">
                                                                    {row.promo_codes.map((code) => (
                                                                        <span
                                                                            key={code}
                                                                            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                                                                        >
                                                                            {code}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                                                            {row.sessions_count}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                                                            {formatDuration(row.total_duration_minutes)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                                                            {formatUzs(row.teacher_earnings_uzs)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                                            {formatUzs(row.partner_income_uzs)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                            )}

                            {/* Students List */}
                            {detailViewMode === 'students' && (
                                <div className="overflow-x-auto rounded-2xl border">
                                    {(detailTargetPartner.promo_students_breakdown?.length ?? 0) === 0 ? (
                                        <div className="p-8 text-center text-sm text-muted-foreground">
                                            {t('partners.detail_no_students')}
                                        </div>
                                    ) : (
                                        <table className="w-full text-left text-sm">
                                            <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                                                <tr>
                                                    <th className="px-4 py-3">{t('partners.detail_col_student')}</th>
                                                    <th className="px-4 py-3 text-right">{t('partners.col_conversations')}</th>
                                                    <th className="px-4 py-3 text-right">{t('partners.detail_col_duration')}</th>
                                                    <th className="px-4 py-3 text-right">{t('partners.detail_col_lesson_volume')}</th>
                                                    <th className="px-4 py-3 text-right">
                                                        {t('partners.detail_col_partner_income', { rate: detailTargetPartner.commission_rate_bps / 100 })}
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {detailTargetPartner.promo_students_breakdown!.map((row) => (
                                                    <tr key={row.id} className="hover:bg-muted/30">
                                                        <td className="px-4 py-3">
                                                            <div className="font-semibold">{row.full_name}</div>
                                                            <div className="text-xs text-muted-foreground">{row.email}</div>
                                                            {row.promo_codes.length > 0 && (
                                                                <div className="mt-1 flex flex-wrap gap-1">
                                                                    {row.promo_codes.map((code) => (
                                                                        <span
                                                                            key={code}
                                                                            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                                                                        >
                                                                            {code}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                                                            {row.sessions_count}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                                                            {formatDuration(row.total_duration_minutes)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                                                            {formatUzs(row.paid_total_uzs)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                                            {formatUzs(row.partner_income_uzs)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            )}
        </>
    );
}

AdminPartners.layout = {
    breadcrumbs: [
        { title: 'Overview', href: '/admin/overview' },
        { title: 'Partner Centers', href: '/admin/partners' },
    ],
};
