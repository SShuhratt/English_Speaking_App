import React, { useState } from 'react';
import AppLayout from '@/layouts/app-layout';
import { Head, Link, setLayoutProps, usePage, router } from '@inertiajs/react';
import { useTranslation } from '@/hooks/use-translation';
import { Button } from '@/components/ui/button';
import DeleteUserModal from '@/components/delete-user-modal';
import {
    Star,
    Video,
    User,
    Award,
    Users,
    FileText,
    MessageCircle,
    Calendar,
    Clock,
    X,
    Info,
    Check,
    Sparkles,
    Loader2,
    ExternalLink,
    Trash2,
    ShieldCheck,
    ShieldAlert,
    Eye,
    Maximize2,
    Package,
    CheckCircle2,
    AlertCircle,
    Phone,
    Send,
    Mail,
} from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { CertificatePreviewModal } from '@/components/certificates/CertificatePreviewModal';
import PaymentModal from '@/components/PaymentModal';
import ShareProfileDropdown from '@/components/ShareProfileDropdown';
import PromoCodeField, {
    AppliedPromoState,
    SharedPromoCodeItem,
    buildBookingPromoPayload,
} from '@/components/booking/PromoCodeField';
import {
    formatDuration,
    formatHours,
    formatMinutes,
    formatRateUnit,
    formatRemainingBalance,
    formatSpeakingTime,
} from '@/lib/duration';
import {
    getCertificateDefinition,
    LANGUAGE_OPTIONS,
    getDefaultLanguageForExam,
} from '@/config/certificates';

export interface TeacherPackage {
    id: string;
    teacher_id: string;
    title: string;
    total_hours: number;
    total_minutes: number;
    price: number;
    discount_percentage?: number | null;
    description?: string | null;
    is_active: boolean;
}

export interface PupilPackage {
    id: string;
    pupil_id: string;
    teacher_id: string;
    teacher_package_id: string;
    package_title: string;
    total_minutes: number;
    remaining_minutes: number;
    price_paid: number;
    payment_status: 'pending' | 'verifying' | 'paid' | 'rejected';
    payment_rejection_reason?: string | null;
    status: 'active' | 'exhausted' | 'expired' | 'cancelled';
    created_at?: string;
}

interface Feedback {
    id: string;
    rating: number;
    comment: string;
    created_at: string;
    author?: {
        full_name: string;
        avatar?: string;
    };
}

interface Teacher {
    id: string;
    full_name: string;
    email?: string;
    phone_number?: string | null;
    telegram_username?: string | null;
    telegram_chat_id?: string | number | null;
    google_connected?: boolean;
    created_at?: string;
    avatar?: string;
    gender?: string;
    email_verified_at?: string;
    teacher_profile?: {
        phone_number?: string | null;
        overall_level: string;
        speaking_band?: string | number;
        experience_years: string | number;
        workplace?: string;
        age?: number;
        certificates?: any;
        rating_cache: number;
        labels?: string[];
        headline?: string;
        bio?: string;
        intro_video_url?: string;
        price?: number;
        is_verified?: boolean;
        is_approved?: boolean;
    };
    feedbacks?: Feedback[];
}

interface Props {
    teacher: Teacher;
    hasEligibleTrial?: boolean;
    trialPrice?: number;
    conversationStats?: {
        total_conversations: number;
        total_minutes: number;
        total_time_formatted: string;
    };
    packages?: TeacherPackage[];
    upcomingGroupSessions?: any[];
    activePupilPackage?: PupilPackage | null;
    activePupilPackages?: PupilPackage[];
    totalActivePackageMinutes?: number;
    pendingPupilPackage?: PupilPackage | null;
    sharedPromoCodes?: SharedPromoCodeItem[];
}

export default function TeacherProfile({
    teacher,
    hasEligibleTrial = true,
    trialPrice,
    conversationStats,
    packages = [],
    upcomingGroupSessions = [],
    activePupilPackage = null,
    activePupilPackages = [],
    totalActivePackageMinutes,
    pendingPupilPackage = null,
    sharedPromoCodes = [],
}: Props) {
    const { auth } = usePage<any>().props;
    const { t, locale } = useTranslation();

    const cumulativeRemainingMinutes =
        totalActivePackageMinutes ??
        (activePupilPackages && activePupilPackages.length > 0
            ? activePupilPackages.reduce((acc, p) => acc + (p.remaining_minutes || 0), 0)
            : activePupilPackage?.remaining_minutes ?? 0);

    const [lessonType, setLessonType] = React.useState<'trial' | 'full'>(
        cumulativeRemainingMinutes > 0
            ? 'full'
            : hasEligibleTrial
              ? 'trial'
              : 'full',
    );
    const [deletingUser, setDeletingUser] = React.useState<{
        id: string;
        name: string;
    } | null>(null);
    const [selectedDuration, setSelectedDuration] = React.useState<number>(60);
    const [selectedCertForPreview, setSelectedCertForPreview] = React.useState<any | null>(null);
    const [purchasingPackage, setPurchasingPackage] = React.useState<TeacherPackage | null>(null);
    const [submittingPurchase, setSubmittingPurchase] = React.useState(false);
    const [enrollingGroupId, setEnrollingGroupId] = React.useState<string | null>(null);
    const [paymentModalPackage, setPaymentModalPackage] = React.useState<{
        title: string;
        price: number;
        teacherName: string;
        pupilPackageId?: string | number;
        groupEnrollmentId?: string | number;
    } | null>(null);

    // Raw certificates normalization
    const rawCerts = teacher.teacher_profile?.certificates ?? [];
    const normalizedCerts = React.useMemo(() => {
        if (!rawCerts) return [];
        const certsArray =
            typeof rawCerts === 'string' ? JSON.parse(rawCerts) : rawCerts;
        return (Array.isArray(certsArray) ? certsArray : []).map((c: any) => {
            if (typeof c === 'string') {
                const isUrl = c.startsWith('http') || c.startsWith('/storage');
                return {
                    type: 'ielts',
                    language: 'english',
                    custom_type_name: '',
                    custom_language: '',
                    title: isUrl ? 'IELTS Certificate' : c,
                    overall: '',
                    listening: '',
                    reading: '',
                    writing: '',
                    speaking: '',
                    sub_scores: {},
                    file_url: isUrl ? c : null,
                    file_name: isUrl ? c.substring(c.lastIndexOf('/') + 1) : '',
                    status: 'verified',
                };
            }
            const certType = c.type ?? 'ielts';
            const certLang =
                c.language ?? (getDefaultLanguageForExam(certType) || 'english');
            const customName = c.custom_type_name ?? '';
            const def = getCertificateDefinition(certType);

            const isFileName = (str: string) => {
                if (!str) return true;
                return (
                    /\.(jpg|jpeg|png|pdf|webp|svg|gif)$/i.test(str) ||
                    /^IMG_/i.test(str) ||
                    str.includes('/')
                );
            };

            let displayTitle = c.title || '';
            if (!displayTitle || isFileName(displayTitle)) {
                if (
                    certType === 'other' &&
                    customName &&
                    !isFileName(customName)
                ) {
                    displayTitle = customName;
                } else {
                    displayTitle = def.label;
                }
            }
            return {
                type: certType,
                language: certLang,
                custom_type_name: customName,
                custom_language: c.custom_language ?? '',
                title: displayTitle,
                overall: c.overall ?? '',
                listening: c.listening ?? '',
                reading: c.reading ?? '',
                writing: c.writing ?? '',
                speaking: c.speaking ?? '',
                sub_scores:
                    c.sub_scores && typeof c.sub_scores === 'object'
                        ? c.sub_scores
                        : {},
                file_url: c.file_url ?? null,
                file_name: c.file_name ?? '',
                status: c.status ?? 'pending',
            };
        });
    }, [rawCerts]);

    // Layout breadcrumbs
    React.useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                { title: 'find teachers', href: '/pupil/teachers' },
                {
                    title: teacher.full_name,
                    href: `/pupil/teachers/${teacher.id}`,
                },
            ],
        });
    }, [teacher.full_name, teacher.id]);

    // Initials for avatar
    const initials = teacher.full_name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase();

    // Next 7 days generator
    const next7Days = React.useMemo(() => {
        const days = [];
        const today = new Date();
        for (let i = 0; i < 7; i++) {
            const d = new Date();
            d.setDate(today.getDate() + i);
            days.push(d);
        }
        return days;
    }, []);

    // Booking & Slots State
    const [selectedDate, setSelectedDate] = React.useState<Date>(next7Days[0]);
    const [slots, setSlots] = React.useState<any[]>([]);
    const [loadingSlots, setLoadingSlots] = React.useState(false);
    const [pickedSlot, setPickedSlot] = React.useState<any | null>(null);
    const [confirmingSlot, setConfirmingSlot] = React.useState<any | null>(
        null,
    );
    const [booking, setBooking] = React.useState(false);
    const [appliedPromo, setAppliedPromo] = React.useState<AppliedPromoState | null>(null);

    React.useEffect(() => {
        setAppliedPromo(null);
    }, [confirmingSlot?.start_at, selectedDuration, lessonType]);

    // Custom time slot inputs
    const [selectedStartStr, setSelectedStartStr] = React.useState('');
    const [selectedEndStr, setSelectedEndStr] = React.useState('');
    const [selectedTopics, setSelectedTopics] = React.useState<string[]>([]);
    const [otherChecked, setOtherChecked] = React.useState(false);
    const [customTopic, setCustomTopic] = React.useState('');

    // Video play state
    const [isPlayingVideo, setIsPlayingVideo] = React.useState(false);

    // Helpers
    const formatDateString = (date: Date) => {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    const formatTimeToHHMM = (date: Date) => {
        const h = String(date.getHours()).padStart(2, '0');
        const m = String(date.getMinutes()).padStart(2, '0');
        return `${h}:${m}`;
    };

    // Load slots for selectedDate
    const fetchSlots = async () => {
        setLoadingSlots(true);
        try {
            const dateStr = formatDateString(selectedDate);
            const response = await axios.get(
                `/bookings/slots/${teacher.id}?date=${dateStr}`,
            );
            const fetchedSlots = Array.isArray(response.data)
                ? response.data
                : response.data.slots || [];
            setSlots(fetchedSlots);
            setPickedSlot(null);
        } catch (error) {
            toast.error('Failed to load slots');
        } finally {
            setLoadingSlots(false);
        }
    };

    React.useEffect(() => {
        fetchSlots();

        // Realtime echo setup
        const channel = window.Echo.channel(`teacher.${teacher.id}`);
        channel.listen('.booking.updated', () => {
            fetchSlots();
        });

        return () => {
            window.Echo.leaveChannel(`teacher.${teacher.id}`);
        };
    }, [selectedDate, teacher.id]);

    // Handle Custom range time calculations
    React.useEffect(() => {
        if (confirmingSlot) {
            const start = new Date(confirmingSlot.start_at);
            const end = new Date(confirmingSlot.end_at);
            setSelectedStartStr(formatTimeToHHMM(start));

            // Default to start + 30 minutes
            const defaultEnd = new Date(start.getTime() + 30 * 60 * 1000);
            if (defaultEnd.getTime() > end.getTime()) {
                setSelectedEndStr(formatTimeToHHMM(end));
            } else {
                setSelectedEndStr(formatTimeToHHMM(defaultEnd));
            }

            setSelectedTopics([]);
            setOtherChecked(false);
            setCustomTopic('');
        }
    }, [confirmingSlot]);

    const getSelectedStartAndEnd = () => {
        if (!confirmingSlot) return null;

        const baseDate = new Date(confirmingSlot.start_at);
        const [sh, sm] = selectedStartStr.split(':').map(Number);
        const startLocalDate = new Date(
            baseDate.getFullYear(),
            baseDate.getMonth(),
            baseDate.getDate(),
            sh,
            sm,
        );

        const [eh, em] = selectedEndStr.split(':').map(Number);
        const endLocalDate = new Date(
            baseDate.getFullYear(),
            baseDate.getMonth(),
            baseDate.getDate(),
            eh,
            em,
        );

        return { start: startLocalDate, end: endLocalDate };
    };

    const validateSelectedRange = () => {
        if (!confirmingSlot) return true;
        if (!confirmingSlot.is_all_time) return true;

        const dates = getSelectedStartAndEnd();
        if (!dates) return false;

        const limitStart = new Date(confirmingSlot.start_at);
        const limitEnd = new Date(confirmingSlot.end_at);

        return (
            dates.start.getTime() >= limitStart.getTime() &&
            dates.start.getTime() < limitEnd.getTime() &&
            dates.end.getTime() > dates.start.getTime() &&
            dates.end.getTime() <= limitEnd.getTime()
        );
    };

    const getFinalTopics = () => {
        const topics = [...selectedTopics];
        if (otherChecked && customTopic.trim()) {
            topics.push(customTopic.trim());
        }
        return topics;
    };

    const handleConfirmSubmit = async () => {
        if (!confirmingSlot) return;

        const finalTopics = getFinalTopics();
        if (finalTopics.length === 0) {
            toast.error(
                t('booking.topics_required') ||
                    'Please select at least one topic',
            );
            return;
        }

        let startAt = confirmingSlot.start_at;
        let endAt = confirmingSlot.end_at;

        if (confirmingSlot.is_all_time) {
            const dates = getSelectedStartAndEnd();
            if (!dates || !validateSelectedRange()) {
                toast.error(
                    t('booking.invalid_range') || 'Selected range is invalid',
                );
                return;
            }
            startAt = dates.start.toISOString();
            endAt = dates.end.toISOString();
        } else {
            const durMins = lessonType === 'trial' ? 20 : selectedDuration;
            const startDateObj = new Date(confirmingSlot.start_at);
            const endDateObj = new Date(
                startDateObj.getTime() + durMins * 60000,
            );
            startAt = startDateObj.toISOString();
            endAt = endDateObj.toISOString();
        }

        setBooking(true);
        try {
            await axios.post('/bookings', {
                teacher_id: teacher.id,
                pupil_id: auth.user.id,
                start_at: startAt,
                end_at: endAt,
                topics: finalTopics,
                is_trial: lessonType === 'trial',
                duration_minutes:
                    lessonType === 'trial' ? 20 : selectedDuration,
                ...buildBookingPromoPayload(
                    lessonType === 'trial' || isCoveredByPackage
                        ? null
                        : appliedPromo,
                ),
            });
            toast.success(
                t('booking.success') || 'Appointment booked successfully!',
            );
            setAppliedPromo(null);
            setConfirmingSlot(null);
            fetchSlots();
        } catch (error: any) {
            const serverErrors = error.response?.data?.errors;
            const firstFieldError = serverErrors
                ? (Object.values(serverErrors).flat()[0] as string)
                : null;
            const errorMsg =
                error.response?.data?.message ||
                firstFieldError ||
                t('booking.failed') ||
                'Booking failed';
            toast.error(errorMsg);
        } finally {
            setBooking(false);
        }
    };

    const hourlyPrice = Number(teacher.teacher_profile?.price ?? 0);
    const formattedHourlyPrice =
        hourlyPrice > 0
            ? `${hourlyPrice.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`
            : "0 so'm";

    const calculatedTrialPrice =
        trialPrice && trialPrice > 0
            ? trialPrice
            : hourlyPrice > 0
              ? Math.round(hourlyPrice / 3 / 1000) * 1000
              : 0;
    const formattedTrialPrice =
        calculatedTrialPrice > 0
            ? `${calculatedTrialPrice.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`
            : "0 so'm";

    const durMins = lessonType === 'trial' ? 20 : selectedDuration;

    const isCoveredByPackage =
        lessonType !== 'trial' &&
        cumulativeRemainingMinutes >= durMins;

    const hasPartialPackage =
        lessonType !== 'trial' &&
        cumulativeRemainingMinutes > 0 &&
        cumulativeRemainingMinutes < durMins;

    const calculatedFullPrice = isCoveredByPackage
        ? 0
        : hourlyPrice > 0
          ? Math.round((hourlyPrice * selectedDuration) / 60)
          : 0;
    const formattedFullPrice = isCoveredByPackage
        ? "0 so'm"
        : calculatedFullPrice > 0
          ? `${calculatedFullPrice.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`
          : "0 so'm";

    const activePrice =
        lessonType === 'trial' ? calculatedTrialPrice : calculatedFullPrice;
    const formattedActivePrice = isCoveredByPackage
        ? "0 so'm"
        : activePrice > 0
          ? `${activePrice.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`
          : "0 so'm";

    const handlePurchasePackage = () => {
        if (!purchasingPackage) return;
        if (!auth?.user) {
            router.visit('/login');
            return;
        }
        if (auth.user.role !== 'pupil') {
            toast.error('Only students can purchase conversation packs.');
            return;
        }

        const packageToPay = purchasingPackage;

        setSubmittingPurchase(true);
        router.post(
            '/pupil/packages/purchase',
            {
                teacher_package_id: purchasingPackage.id,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setPurchasingPackage(null);
                    setPaymentModalPackage({
                        title: packageToPay.title,
                        price: packageToPay.price,
                        teacherName: teacher.full_name,
                    });
                    toast.success(
                        t('packages.purchase_success') ||
                            'Package purchase request submitted! Admin will verify payment shortly.',
                    );
                },
                onError: (err: any) => {
                    const msg =
                        err?.message ||
                        (typeof err === 'object' ? Object.values(err)[0] : null) ||
                        'Failed to submit purchase.';
                    toast.error(
                        typeof msg === 'string'
                            ? msg
                            : 'Failed to submit purchase.',
                    );
                },
                onFinish: () => {
                    setSubmittingPurchase(false);
                },
            },
        );
    };

    const handleEnrollGroupSession = async (gs: any) => {
        if (gs.my_enrollment?.status === 'pending_payment') {
            setPaymentModalPackage({
                title: gs.title,
                price: Number(gs.price_per_seat),
                teacherName: teacher.full_name,
                groupEnrollmentId: gs.my_enrollment.id,
            });
            return;
        }

        setEnrollingGroupId(gs.id);
        try {
            const response = await axios.post(`/pupil/group-sessions/${gs.id}/enroll`);
            const enrollment = response.data?.enrollment;
            toast.success(
                response.data?.message ||
                    'Seat reserved! Please upload your payment receipt within 15 minutes.',
            );
            setPaymentModalPackage({
                title: gs.title,
                price: Number(gs.price_per_seat),
                teacherName: teacher.full_name,
                groupEnrollmentId: enrollment?.id,
            });
            router.reload({ only: ['upcomingGroupSessions'] });
        } catch (err: any) {
            const msg =
                err?.response?.data?.message ||
                (err?.response?.data?.errors
                    ? Object.values(err.response.data.errors)[0]
                    : null) ||
                'Unable to reserve seat for this group session.';
            toast.error(typeof msg === 'string' ? msg : 'Unable to reserve seat.');
        } finally {
            setEnrollingGroupId(null);
        }
    };

    const genderPronoun =
        teacher.gender === 'male'
            ? 'his'
            : teacher.gender === 'female'
              ? 'her'
              : 'their';

    return (
        <>
            <Head title={`${teacher.full_name} — Teacher · ConvoMate`} />

            {/* Mockup custom styles */}

            <div className="teacher-profile-pupil-container min-h-screen px-4 py-8 md:px-8">
                <style
                    dangerouslySetInnerHTML={{
                        __html: `
                    .teacher-profile-pupil-container {
                        --butter: #F7DE8B;
                        --butter-deep: #F0CE5F;
                        --blue: #A9C6E8;
                        --blue-tint: #EEF4FB;
                        --navy: #1E2A5A;
                        --ink: #22284A;
                        --muted: #6B7394;
                        --line: #E6E9F2;
                        --radius: 22px;
                    }
                    .teacher-profile-pupil-container h1,
                    .teacher-profile-pupil-container h2,
                    .teacher-profile-pupil-container h3,
                    .teacher-profile-pupil-container .bricolage-font {
                        font-family: 'Bricolage Grotesque', sans-serif !important;
                    }
                    .teacher-profile-pupil-container p,
                    .teacher-profile-pupil-container label,
                    .teacher-profile-pupil-container input,
                    .teacher-profile-pupil-container textarea,
                    .teacher-profile-pupil-container select,
                    .teacher-profile-pupil-container span,
                    .teacher-profile-pupil-container button,
                    .teacher-profile-pupil-container div,
                    .teacher-profile-pupil-container aside {
                        font-family: 'Schibsted Grotesk', sans-serif !important;
                    }

                    .teacher-profile-pupil-container {
                        color: var(--ink);
                        background: #FAFBFD;
                        line-height: 1.55;
                        width: 100%;
                    }
                    .teacher-profile-pupil-container .crumb{font-size:13px;color:var(--muted);margin-bottom:16px}
                    .teacher-profile-pupil-container .crumb a{color:var(--muted);text-decoration:none}
                    .teacher-profile-pupil-container .crumb a:hover{color:var(--navy)}

                    .teacher-profile-pupil-container .head-card{
                        background:#fff;border:1px solid var(--line);border-radius:var(--radius);
                        padding:28px;display:flex;gap:24px;align-items:center;position:relative;overflow:hidden;margin-bottom:24px;
                    }
                    .teacher-profile-pupil-container .naqsh{position:absolute;top:14px;right:14px;width:66px;height:66px;opacity:.4;pointer-events:none}
                    .teacher-profile-pupil-container .avatar{
                        width:110px;height:110px;border-radius:26px;flex-shrink:0;
                        background:linear-gradient(135deg,var(--navy),#2E3D7A);
                        display:flex;align-items:center;justify-content:center;
                        font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:38px;color:#fff;
                    }
                    .teacher-profile-pupil-container .avatar-img {
                        width: 110px;
                        height: 110px;
                        border-radius: 26px;
                        flex-shrink: 0;
                        object-fit: cover;
                    }
                    .teacher-profile-pupil-container .head-main{flex:1;min-width:0}
                    .teacher-profile-pupil-container .name-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
                    .teacher-profile-pupil-container .name{font-size:30px;font-weight:800;letter-spacing:-0.7px;color:var(--navy);line-height:1.1}
                    .teacher-profile-pupil-container .verified{
                        display:inline-flex;align-items:center;gap:6px;background:var(--navy);color:#fff;
                        font-size:11.5px;font-weight:700;padding:5px 12px;border-radius:999px;
                    }
                    .teacher-profile-pupil-container .verified svg{width:11px;height:11px}
                    .teacher-profile-pupil-container .headline{font-size:15.5px;color:var(--ink);margin-top:6px;max-width:56ch}
                    .teacher-profile-pupil-container .head-meta{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;align-items:center}
                    .teacher-profile-pupil-container .score-chip{
                        display:flex;align-items:baseline;gap:7px;border-radius:14px;padding:8px 14px;
                        border:1px solid var(--line);background:#fff;
                    }
                    .teacher-profile-pupil-container .score-chip.hero{background:var(--butter);border-color:var(--butter)}
                    .teacher-profile-pupil-container .score-chip .sv{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:18px;color:var(--navy)}
                    .teacher-profile-pupil-container .score-chip .sl{font-size:12px;font-weight:600;color:var(--muted)}
                    .teacher-profile-pupil-container .score-chip.hero .sl{color:#7A6520}
                    .teacher-profile-pupil-container .new-badge{
                        display:inline-flex;align-items:center;gap:7px;
                        background:var(--blue-tint);border:1px solid #D8E5F5;border-radius:999px;
                        padding:8px 14px;font-size:12.5px;font-weight:600;color:var(--navy);
                    }
                    .teacher-profile-pupil-container .new-badge .spark{color:var(--butter-deep)}
                    @media(max-width:700px){
                        .teacher-profile-pupil-container .head-card{flex-direction:column;align-items:flex-start}
                        .teacher-profile-pupil-container .avatar{width:84px;height:84px;font-size:28px;border-radius:20px}
                        .teacher-profile-pupil-container .avatar-img{width:84px;height:84px;border-radius:20px}
                    }

                    .teacher-profile-pupil-container .body-grid{display:grid;grid-template-columns:1fr 330px;gap:24px;align-items:start}
                    @media(max-width:880px){.teacher-profile-pupil-container .body-grid{grid-template-columns:1fr}}

                    .teacher-profile-pupil-container .main-card{background:#fff;border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
                    .teacher-profile-pupil-container .section{padding:26px 28px;border-bottom:1px solid var(--line)}
                    .teacher-profile-pupil-container .section:last-child{border-bottom:none}
                    .teacher-profile-pupil-container .sec-title{
                        display:flex;align-items:center;gap:10px;
                        font-family:'Bricolage Grotesque',sans-serif;font-size:17px;font-weight:700;
                        color:var(--navy);letter-spacing:-0.2px;margin-bottom:16px;
                    }
                    .teacher-profile-pupil-container .sec-title .n{
                        width:26px;height:26px;border-radius:9px;background:var(--blue-tint);
                        display:flex;align-items:center;justify-content:center;flex-shrink:0;
                    }
                    .teacher-profile-pupil-container .sec-title .n svg{width:14px;height:14px;stroke:var(--navy)}

                    .teacher-profile-pupil-container .intro{
                        border-radius:16px;overflow:hidden;position:relative;background:var(--navy);
                        aspect-ratio:16/7.5;display:flex;align-items:center;justify-content:center;cursor:pointer;
                        width:100%;
                    }
                    .teacher-profile-pupil-container .intro .glow{position:absolute;inset:0;background:radial-gradient(ellipse at 30% 20%, rgba(169,198,232,.28), transparent 55%),radial-gradient(ellipse at 80% 90%, rgba(247,222,139,.18), transparent 50%)}
                    .teacher-profile-pupil-container .play{width:56px;height:56px;border-radius:50%;background:var(--butter);display:flex;align-items:center;justify-content:center;z-index:2;transition:transform .2s;box-shadow:0 8px 24px rgba(0,0,0,.25)}
                    .teacher-profile-pupil-container .intro:hover .play{transform:scale(1.07)}
                    .teacher-profile-pupil-container .play svg{width:18px;height:18px;fill:var(--navy);margin-left:2px}
                    .teacher-profile-pupil-container .intro .tag{position:absolute;left:16px;bottom:13px;z-index:2;color:#fff;font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:7px}
                    .teacher-profile-pupil-container .intro .tag .rec{width:7px;height:7px;border-radius:50%;background:var(--butter)}
                    .teacher-profile-pupil-container .intro .dur{position:absolute;right:16px;bottom:13px;z-index:2;color:rgba(255,255,255,.75);font-size:12px}

                    .teacher-profile-pupil-container .bio{font-size:14.5px;color:var(--ink);max-width:62ch;white-space:pre-wrap}
                    .teacher-profile-pupil-container .bio+.bio{margin-top:9px}
                    .teacher-profile-pupil-container .chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
                    .teacher-profile-pupil-container .chip{background:var(--blue-tint);color:var(--navy);border:1px solid #D8E5F5;font-size:13px;font-weight:600;padding:7px 14px;border-radius:999px}

                    .teacher-profile-pupil-container .cert{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px dashed var(--line)}
                    .teacher-profile-pupil-container .cert:first-of-type{padding-top:0}
                    .teacher-profile-pupil-container .cert:last-of-type{border-bottom:none;padding-bottom:0}
                    .teacher-profile-pupil-container .cert-ic{width:38px;height:38px;border-radius:12px;background:var(--blue-tint);display:flex;align-items:center;justify-content:center;flex-shrink:0}
                    .teacher-profile-pupil-container .cert-ic svg{width:16px;height:16px;stroke:var(--navy)}
                    .teacher-profile-pupil-container .cert-body{flex:1;min-width:0}
                    .teacher-profile-pupil-container .cert-name{font-weight:700;font-size:14px}
                    .teacher-profile-pupil-container .cert-sub{font-size:12px;color:var(--muted)}
                    .teacher-profile-pupil-container .cert-badge{font-size:11px;font-weight:700;color:var(--navy);background:var(--butter);padding:4px 11px;border-radius:999px;white-space:nowrap}
                    .teacher-profile-pupil-container .cert-badge.review{background:var(--line);color:var(--muted)}

                    .teacher-profile-pupil-container .fb-empty{
                        border:1.5px dashed var(--blue);border-radius:16px;background:var(--blue-tint);
                        padding:24px;text-align:center;
                    }
                    .teacher-profile-pupil-container .fb-empty .big{font-family:'Bricolage Grotesque',sans-serif;font-size:16.5px;font-weight:700;color:var(--navy)}
                    .teacher-profile-pupil-container .fb-empty p{font-size:13.5px;color:var(--muted);margin-top:5px;max-width:42ch;margin-left:auto;margin-right:auto}

                    .teacher-profile-pupil-container .book{
                        position:sticky;top:24px;
                        background:#fff;border:1px solid var(--line);border-radius:var(--radius);
                        padding:24px;box-shadow:0 12px 40px rgba(30,42,90,.07);overflow:hidden;
                    }
                    .teacher-profile-pupil-container .book .corner{position:absolute;top:-1px;right:-1px;width:58px;height:58px;opacity:.5;pointer-events:none}
                    .teacher-profile-pupil-container .price-row{display:flex;align-items:baseline;gap:8px}
                    .teacher-profile-pupil-container .price{font-family:'Bricolage Grotesque',sans-serif;font-size:29px;font-weight:800;color:var(--navy);letter-spacing:-0.5px}
                    .teacher-profile-pupil-container .per{font-size:13px;color:var(--muted);font-weight:500}
                    .teacher-profile-pupil-container .ltype{
                        border:1.5px solid var(--line);border-radius:16px;padding:14px 16px;cursor:pointer;margin-bottom:12px;position:relative;background:#fff;transition:all .15s;
                    }
                    .teacher-profile-pupil-container .ltype.trial{background:#FFF9E5;border-color:var(--butter-deep)}
                    .teacher-profile-pupil-container .ltype.sel{border-color:var(--navy);box-shadow:0 0 0 1px var(--navy)}
                    .teacher-profile-pupil-container .durs{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}
                    .teacher-profile-pupil-container .dur{border:1.5px solid var(--line);border-radius:999px;padding:6px 13px;font-size:12.5px;font-weight:600;color:var(--ink);cursor:pointer;background:#fff;transition:all .15s}
                    .teacher-profile-pupil-container .dur.sel{background:var(--navy);border-color:var(--navy);color:#fff}
                    .teacher-profile-pupil-container .rail-label{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:20px 0 9px}
                    .teacher-profile-pupil-container .day-tabs{display:flex;gap:6px}
                    .teacher-profile-pupil-container .day-tab{
                        flex:1;text-align:center;border:1px solid var(--line);border-radius:12px;padding:8px 4px;
                        cursor:pointer;background:#fff;transition:all .15s;
                    }
                    .teacher-profile-pupil-container .day-tab .dn{font-size:10.5px;color:var(--muted);font-weight:700;letter-spacing:.03em;text-transform:uppercase}
                    .teacher-profile-pupil-container .day-tab .dd{font-family:'Bricolage Grotesque',sans-serif;font-size:15px;font-weight:700;color:var(--ink)}
                    .teacher-profile-pupil-container .day-tab.active{background:var(--navy);border-color:var(--navy)}
                    .teacher-profile-pupil-container .day-tab.active .dn{color:var(--blue)}
                    .teacher-profile-pupil-container .day-tab.active .dd{color:#fff}
                    .teacher-profile-pupil-container .slots{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
                    .teacher-profile-pupil-container .slot{
                        border:1px solid var(--line);border-radius:999px;padding:7px 14px;font-size:13px;
                        font-weight:600;color:var(--ink);cursor:pointer;background:#fff;transition:all .15s;font-family:inherit;
                    }
                    .teacher-profile-pupil-container .slot:hover{border-color:var(--navy)}
                    .teacher-profile-pupil-container .slot.picked{background:var(--butter);border-color:var(--butter);color:var(--navy)}
                    .teacher-profile-pupil-container .cta{
                        display:block;width:100%;margin-top:20px;border:none;cursor:pointer;
                        background:var(--butter);color:var(--navy);
                        font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:15.5px;
                        padding:15px;border-radius:999px;transition:all .15s;letter-spacing:-0.2px;
                    }
                    .teacher-profile-pupil-container .cta:hover{background:var(--butter-deep);transform:translateY(-1px)}
                    .teacher-profile-pupil-container .cta:disabled{opacity:0.6;cursor:not-allowed}
                    .teacher-profile-pupil-container .book-meta{margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
                    .teacher-profile-pupil-container .bm-row{display:flex;justify-content:space-between;font-size:13px;padding:4px 0}
                    .teacher-profile-pupil-container .bm-row .k{color:var(--muted)}
                    .teacher-profile-pupil-container .bm-row .v{font-weight:600;color:var(--ink)}
                    .teacher-profile-pupil-container .assure{margin-top:14px;font-size:12px;color:var(--muted);text-align:center;line-height:1.5}
                    .teacher-profile-pupil-container .assure b{color:var(--navy)}
                    .teacher-profile-pupil-container .tz{font-size:11.5px;color:var(--muted);margin-top:10px}

                    /* ── Dark Mode Overrides ─────────────────────────────────────── */
                    .dark .teacher-profile-pupil-container {
                        --butter: #F7DE8B;
                        --butter-deep: #F0CE5F;
                        --blue: #93b5d8;
                        --blue-tint: rgba(147, 181, 216, 0.12);
                        --navy: #f8fafc;
                        --ink: #f1f5f9;
                        --muted: #94a3b8;
                        --line: rgba(255, 255, 255, 0.08);
                        background: transparent !important;
                        color: var(--ink);
                    }

                    .dark .teacher-profile-pupil-container .crumb {
                        color: #94a3b8;
                    }
                    .dark .teacher-profile-pupil-container .crumb a {
                        color: #94a3b8;
                    }
                    .dark .teacher-profile-pupil-container .crumb a:hover {
                        color: #fae18e;
                    }

                    .dark .teacher-profile-pupil-container .head-card,
                    .dark .teacher-profile-pupil-container .main-card,
                    .dark .teacher-profile-pupil-container .book {
                        background: #0d1b3e !important;
                        border-color: rgba(255, 255, 255, 0.08) !important;
                        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.35);
                    }

                    .dark .teacher-profile-pupil-container .naqsh {
                        stroke: #93b5d8;
                        opacity: 0.18;
                    }

                    .dark .teacher-profile-pupil-container .avatar {
                        background: linear-gradient(135deg, #13244e, #1e3a7a);
                        border: 1px solid rgba(255, 255, 255, 0.12);
                    }

                    .dark .teacher-profile-pupil-container .verified {
                        background: #fae18e;
                        color: #061445;
                    }

                    .dark .teacher-profile-pupil-container .headline {
                        color: #cbd5e1;
                    }

                    .dark .teacher-profile-pupil-container .score-chip {
                        background: #091228 !important;
                        border-color: rgba(255, 255, 255, 0.08) !important;
                    }
                    .dark .teacher-profile-pupil-container .score-chip.hero {
                        background: var(--butter) !important;
                        border-color: var(--butter) !important;
                    }
                    .dark .teacher-profile-pupil-container .score-chip.hero .sv {
                        color: #061445 !important;
                    }
                    .dark .teacher-profile-pupil-container .score-chip.hero .sl {
                        color: #53430f !important;
                    }
                    .dark .teacher-profile-pupil-container .score-chip .sv {
                        color: #f8fafc !important;
                    }
                    .dark .teacher-profile-pupil-container .score-chip .sl {
                        color: #94a3b8 !important;
                    }

                    .dark .teacher-profile-pupil-container .new-badge {
                        background: rgba(147, 181, 216, 0.12) !important;
                        border-color: rgba(147, 181, 216, 0.2) !important;
                        color: #93b5d8 !important;
                    }

                    .dark .teacher-profile-pupil-container .section {
                        border-color: rgba(255, 255, 255, 0.08) !important;
                    }

                    .dark .teacher-profile-pupil-container .sec-title {
                        color: #f8fafc !important;
                    }
                    .dark .teacher-profile-pupil-container .sec-title .n {
                        background: rgba(147, 181, 216, 0.12) !important;
                    }
                    .dark .teacher-profile-pupil-container .sec-title .n svg {
                        stroke: #fae18e !important;
                    }

                    .dark .teacher-profile-pupil-container .intro {
                        background: #091228 !important;
                        border: 1px solid rgba(255, 255, 255, 0.08) !important;
                    }
                    .dark .teacher-profile-pupil-container .play svg {
                        fill: #061445;
                    }

                    .dark .teacher-profile-pupil-container .bio {
                        color: #cbd5e1;
                    }

                    .dark .teacher-profile-pupil-container .chip {
                        background: rgba(147, 181, 216, 0.1) !important;
                        border-color: rgba(147, 181, 216, 0.2) !important;
                        color: #cbd5e1 !important;
                    }

                    .dark .teacher-profile-pupil-container .cert {
                        border-color: rgba(255, 255, 255, 0.08) !important;
                    }
                    .dark .teacher-profile-pupil-container .cert-ic {
                        background: rgba(147, 181, 216, 0.12) !important;
                    }
                    .dark .teacher-profile-pupil-container .cert-ic svg {
                        stroke: #fae18e !important;
                    }
                    .dark .teacher-profile-pupil-container .cert-badge.review {
                        background: rgba(255, 255, 255, 0.08) !important;
                        color: #94a3b8 !important;
                    }

                    .dark .teacher-profile-pupil-container .fb-empty {
                        background: rgba(147, 181, 216, 0.05) !important;
                        border-color: rgba(147, 181, 216, 0.25) !important;
                    }
                    .dark .teacher-profile-pupil-container .fb-empty .big {
                        color: #f8fafc !important;
                    }
                    .dark .teacher-profile-pupil-container .fb-empty p {
                        color: #94a3b8 !important;
                    }

                    .dark .teacher-profile-pupil-container .book .corner {
                        stroke: #fae18e !important;
                        opacity: 0.2 !important;
                    }
                    .dark .teacher-profile-pupil-container .price {
                        color: #f8fafc !important;
                    }
                    .dark .teacher-profile-pupil-container .per {
                        color: #94a3b8 !important;
                    }
                    .dark .teacher-profile-pupil-container .rail-label {
                        color: #94a3b8 !important;
                    }

                    .dark .teacher-profile-pupil-container .ltype {
                        background: #091228 !important;
                        border-color: rgba(255, 255, 255, 0.08) !important;
                    }
                    .dark .teacher-profile-pupil-container .ltype.trial {
                        background: rgba(247, 222, 139, 0.06) !important;
                        border-color: rgba(240, 206, 95, 0.35) !important;
                    }
                    .dark .teacher-profile-pupil-container .ltype.sel {
                        border-color: #fae18e !important;
                        box-shadow: 0 0 0 1px #fae18e !important;
                    }

                    .dark .teacher-profile-pupil-container .dur {
                        background: #091228 !important;
                        border-color: rgba(255, 255, 255, 0.08) !important;
                        color: #cbd5e1 !important;
                    }
                    .dark .teacher-profile-pupil-container .dur:hover {
                        border-color: #93b5d8 !important;
                        color: #f8fafc !important;
                    }
                    .dark .teacher-profile-pupil-container .dur.sel {
                        background: #fae18e !important;
                        border-color: #fae18e !important;
                        color: #061445 !important;
                    }

                    .dark .teacher-profile-pupil-container .day-tab {
                        background: #091228 !important;
                        border-color: rgba(255, 255, 255, 0.08) !important;
                    }
                    .dark .teacher-profile-pupil-container .day-tab .dn {
                        color: #94a3b8 !important;
                    }
                    .dark .teacher-profile-pupil-container .day-tab .dd {
                        color: #f8fafc !important;
                    }
                    .dark .teacher-profile-pupil-container .day-tab.active {
                        background: #14234b !important;
                        border-color: #fae18e !important;
                    }
                    .dark .teacher-profile-pupil-container .day-tab.active .dn {
                        color: #fae18e !important;
                    }
                    .dark .teacher-profile-pupil-container .day-tab.active .dd {
                        color: #f8fafc !important;
                    }

                    .dark .teacher-profile-pupil-container .slots {
                        display: flex; gap: 7px; flex-wrap: wrap; margin-top: 10px;
                    }
                    .dark .teacher-profile-pupil-container .slot {
                        background: #091228 !important;
                        border-color: rgba(255, 255, 255, 0.08) !important;
                        color: #cbd5e1 !important;
                    }
                    .dark .teacher-profile-pupil-container .slot:hover {
                        border-color: #fae18e !important;
                        color: #f8fafc !important;
                    }
                    .dark .teacher-profile-pupil-container .slot.picked {
                        background: #fae18e !important;
                        border-color: #fae18e !important;
                        color: #061445 !important;
                    }

                    .dark .teacher-profile-pupil-container .cta {
                        background: #fae18e !important;
                        color: #061445 !important;
                    }
                    .dark .teacher-profile-pupil-container .cta:hover {
                        background: #f0d070 !important;
                    }

                    .dark .teacher-profile-pupil-container .book-meta {
                        border-color: rgba(255, 255, 255, 0.08) !important;
                    }
                    .dark .teacher-profile-pupil-container .bm-row .k {
                        color: #94a3b8 !important;
                    }
                    .dark .teacher-profile-pupil-container .bm-row .v {
                        color: #f8fafc !important;
                    }

                    .dark .teacher-profile-pupil-container .assure {
                        color: #94a3b8 !important;
                    }
                    .dark .teacher-profile-pupil-container .assure b {
                        color: #f8fafc !important;
                    }
                    .dark .teacher-profile-pupil-container .tz {
                        color: #94a3b8 !important;
                    }
                `,
                    }}
                />

                {/* Breadcrumbs */}
                <div className="crumb">
                    <Link href="/pupil/teachers">Find Teachers</Link> /{' '}
                    {teacher.full_name}
                </div>

                {/* 1. Header Card */}
                <div className="head-card shadow-sm">
                    <svg
                        className="naqsh"
                        viewBox="0 0 80 80"
                        fill="none"
                        stroke="#A9C6E8"
                        stroke-width="1.1"
                    >
                        <path d="M40 6 L52 28 L74 40 L52 52 L40 74 L28 52 L6 40 L28 28 Z" />
                        <path d="M40 20 L47 33 L60 40 L47 47 L40 60 L33 47 L20 40 L33 33 Z" />
                        <circle cx="40" cy="40" r="5" />
                    </svg>

                    {teacher.avatar ? (
                        <img
                            src={teacher.avatar}
                            alt={teacher.full_name}
                            className="avatar-img shadow"
                        />
                    ) : (
                        <div className="avatar shadow-lg">{initials}</div>
                    )}

                    <div className="head-main">
                        <div className="name-row">
                            <h1 className="name">{teacher.full_name}</h1>
                            {teacher.teacher_profile?.is_verified && (
                                <span className="verified">
                                    <Check className="h-3 w-3 stroke-[3]" />{' '}
                                    Verified by ConvoMate
                                </span>
                            )}
                        </div>

                        {/* Share Profile — visible to all users */}
                        <div className="mt-2 flex items-center gap-2">
                            <ShareProfileDropdown
                                profileId={teacher.id}
                                name={teacher.full_name}
                                size="default"
                            />
                        </div>

                        {auth?.user?.role === 'admin' && (
                            <div className="my-4 overflow-hidden rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/90 via-white to-blue-50/80 p-4 shadow-sm dark:border-indigo-800/60 dark:from-indigo-950/70 dark:via-gray-900 dark:to-blue-950/50">
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 pb-3 dark:border-indigo-900/50">
                                    <div className="flex items-center gap-2">
                                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                                            <ShieldCheck className="h-5 w-5" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-sm font-bold text-indigo-950 dark:text-indigo-100">
                                                    Admin Teacher Dossier
                                                </h3>
                                                <span className="rounded-md border border-indigo-200 bg-indigo-100/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800 dark:border-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200">
                                                    ID: {teacher.id}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                                Privileged administrative view with full contact details & account records
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            size="sm"
                                            variant={
                                                teacher.teacher_profile?.is_verified
                                                    ? 'outline'
                                                    : 'default'
                                            }
                                            onClick={() => {
                                                router.post(
                                                    `/admin/teachers/${teacher.id}/verify`,
                                                    {
                                                        verified:
                                                            !teacher.teacher_profile
                                                                ?.is_verified,
                                                    },
                                                );
                                            }}
                                            className={
                                                !teacher.teacher_profile?.is_verified
                                                    ? 'h-8 bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700'
                                                    : 'h-8 border-indigo-300 px-3 text-xs font-bold text-indigo-900 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-200'
                                            }
                                        >
                                            {teacher.teacher_profile?.is_verified
                                                ? t('admin.unverify_teacher')
                                                : t('admin.verify_teacher')}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="destructive"
                                            onClick={() =>
                                                setDeletingUser({
                                                    id: teacher.id,
                                                    name: teacher.full_name,
                                                })
                                            }
                                            className="h-8 bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700"
                                        >
                                            <Trash2 className="mr-1 h-3.5 w-3.5" />{' '}
                                            {t('admin.delete_teacher')}
                                        </Button>
                                    </div>
                                </div>

                                <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                                    {/* Phone Number */}
                                    <div className="flex items-center gap-2.5 rounded-xl border border-gray-100 bg-white/80 p-2.5 shadow-2xs dark:border-gray-800 dark:bg-gray-800/60">
                                        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                                            <Phone className="h-4 w-4" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                                                Phone Number
                                            </div>
                                            {teacher.phone_number ||
                                            teacher.teacher_profile
                                                ?.phone_number ? (
                                                <a
                                                    href={`tel:${teacher.phone_number || teacher.teacher_profile?.phone_number}`}
                                                    className="truncate font-bold text-emerald-700 hover:underline dark:text-emerald-300 block"
                                                >
                                                    {teacher.phone_number ||
                                                        teacher.teacher_profile
                                                            ?.phone_number}
                                                </a>
                                            ) : (
                                                <span className="text-gray-400 italic">No phone recorded</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Telegram Account */}
                                    <div className="flex items-center gap-2.5 rounded-xl border border-gray-100 bg-white/80 p-2.5 shadow-2xs dark:border-gray-800 dark:bg-gray-800/60">
                                        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                                            <Send className="h-4 w-4" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                                                Telegram Account
                                            </div>
                                            {teacher.telegram_username ? (
                                                <a
                                                    href={`https://t.me/${teacher.telegram_username.replace(/^@/, '')}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="truncate font-bold text-sky-600 hover:underline dark:text-sky-300 block"
                                                >
                                                    @{teacher.telegram_username.replace(/^@/, '')}
                                                </a>
                                            ) : teacher.telegram_chat_id ? (
                                                <span className="truncate font-semibold text-sky-700 dark:text-sky-300 block">
                                                    Linked (Chat ID: {teacher.telegram_chat_id})
                                                </span>
                                            ) : (
                                                <span className="text-gray-400 italic">Not connected</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Email */}
                                    <div className="flex items-center gap-2.5 rounded-xl border border-gray-100 bg-white/80 p-2.5 shadow-2xs dark:border-gray-800 dark:bg-gray-800/60">
                                        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                                            <Mail className="h-4 w-4" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                                                Email Address
                                            </div>
                                            <a
                                                href={`mailto:${teacher.email}`}
                                                className="truncate font-bold text-indigo-700 hover:underline dark:text-indigo-300 block"
                                            >
                                                {teacher.email || 'N/A'}
                                            </a>
                                        </div>
                                    </div>

                                    {/* Gender */}
                                    <div className="flex items-center gap-2.5 rounded-xl border border-gray-100 bg-white/80 p-2.5 shadow-2xs dark:border-gray-800 dark:bg-gray-800/60">
                                        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-[#EEF4FB] text-[#1E2A5A] dark:bg-[#1E2A5A]/30 dark:text-[#A9C6E8]">
                                            <User className="h-4 w-4" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                                                Gender
                                            </div>
                                            <span className="font-semibold text-gray-800 dark:text-gray-200">
                                                {teacher.gender === 'male'
                                                    ? 'Male'
                                                    : teacher.gender === 'female'
                                                      ? 'Female'
                                                      : 'Not specified'}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Registered Date */}
                                    <div className="flex items-center gap-2.5 rounded-xl border border-gray-100 bg-white/80 p-2.5 shadow-2xs dark:border-gray-800 dark:bg-gray-800/60">
                                        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                                            <Calendar className="h-4 w-4" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                                                Joined Date
                                            </div>
                                            <span className="font-semibold text-gray-800 dark:text-gray-200">
                                                {teacher.created_at
                                                    ? new Date(teacher.created_at).toLocaleDateString(undefined, {
                                                          year: 'numeric',
                                                          month: 'short',
                                                          day: 'numeric',
                                                      })
                                                    : 'N/A'}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Google Account */}
                                    <div className="flex items-center gap-2.5 rounded-xl border border-gray-100 bg-white/80 p-2.5 shadow-2xs dark:border-gray-800 dark:bg-gray-800/60">
                                        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                                            <Sparkles className="h-4 w-4" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-medium text-gray-500 uppercase tracking-wider dark:text-gray-400">
                                                Google Account
                                            </div>
                                            <span className="font-semibold text-gray-800 dark:text-gray-200">
                                                {teacher.google_connected ? 'Connected' : 'Not connected'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                        <p className="headline">
                            {teacher.teacher_profile?.headline ||
                                'Professional English Speaking Tutor'}
                        </p>
                        <div className="head-meta">
                            {normalizedCerts.length > 0 &&
                                (normalizedCerts[0]?.speaking ||
                                    teacher.teacher_profile?.speaking_band) && (
                                    <div className="score-chip hero">
                                        <span className="sv">
                                            {normalizedCerts[0]?.speaking ||
                                                teacher.teacher_profile
                                                    ?.speaking_band}
                                        </span>
                                        <span className="sl">
                                            Speaking band
                                        </span>
                                    </div>
                                )}
                            {normalizedCerts.length > 0 &&
                                (normalizedCerts[0]?.overall ||
                                    teacher.teacher_profile?.overall_level) && (
                                    <div className="score-chip">
                                        <span className="sv">
                                            {normalizedCerts[0]?.overall ||
                                                (teacher.teacher_profile
                                                    ?.overall_level
                                                    ? teacher.teacher_profile.overall_level
                                                          .replace(
                                                              /IELTS\s*,?\s*/i,
                                                              '',
                                                          )
                                                          .trim()
                                                    : '')}
                                        </span>
                                        <span className="sl">
                                            Overall{' '}
                                            {normalizedCerts[0]?.type ===
                                                'other' &&
                                            normalizedCerts[0]?.custom_type_name
                                                ? normalizedCerts[0]
                                                      .custom_type_name
                                                : normalizedCerts[0]?.type
                                                  ? String(
                                                        normalizedCerts[0].type,
                                                    ).toUpperCase()
                                                  : 'IELTS'}
                                        </span>
                                    </div>
                                )}
                            <div className="score-chip">
                                <span className="sv">
                                    {conversationStats?.total_conversations ?? 0}
                                </span>
                                <span className="sl">
                                    {t('dashboard.completed_conversations')}
                                </span>
                            </div>
                            <div className="score-chip">
                                <span className="sv">
                                    {formatSpeakingTime(
                                        conversationStats?.total_minutes ?? conversationStats?.total_time_formatted,
                                        locale,
                                    )}
                                </span>
                                <span className="sl">
                                    {t('dashboard.speaking_time')}
                                </span>
                            </div>
                            <span className="new-badge">
                                <Sparkles className="spark h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                                {t(
                                    `teacher.taking_first_students_${teacher.gender === 'male' ? 'his' : teacher.gender === 'female' ? 'her' : 'their'}`,
                                ) ||
                                    (teacher.gender === 'male'
                                        ? 'New on ConvoMate — taking his first students'
                                        : teacher.gender === 'female'
                                          ? 'New on ConvoMate — taking her first students'
                                          : 'New on ConvoMate — taking their first students')}
                            </span>
                        </div>
                    </div>
                </div>

                {/* 2. Grid Body */}
                <div className="body-grid">
                    {/* Main Content card */}
                    <div className="main-card shadow-sm">
                        {/* Section 1: Intro Video */}
                        {teacher.teacher_profile?.intro_video_url && (
                            <div className="section">
                                <div className="sec-title">
                                    <span className="n">
                                        <Video className="h-3.5 w-3.5" />
                                    </span>
                                    {teacher.gender === 'male'
                                        ? t(
                                              'teacher.hear_his_speaking_first',
                                              'Hear his speaking first',
                                          )
                                        : teacher.gender === 'female'
                                          ? t(
                                                'teacher.hear_her_speaking_first',
                                                'Hear her speaking first',
                                            )
                                          : t(
                                                'teacher.hear_their_speaking_first',
                                                'Hear their speaking first',
                                            )}
                                </div>
                                {isPlayingVideo ? (
                                    <div className="aspect-video w-full overflow-hidden rounded-2xl border bg-black">
                                        <video
                                            src={
                                                teacher.teacher_profile
                                                    .intro_video_url
                                            }
                                            controls
                                            autoPlay
                                            className="h-full w-full object-cover"
                                        />
                                    </div>
                                ) : (
                                    <div
                                        className="intro"
                                        tabIndex={0}
                                        role="button"
                                        aria-label="Play intro video"
                                        onClick={() => setIsPlayingVideo(true)}
                                        onKeyDown={(e) => {
                                            if (
                                                e.key === 'Enter' ||
                                                e.key === ' '
                                            ) {
                                                setIsPlayingVideo(true);
                                            }
                                        }}
                                    >
                                        <div className="glow"></div>
                                        <div className="play">
                                            <svg
                                                viewBox="0 0 20 20"
                                                className="fill-navy h-4.5 w-4.5"
                                            >
                                                <path d="M4 2 L18 10 L4 18 Z" />
                                            </svg>
                                        </div>
                                        <div className="tag">
                                            <span className="rec"></span>{' '}
                                            Unscripted — a real hello
                                        </div>
                                        <div className="dur">100MB max</div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Section 2: About Bio & Focus */}
                        <div className="section">
                            <div className="sec-title">
                                <span className="n">
                                    <User className="h-3.5 w-3.5" />
                                </span>
                                About {teacher.full_name.split(' ')[0]}
                            </div>
                            <div className="bio">
                                {teacher.teacher_profile?.bio ||
                                    'No bio description provided yet.'}
                            </div>
                            {teacher.teacher_profile?.labels &&
                                teacher.teacher_profile.labels.length > 0 && (
                                    <div className="chips">
                                        {teacher.teacher_profile.labels.map(
                                            (lbl) => (
                                                <span
                                                    key={lbl}
                                                    className="chip"
                                                >
                                                    {t(`labels.${lbl}`) || lbl}
                                                </span>
                                            ),
                                        )}
                                    </div>
                                )}
                        </div>

                        {/* Section 3: Certificates */}
                        <div className="section">
                            <div className="sec-title">
                                <span className="n">
                                    <Award className="h-3.5 w-3.5" />
                                </span>
                                Certificates
                            </div>
                            {normalizedCerts.length > 0 ? (
                                <div className="space-y-4">
                                    {normalizedCerts.map((cert, idx) => {
                                        const def = getCertificateDefinition(cert.type);
                                        const langOption = cert.language
                                            ? LANGUAGE_OPTIONS.find((l) => l.id === cert.language)
                                            : null;
                                        const langBadge = cert.custom_language
                                            ? cert.custom_language
                                            : langOption
                                              ? t(langOption.labelKey, langOption.label)
                                              : t(def.languageBadgeKey, def.fallbackLanguageBadge);

                                        const skills = def.skills.map((s) => {
                                            const val =
                                                (cert as any)[s.key] ??
                                                cert.sub_scores?.[s.key] ??
                                                '';
                                            return {
                                                label: t(s.labelKey, s.fallbackLabel),
                                                value: val || '—',
                                            };
                                        });

                                        return (
                                            <div
                                                key={idx}
                                                className="space-y-3.5 rounded-2xl border border-[#E6E9F2] bg-white p-4 shadow-sm dark:border-white/10 dark:bg-card"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF4FB] text-[#1E2A5A] dark:bg-white/10 dark:text-brand-yellow">
                                                            <Award className="h-4.5 w-4.5" />
                                                        </div>
                                                        <div>
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <h4 className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                                                                    {cert.title || def.label}
                                                                </h4>
                                                                <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                                                                    {langBadge}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {cert.status === 'verified' ? (
                                                            <span className="inline-flex items-center rounded-full bg-[#F7DE8B] px-3 py-1 text-xs font-bold text-[#1E2A5A] dark:border dark:border-amber-500/20 dark:bg-amber-950/60 dark:text-brand-yellow">
                                                                ✓ Verified
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center rounded-full bg-[#EEF4FB] px-3 py-1 text-xs font-bold text-[#6B7394] dark:bg-white/10 dark:text-slate-400">
                                                                Under review
                                                            </span>
                                                        )}

                                                        {cert.file_url && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setSelectedCertForPreview(cert)}
                                                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/90 px-2.5 py-1 text-xs font-bold text-indigo-700 shadow-2xs transition hover:bg-indigo-100 hover:text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                                            >
                                                                <Eye className="h-3.5 w-3.5" />
                                                                <span>{t('teacher.view_certificate', 'View Certificate')}</span>
                                                            </button>
                                                        )}

                                                        {auth?.user?.role === 'admin' && (
                                                            <Button
                                                                size="sm"
                                                                variant={
                                                                    cert.status === 'verified'
                                                                        ? 'outline'
                                                                        : 'default'
                                                                }
                                                                onClick={() => {
                                                                    router.post(
                                                                        `/admin/teachers/${teacher.id}/certificates/${idx}/verify`,
                                                                        {
                                                                            status:
                                                                                cert.status === 'verified'
                                                                                    ? 'under_review'
                                                                                    : 'verified',
                                                                        },
                                                                    );
                                                                }}
                                                                className={
                                                                    cert.status !== 'verified'
                                                                        ? 'h-6 bg-emerald-600 px-2 text-[11px] font-bold text-white hover:bg-emerald-700'
                                                                        : 'h-6 px-2 text-[11px] font-bold'
                                                                }
                                                            >
                                                                {cert.status === 'verified'
                                                                    ? t('admin.unverify_certificate')
                                                                    : t('admin.verify_certificate')}
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Scores display */}
                                                <div className="rounded-xl border border-[#E6E9F2]/60 bg-[#FAFBFD] p-3 dark:border-white/10 dark:bg-white/5">
                                                    {/* Overall row */}
                                                    <div className="flex items-center justify-between border-b border-[#E6E9F2]/60 pb-2 dark:border-white/10">
                                                        <span className="text-xs font-bold text-[#6B7394] dark:text-slate-400">
                                                            {t(def.overall.labelKey, def.overall.fallbackLabel)}
                                                        </span>
                                                        <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-extrabold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                                            {cert.overall || '—'}
                                                        </span>
                                                    </div>

                                                    {/* Sub-skills grid if any */}
                                                    {skills.length > 0 && (
                                                        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                                            {skills.map((s, sIdx) => (
                                                                <div
                                                                    key={sIdx}
                                                                    className="rounded-lg border border-[#E6E9F2]/60 bg-white p-2 text-center shadow-2xs dark:border-white/10 dark:bg-card"
                                                                >
                                                                    <span className="block truncate text-[10px] font-bold text-[#6B7394] uppercase dark:text-slate-400">
                                                                        {s.label}
                                                                    </span>
                                                                    <span className="text-xs font-extrabold text-[#1E2A5A] dark:text-brand-yellow">
                                                                        {s.value}
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Certificate Document Action & Small Frame (Accessible to all pupils & admins/teachers) */}
                                                {cert.file_url ? (() => {
                                                    const isCertPdf = Boolean(
                                                        cert.file_name?.toLowerCase().endsWith('.pdf') ||
                                                        cert.file_url?.toLowerCase().includes('.pdf')
                                                    );
                                                    return (
                                                        <div className="space-y-2.5 pt-1">
                                                            {/* Small Frame Preview Box (Clickable, expands to popup modal) */}
                                                            <div
                                                                role="button"
                                                                tabIndex={0}
                                                                onClick={() => setSelectedCertForPreview(cert)}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                                        e.preventDefault();
                                                                        setSelectedCertForPreview(cert);
                                                                    }
                                                                }}
                                                                className="group relative flex h-32 w-full sm:w-56 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-indigo-100 bg-white shadow-2xs transition-all hover:border-indigo-400 hover:shadow-md dark:border-white/10 dark:bg-card"
                                                                title={t('teacher.click_to_expand', 'Click to expand')}
                                                            >
                                                                {isCertPdf ? (
                                                                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-indigo-50/70 to-blue-50/40 p-3 text-center dark:from-gray-900 dark:to-indigo-950/40">
                                                                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500 text-white shadow-xs">
                                                                            <FileText className="h-5 w-5" />
                                                                        </span>
                                                                        <span className="mt-2 max-w-[90%] truncate text-[11px] font-bold text-gray-800 dark:text-gray-200">
                                                                            {cert.file_name || cert.title || 'certificate.pdf'}
                                                                        </span>
                                                                        <span className="mt-0.5 text-[9px] font-semibold text-indigo-600 dark:text-indigo-400">
                                                                            PDF Document
                                                                        </span>
                                                                    </div>
                                                                ) : (
                                                                    <img
                                                                        src={cert.file_url}
                                                                        alt={cert.file_name || cert.title || 'Certificate'}
                                                                        className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-105"
                                                                        loading="lazy"
                                                                    />
                                                                )}
                                                                {/* Hover overlay with zoom icon */}
                                                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-indigo-950/60 text-white opacity-0 backdrop-blur-[1px] transition-opacity duration-200 group-hover:opacity-100">
                                                                    <Maximize2 className="h-6 w-6 mb-1 text-white" />
                                                                    <span className="text-[11px] font-bold">
                                                                        {t('teacher.click_to_expand', 'Click to expand')}
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            {/* Action Row */}
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <span className="flex items-center gap-1.5 text-xs font-medium text-[#6B7394]">
                                                                    <FileText className="h-3.5 w-3.5" />
                                                                    <span className="truncate max-w-[180px] sm:max-w-xs">
                                                                        {cert.file_name || 'Certificate Document'}
                                                                    </span>
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSelectedCertForPreview(cert)}
                                                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 hover:text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                                                >
                                                                    <Eye className="h-3.5 w-3.5" />
                                                                    <span>{t('teacher.view_certificate', 'View Certificate')}</span>
                                                                </button>
                                                            </div>
                                                        </div>
                                                    );
                                                })() : (
                                                    <div className="mt-3">
                                                        {auth?.user?.id === teacher.id ? (
                                                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 rounded-2xl border border-dashed border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                                                                <div className="flex items-center gap-2">
                                                                    <FileText className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                                                    <span>
                                                                        {t(
                                                                            'teacher.certificate_file_missing_owner',
                                                                            'Certificate document file is not attached yet. Please upload it in your profile settings.',
                                                                        )}
                                                                    </span>
                                                                </div>
                                                                <Link
                                                                    href="/settings/profile"
                                                                    className="inline-flex items-center gap-1 shrink-0 font-bold text-indigo-700 underline hover:text-indigo-900 dark:text-indigo-300"
                                                                >
                                                                    {t('teacher.upload_document', 'Upload in Settings')} →
                                                                </Link>
                                                            </div>
                                                        ) : auth?.user?.role === 'admin' ? (
                                                            <div className="flex items-center gap-2 rounded-xl border border-dashed border-gray-200 bg-gray-50/60 p-3 text-xs text-gray-500 dark:border-white/10 dark:bg-white/5 dark:text-gray-400">
                                                                <FileText className="h-4 w-4 text-gray-400 shrink-0" />
                                                                <span>
                                                                    {t(
                                                                        'teacher.certificate_file_not_uploaded',
                                                                        'No certificate document file uploaded.',
                                                                    )}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center gap-2 rounded-xl border border-gray-100 bg-gray-50/50 p-2.5 text-xs text-gray-500 dark:border-white/10 dark:bg-white/5 dark:text-gray-400">
                                                                <FileText className="h-4 w-4 text-gray-400 shrink-0" />
                                                                <span>
                                                                    {t(
                                                                        'teacher.certificate_document_pending',
                                                                        'Certificate document file is being updated.',
                                                                    )}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="text-sm font-medium text-muted-foreground italic">
                                    No certificates uploaded yet.
                                </p>
                            )}
                        </div>

                        {/* Section: Conversation Packs */}
                        {packages && packages.length > 0 && (
                            <div className="section">
                                <div className="sec-title justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <span className="n">
                                            <Package className="h-3.5 w-3.5" />
                                        </span>
                                        <span>{t('packages.title') || 'Conversation Packs'}</span>
                                    </div>
                                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200 dark:border-emerald-500/20 dark:bg-emerald-950/60 dark:text-emerald-300">
                                        {t('packages.discount_badge', { discount: '10-30' }) || 'Special Discount'}
                                    </span>
                                </div>
                                <p className="mb-4 text-xs leading-relaxed text-[#6B7394] dark:text-slate-400">
                                    {t('packages.subtitle') ||
                                        'Purchase discounted conversation hours with this teacher in bulk and use them anytime for free bookings.'}
                                </p>

                                {cumulativeRemainingMinutes > 0 && (
                                    <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-xs text-emerald-900 shadow-xs dark:border-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-200">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2.5">
                                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                                                    <CheckCircle2 className="h-4 w-4" />
                                                </div>
                                                <div>
                                                    <p className="font-bold text-emerald-950 dark:text-emerald-100">
                                                        {activePupilPackages.length > 1
                                                            ? t('packages.active_packs_title') || 'Active Conversation Packs'
                                                            : t('packages.active_package') || 'Active Conversation Pack'}
                                                    </p>
                                                    <p className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                        {activePupilPackages.length > 1
                                                            ? t('packages.hours_remaining_across_packs', {
                                                                  hours: formatRemainingBalance(cumulativeRemainingMinutes, locale),
                                                                  count: activePupilPackages.length,
                                                              }) || `${formatRemainingBalance(cumulativeRemainingMinutes, locale)} across ${activePupilPackages.length} active packs`
                                                            : `${activePupilPackages[0]?.package_title || activePupilPackage?.package_title || 'Pack'} · ${formatRemainingBalance(cumulativeRemainingMinutes, locale)}`}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white shadow-xs">
                                                {t('packages.status_active') || 'Active'}
                                            </span>
                                        </div>

                                        {/* Individual Active Packs Breakdown */}
                                        {activePupilPackages.length > 0 && (
                                            <div className="mt-3 space-y-2 border-t border-emerald-200/70 pt-3">
                                                {activePupilPackages.map((pack) => {
                                                    const packHoursTotal = Math.round((pack.total_minutes || 0) / 60);
                                                    const packHoursLeft = formatDuration(pack.remaining_minutes, locale);
                                                    const percentLeft = pack.total_minutes > 0
                                                        ? Math.min(100, Math.max(0, Math.round((pack.remaining_minutes / pack.total_minutes) * 100)))
                                                        : 0;

                                                    return (
                                                        <div
                                                            key={pack.id}
                                                            className="flex flex-col gap-1.5 rounded-2xl border border-emerald-200/60 bg-white/80 p-2.5 shadow-2xs dark:border-emerald-500/20 dark:bg-emerald-950/40"
                                                        >
                                                            <div className="flex items-center justify-between text-[11px]">
                                                                <span className="font-bold text-emerald-950 dark:text-emerald-100">
                                                                    {pack.package_title}
                                                                </span>
                                                                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                                                                    {t('packages.hours_left_of', {
                                                                        left: packHoursLeft,
                                                                        total: packHoursTotal,
                                                                    }) || `${packHoursLeft} left of ${packHoursTotal}h`}
                                                                </span>
                                                            </div>
                                                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-900/50">
                                                                <div
                                                                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                                                    style={{ width: `${percentLeft}%` }}
                                                                />
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {pendingPupilPackage && (
                                    <div className="mb-4 flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-500/20 dark:bg-amber-950/40 dark:text-amber-200">
                                        <div className="flex items-center gap-2.5">
                                            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                                                <Clock className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-amber-950 dark:text-amber-100">
                                                    {t('packages.pending_verification') || 'Payment Verification Pending'}
                                                </p>
                                                <p className="text-[11.5px] text-amber-700 dark:text-amber-300">
                                                    {pendingPupilPackage.package_title} · Admin will approve your payment shortly.
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setPaymentModalPackage({
                                                        title: pendingPupilPackage.package_title,
                                                        price: pendingPupilPackage.price_paid,
                                                        teacherName: teacher.full_name,
                                                        pupilPackageId: pendingPupilPackage.id,
                                                    })
                                                }
                                                className="cursor-pointer rounded-xl bg-amber-200/90 hover:bg-amber-300 px-3 py-1.5 text-[11px] font-bold text-amber-950 transition-colors shadow-xs dark:bg-amber-900/70 dark:text-amber-100 dark:hover:bg-amber-800"
                                            >
                                                {t('packages.view_payment_details') || 'Payment Details'}
                                            </button>
                                            <span className="rounded-full bg-amber-200/60 px-2.5 py-1 text-[10.5px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                                                Verifying
                                            </span>
                                        </div>
                                    </div>
                                )}

                                <div className="grid gap-3 sm:grid-cols-2">
                                    {packages.map((pkg) => {
                                        const regularRate = hourlyPrice * pkg.total_hours;
                                        const savings = regularRate > pkg.price ? regularRate - pkg.price : 0;
                                        const isCurrentActive =
                                            (activePupilPackages &&
                                                activePupilPackages.some(
                                                    (p) =>
                                                        p.teacher_package_id === pkg.id &&
                                                        p.remaining_minutes > 0,
                                                )) ||
                                            (activePupilPackage?.teacher_package_id === pkg.id &&
                                                activePupilPackage?.remaining_minutes > 0);

                                        return (
                                            <div
                                                key={pkg.id}
                                                className={`relative flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                                                    isCurrentActive
                                                        ? 'border-emerald-300 bg-emerald-50/30 shadow-xs dark:border-emerald-500/30 dark:bg-emerald-950/30'
                                                        : 'border-[#E6E9F2] bg-[#FAFBFD] hover:border-[#1E2A5A]/30 hover:bg-white hover:shadow-md dark:border-white/10 dark:bg-card dark:hover:border-white/20 dark:hover:bg-white/5'
                                                }`}
                                            >
                                                {pkg.discount_percentage && pkg.discount_percentage > 0 ? (
                                                    <span className="absolute top-3 right-3 rounded-full bg-[#1E2A5A] px-2 py-0.5 text-[10px] font-extrabold text-[#F7DE8B] dark:border dark:border-amber-500/30 dark:bg-amber-950/80 dark:text-brand-yellow">
                                                        {t('packages.discount_badge', { discount: pkg.discount_percentage }) ||
                                                            `${pkg.discount_percentage}% OFF`}
                                                    </span>
                                                ) : null}

                                                <div>
                                                    <h4 className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                                                        {pkg.title}
                                                    </h4>
                                                    <p className="mt-0.5 text-xs font-semibold text-[#6B7394] dark:text-slate-400">
                                                        {formatHours(pkg.total_hours, locale)}
                                                    </p>

                                                    {pkg.description && (
                                                        <p className="mt-2 text-xs leading-relaxed text-[#6B7394] dark:text-slate-400">
                                                            {pkg.description}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="mt-4 border-t border-[#E6E9F2] pt-3 dark:border-white/10">
                                                    <div className="flex items-baseline justify-between">
                                                        <div>
                                                            <div className="text-base font-extrabold text-[#1E2A5A] dark:text-brand-yellow">
                                                                {pkg.price.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm
                                                            </div>
                                                            {savings > 0 && (
                                                                <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                                                    {t('packages.savings', {
                                                                        amount: `${savings.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`,
                                                                    }) || `Save ${savings.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`}
                                                                </div>
                                                            )}
                                                        </div>

                                                        {auth?.user?.role !== 'teacher' && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setPurchasingPackage(pkg)}
                                                                className="cursor-pointer rounded-xl bg-[#F7DE8B] px-3.5 py-1.5 text-xs font-bold text-[#1E2A5A] shadow-xs transition hover:bg-[#F0CE5F]"
                                                            >
                                                                {t('packages.buy_button') || 'Buy Pack'}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Group Conversations Section */}
                        {upcomingGroupSessions && upcomingGroupSessions.length > 0 && (
                            <div className="section">
                                <div className="sec-title">
                                    <span className="n">
                                        <Users className="h-3.5 w-3.5" />
                                    </span>
                                    Upcoming Group Conversations
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {upcomingGroupSessions.map((gs: any) => (
                                        <div
                                            key={gs.id}
                                            className="flex flex-col justify-between rounded-2xl border border-[#E6E9F2] bg-[#FAFBFD] p-4 dark:border-white/10 dark:bg-card"
                                        >
                                            <div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="rounded-full bg-[#EEF4FB] px-2.5 py-0.5 text-[11px] font-bold text-[#1E2A5A] dark:bg-white/10 dark:text-brand-yellow">
                                                        {gs.target_level}
                                                    </span>
                                                    <span className="text-[11px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                                        {gs.available_seats ?? 0} / {gs.max_seats} seats left
                                                    </span>
                                                </div>
                                                <h4 className="mt-2 text-sm font-bold text-[#1E2A5A] dark:text-white">
                                                    {gs.title}
                                                </h4>
                                                {gs.topic && (
                                                    <p className="mt-1 text-xs text-[#6B7394] dark:text-slate-400">
                                                        {gs.topic}
                                                    </p>
                                                )}
                                                <p className="mt-2 text-xs font-semibold text-[#1E2A5A] tabular-nums dark:text-slate-300">
                                                    {new Date(gs.start_at).toLocaleString()} · {gs.duration_minutes} min
                                                </p>
                                            </div>
                                            <div className="mt-4 flex items-center justify-between border-t border-[#E6E9F2] pt-3 dark:border-white/10">
                                                <div className="text-sm font-extrabold text-[#1E2A5A] tabular-nums dark:text-brand-yellow">
                                                    {Number(gs.price_per_seat).toLocaleString('ru-RU').replace(/,/g, ' ')} so'm
                                                </div>
                                                {gs.my_enrollment?.status === 'enrolled' ? (
                                                    gs.meeting_started && gs.google_meet_link ? (
                                                        <a
                                                            href={gs.google_meet_link}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                                                        >
                                                            Join Group Meet
                                                        </a>
                                                    ) : (
                                                        <span className="rounded-xl bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                                            Seat Confirmed
                                                        </span>
                                                    )
                                                ) : (
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            enrollingGroupId === gs.id ||
                                                            ((gs.available_seats ?? 0) <= 0 &&
                                                                gs.my_enrollment?.status !== 'pending_payment')
                                                        }
                                                        onClick={() => handleEnrollGroupSession(gs)}
                                                        className="cursor-pointer rounded-xl bg-[#1E2A5A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1E2A5A]/90 disabled:opacity-50 dark:bg-brand-yellow dark:text-[#061445]"
                                                    >
                                                        {gs.my_enrollment?.status === 'pending_payment'
                                                            ? 'Upload Receipt'
                                                            : (gs.available_seats ?? 0) <= 0
                                                              ? 'Full'
                                                              : enrollingGroupId === gs.id
                                                                ? 'Reserving...'
                                                                : 'Reserve Seat'}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Section 4: Pupil feedback */}
                        <div className="section">
                            <div className="sec-title">
                                <span className="n">
                                    <MessageCircle className="h-3.5 w-3.5" />
                                </span>
                                Pupil feedback
                            </div>
                            {teacher.feedbacks &&
                            teacher.feedbacks.length > 0 ? (
                                <div className="space-y-4">
                                    {teacher.feedbacks.map((fb) => (
                                        <div
                                            key={fb.id}
                                            className="rounded-2xl border border-muted/50 bg-[#FAFBFD] p-5 shadow-sm dark:border-white/10 dark:bg-white/5"
                                        >
                                            <div className="mb-3 flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-[#EEF4FB] text-xs font-bold text-[#1E2A5A] dark:bg-white/10 dark:text-brand-yellow">
                                                        {fb.author?.avatar ? (
                                                            <img
                                                                src={
                                                                    fb.author
                                                                        .avatar
                                                                }
                                                                className="h-full w-full object-cover"
                                                                alt="avatar"
                                                            />
                                                        ) : (
                                                            fb.author?.full_name
                                                                ?.substring(
                                                                    0,
                                                                    2,
                                                                )
                                                                .toUpperCase() ||
                                                            'P'
                                                        )}
                                                    </div>
                                                    <div>
                                                        <h4 className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                                                            {fb.author
                                                                ?.full_name ||
                                                                'Pupil'}
                                                        </h4>
                                                        <p className="mt-0.5 text-[10px] font-semibold text-muted-foreground dark:text-slate-400">
                                                            {new Date(
                                                                fb.created_at,
                                                            ).toLocaleDateString(
                                                                [],
                                                                {
                                                                    month: 'short',
                                                                    day: 'numeric',
                                                                    year: 'numeric',
                                                                },
                                                            )}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1 rounded-lg border border-amber-500/10 bg-amber-500/5 px-2.5 py-1 text-xs font-bold text-amber-600 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-400">
                                                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" />{' '}
                                                    {fb.rating}/10
                                                </div>
                                            </div>
                                            <p className="text-sm leading-relaxed text-[#6B7394] italic dark:text-slate-300">
                                                "{fb.comment}"
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="fb-empty">
                                    <div className="big">
                                        {t(
                                            `teacher.no_reviews_be_${teacher.gender === 'male' ? 'his' : teacher.gender === 'female' ? 'her' : 'their'}`,
                                        ) ||
                                            (teacher.gender === 'male'
                                                ? 'No reviews yet — be his first'
                                                : teacher.gender === 'female'
                                                  ? 'No reviews yet — be her first'
                                                  : 'No reviews yet — be their first')}
                                    </div>
                                    <p>
                                        {teacher.full_name} is new here. Book a
                                        first session at half price and help
                                        other students decide.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Booking sidebar rail */}
                    <aside>
                        <div className="book shadow-sm">
                            <svg
                                className="corner"
                                viewBox="0 0 64 64"
                                fill="none"
                                stroke="#F0CE5F"
                                strokeWidth="1.2"
                            >
                                <path d="M64 0 v40 M64 0 h-40" />
                                <path d="M52 0 v12 h12 M40 0 v24 h24" />
                                <circle cx="52" cy="12" r="3" />
                            </svg>
                            <div className="price-row">
                                <span className="price">
                                    {formattedHourlyPrice}
                                </span>
                                <span className="per">/ hour</span>
                            </div>

                            {/* Active Package Banner in Rail */}
                            {cumulativeRemainingMinutes > 0 && (
                                <div className="mt-3.5 mb-1 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-950 dark:border-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-200">
                                    <div className="flex items-center justify-between font-bold">
                                        <span className="flex items-center gap-1.5 text-emerald-900 dark:text-emerald-100">
                                            <Package className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                            {activePupilPackages && activePupilPackages.length > 1
                                                ? t('packages.active_packs_title') || 'Active Packs'
                                                : t('packages.active_package') || 'Active Pack'}
                                        </span>
                                        <span className="rounded-full bg-emerald-200 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200">
                                            {formatRemainingBalance(cumulativeRemainingMinutes, locale)}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-[11.5px] leading-snug text-emerald-700 dark:text-emerald-300">
                                        {isCoveredByPackage
                                            ? t('packages.covered_badge') || 'Covered by your Pack (Free Booking)'
                                            : t('packages.insufficient_minutes', {
                                                  remaining: formatDuration(cumulativeRemainingMinutes, locale),
                                                  duration: formatDuration(durMins, locale),
                                              }) ||
                                              `Pack has ${formatDuration(cumulativeRemainingMinutes, locale)} left. Standard rate applies for this ${formatDuration(durMins, locale)} session.`}
                                    </p>
                                </div>
                            )}

                            {pendingPupilPackage && (
                                <div className="mt-3.5 mb-1 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-500/20 dark:bg-amber-950/40 dark:text-amber-200">
                                    <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                                        <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                                        <span>Payment Verification Pending</span>
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                                        {pendingPupilPackage.package_title}
                                    </p>
                                </div>
                            )}

                            <div className="rail-label">Lesson type</div>

                            {hasEligibleTrial && (
                                <div
                                    className={`ltype trial ${lessonType === 'trial' ? 'sel' : ''}`}
                                    onClick={() => {
                                        setLessonType('trial');
                                        setPickedSlot(null);
                                    }}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                                            <span
                                                className="text-[15px] font-bold text-[#22284A] dark:text-white"
                                                style={{
                                                    fontFamily:
                                                        "'Bricolage Grotesque', sans-serif",
                                                }}
                                            >
                                                Trial lesson
                                            </span>
                                            <span className="rounded-full bg-[#1E2A5A] px-2.5 py-0.5 text-[9.5px] font-extrabold tracking-wider whitespace-nowrap text-[#F7DE8B] uppercase dark:bg-amber-400/20 dark:text-amber-300 dark:border dark:border-amber-400/30">
                                                First time only
                                            </span>
                                        </div>
                                        <span
                                            className="text-[15px] font-bold whitespace-nowrap text-[#1E2A5A] dark:text-brand-yellow"
                                            style={{
                                                fontFamily:
                                                    "'Bricolage Grotesque', sans-serif",
                                            }}
                                        >
                                            {formattedTrialPrice}
                                        </span>
                                    </div>
                                    <div className="mt-1.5 text-[12.5px] leading-snug text-[#6B7394] dark:text-slate-400">
                                        20 minutes to meet{' '}
                                        {teacher.full_name?.split(' ')[0] ||
                                            'teacher'}{' '}
                                        — ⅓ of {genderPronoun} hourly lesson price. One
                                        per teacher.
                                    </div>
                                </div>
                            )}

                            <div
                                className={`ltype ${lessonType === 'full' ? 'sel' : ''}`}
                                onClick={() => {
                                    setLessonType('full');
                                    setPickedSlot(null);
                                }}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span
                                        className="text-[15px] font-bold text-[#22284A] dark:text-white"
                                        style={{
                                            fontFamily:
                                                "'Bricolage Grotesque', sans-serif",
                                        }}
                                    >
                                        Full lesson
                                    </span>
                                    <span
                                        className="text-[15px] font-bold whitespace-nowrap text-[#1E2A5A] dark:text-brand-yellow"
                                        style={{
                                            fontFamily:
                                                "'Bricolage Grotesque', sans-serif",
                                        }}
                                    >
                                        {formattedFullPrice}
                                    </span>
                                </div>
                                <div className="mt-1.5 text-[12.5px] leading-snug text-[#6B7394] dark:text-slate-400">
                                    Regular session at {genderPronoun} standard
                                    rate. Pick your length below.
                                </div>
                            </div>

                            <div className="mt-3.5 mb-2">
                                <div
                                    className="rail-label"
                                    style={{ marginTop: '12px' }}
                                >
                                    Duration{' '}
                                    {lessonType === 'full'
                                        ? ''
                                        : '(Full lesson)'}
                                </div>
                                <div className="durs">
                                    {[
                                        { mins: 30, label: formatMinutes(30, locale) },
                                        { mins: 60, label: formatHours(1, locale) },
                                        { mins: 90, label: formatHours(1.5, locale) },
                                        { mins: 120, label: formatHours(2, locale) },
                                    ].map((dItem) => (
                                        <span
                                            key={dItem.mins}
                                            className={`dur ${lessonType === 'full' && selectedDuration === dItem.mins ? 'sel' : ''}`}
                                            onClick={() => {
                                                setSelectedDuration(dItem.mins);
                                                setLessonType('full');
                                                setPickedSlot(null);
                                            }}
                                        >
                                            {dItem.label}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            {/* Pick a day */}
                            <div className="rail-label">Pick a day</div>
                            <div className="day-tabs">
                                {next7Days.map((day, idx) => {
                                    const isActive =
                                        formatDateString(day) ===
                                        formatDateString(selectedDate);
                                    const dayName = day.toLocaleDateString(
                                        'en-US',
                                        { weekday: 'short' },
                                    );
                                    const dateNum = day.getDate();
                                    return (
                                        <div
                                            key={idx}
                                            className={`day-tab ${isActive ? 'active' : ''}`}
                                            tabIndex={0}
                                            onClick={() => {
                                                setSelectedDate(day);
                                                setPickedSlot(null);
                                            }}
                                            onKeyDown={(e) => {
                                                if (
                                                    e.key === 'Enter' ||
                                                    e.key === ' '
                                                ) {
                                                    setSelectedDate(day);
                                                    setPickedSlot(null);
                                                }
                                            }}
                                        >
                                            <div className="dn">{dayName}</div>
                                            <div className="dd">{dateNum}</div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Pick a time */}
                            <div className="rail-label">Pick a time</div>
                            {loadingSlots ? (
                                <div className="flex items-center justify-center py-6">
                                    <Loader2 className="h-6 w-6 animate-spin text-[#1E2A5A]" />
                                </div>
                            ) : (
                                (() => {
                                    const requiredSlotsCount =
                                        lessonType === 'trial'
                                            ? 1
                                            : Math.ceil(selectedDuration / 30);
                                    const validStartingSlots = slots.filter(
                                        (slot) => {
                                            if (slot.is_all_time) return true;
                                            const slotStartMs = new Date(
                                                slot.start_at,
                                            ).getTime();
                                            for (
                                                let i = 1;
                                                i < requiredSlotsCount;
                                                i++
                                            ) {
                                                const expectedStartMs =
                                                    slotStartMs +
                                                    i * 30 * 60 * 1000;
                                                const hasNextSlot = slots.some(
                                                    (s) =>
                                                        Math.abs(
                                                            new Date(
                                                                s.start_at,
                                                            ).getTime() -
                                                                expectedStartMs,
                                                        ) < 60000,
                                                );
                                                if (!hasNextSlot) return false;
                                            }
                                            return true;
                                        },
                                    );

                                    return validStartingSlots.length > 0 ? (
                                        <div className="slots">
                                            {validStartingSlots.map(
                                                (slot, idx) => {
                                                    const isPicked =
                                                        pickedSlot === slot;
                                                    const formattedTime =
                                                        new Date(
                                                            slot.start_at,
                                                        ).toLocaleTimeString(
                                                            [],
                                                            {
                                                                hour: '2-digit',
                                                                minute: '2-digit',
                                                                hour12: false,
                                                            },
                                                        );
                                                    return (
                                                        <button
                                                            key={idx}
                                                            className={`slot ${isPicked ? 'picked' : ''}`}
                                                            onClick={() =>
                                                                setPickedSlot(
                                                                    slot,
                                                                )
                                                            }
                                                        >
                                                            {slot.is_all_time
                                                                ? 'Custom Slot'
                                                                : formattedTime}
                                                        </button>
                                                    );
                                                },
                                            )}
                                        </div>
                                    ) : (
                                        <p className="py-2 text-xs text-muted-foreground italic">
                                            No available slots for this day for
                                            the selected duration (
                                            {formatDuration(selectedDuration, locale)}
                                            ).
                                        </p>
                                    );
                                })()
                            )}

                            <p className="tz">
                                Times in your timezone — Tashkent (UTC+5)
                            </p>

                            {pickedSlot && (
                                <div className="mt-3.5 rounded-xl border border-[#E8E6DE] bg-[#F7F6F2] p-3 text-[13px] leading-relaxed text-[#6B7394] dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                                    <b className="text-[#22284A] dark:text-white">
                                        {lessonType === 'trial'
                                            ? `Trial · ${formatDuration(20, locale)}`
                                            : `Full lesson · ${formatDuration(selectedDuration, locale)}`}
                                    </b>{' '}
                                    with{' '}
                                    {teacher.full_name?.split(' ')[0] ||
                                        'teacher'}
                                    <br />
                                    {selectedDate.toLocaleDateString('en-US', {
                                        weekday: 'short',
                                        day: 'numeric',
                                        month: 'short',
                                    })}
                                    ,{' '}
                                    {new Date(
                                        pickedSlot.start_at,
                                    ).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                        hour12: false,
                                    })}{' '}
                                    –{' '}
                                    {(() => {
                                        const p = new Date(pickedSlot.start_at);
                                        const durMins =
                                            lessonType === 'trial'
                                                ? 20
                                                : selectedDuration;
                                        const endD = new Date(
                                            p.getTime() + durMins * 60000,
                                        );
                                        return endD.toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                            hour12: false,
                                        });
                                    })()}{' '}
                                    ·{' '}
                                    <b className={isCoveredByPackage ? "text-emerald-700 font-extrabold dark:text-emerald-400" : "text-[#1E2A5A] dark:text-brand-yellow font-extrabold"}>
                                        {isCoveredByPackage ? "0 so'm (Free with Pack)" : formattedActivePrice}
                                    </b>
                                </div>
                            )}

                            <button
                                className="cta"
                                disabled={
                                    auth?.user?.role === 'teacher' ||
                                    !pickedSlot ||
                                    booking
                                }
                                onClick={() => setConfirmingSlot(pickedSlot)}
                            >
                                {auth?.user?.role === 'teacher'
                                    ? 'Viewing Teacher Profile'
                                    : pickedSlot
                                      ? isCoveredByPackage
                                          ? 'Book session (Free with Pack)'
                                          : `Pay ${formattedActivePrice} & book`
                                      : 'Select a slot first'}
                            </button>

                            <div className="book-meta">
                                <div className="bm-row">
                                    <span className="k">Where</span>
                                    <span className="v">
                                        Video call on ConvoMate
                                    </span>
                                </div>
                                <div className="bm-row">
                                    <span className="k">Cancellation</span>
                                    <span className="v">
                                        Free up to 12 hrs before
                                    </span>
                                </div>
                            </div>
                            <p className="assure">
                                A <b>real conversation</b> with a real teacher.
                                <br />
                                No bots. No scripts. That's the point.
                            </p>
                        </div>
                    </aside>
                </div>
            </div>

            {/* Confirmation Modal */}
            {confirmingSlot && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#22284A]/40 backdrop-blur-sm">
                    <div
                        className="relative mx-4 flex w-full max-w-md animate-in flex-col rounded-3xl border border-[#E6E9F2] bg-white p-6 shadow-2xl duration-150 zoom-in-95 dark:border-white/10 dark:bg-card dark:text-white"
                        style={{
                            fontFamily: "'Schibsted Grotesk', sans-serif",
                        }}
                    >
                        <button
                            onClick={() => setConfirmingSlot(null)}
                            className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF4FB] text-[#6B7394] transition-colors hover:bg-[#A9C6E8] hover:text-[#1E2A5A] dark:bg-white/10 dark:text-slate-400 dark:hover:bg-white/20 dark:hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>

                        <div className="mt-2 flex items-start gap-4">
                            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-[#EEF4FB] text-[#1E2A5A] dark:bg-white/10 dark:text-brand-yellow">
                                <Info className="h-5 w-5" />
                            </div>
                            <div className="flex-1">
                                <h3
                                    className="text-lg font-bold text-[#1E2A5A] dark:text-white"
                                    style={{
                                        fontFamily:
                                            "'Bricolage Grotesque', sans-serif",
                                    }}
                                >
                                    {confirmingSlot.is_all_time
                                        ? t('booking.all_time_title') ||
                                          'Select Custom Slot Time'
                                        : t('booking.confirm_title') ||
                                          'Confirm Booking'}
                                </h3>

                                {confirmingSlot.is_all_time ? (
                                    <div className="mt-3 space-y-4">
                                        <p className="text-sm leading-relaxed text-[#6B7394] dark:text-slate-400">
                                            {t('booking.all_time_desc') ||
                                                'Choose a specific start and end time for your custom session.'}
                                        </p>

                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="grid gap-1">
                                                <label className="text-xs font-semibold text-[#22284A] dark:text-white">
                                                    {t(
                                                        'booking.all_time_start',
                                                    ) || 'Start Time'}
                                                </label>
                                                <input
                                                    type="time"
                                                    value={selectedStartStr}
                                                    onChange={(e) =>
                                                        setSelectedStartStr(
                                                            e.target.value,
                                                        )
                                                    }
                                                    min={formatTimeToHHMM(
                                                        new Date(
                                                            confirmingSlot.start_at,
                                                        ),
                                                    )}
                                                    max={formatTimeToHHMM(
                                                        new Date(
                                                            confirmingSlot.end_at,
                                                        ),
                                                    )}
                                                    className="mt-1 rounded-xl border border-[#E6E9F2] p-2 text-sm text-[#22284A] focus:border-[#1E2A5A] focus:outline-none dark:border-white/15 dark:bg-background dark:text-white"
                                                />
                                            </div>
                                            <div className="grid gap-1">
                                                <label className="text-xs font-semibold text-[#22284A] dark:text-white">
                                                    {t(
                                                        'booking.all_time_end',
                                                    ) || 'End Time'}
                                                </label>
                                                <input
                                                    type="time"
                                                    value={selectedEndStr}
                                                    onChange={(e) =>
                                                        setSelectedEndStr(
                                                            e.target.value,
                                                        )
                                                    }
                                                    min={
                                                        selectedStartStr ||
                                                        formatTimeToHHMM(
                                                            new Date(
                                                                confirmingSlot.start_at,
                                                            ),
                                                        )
                                                    }
                                                    max={formatTimeToHHMM(
                                                        new Date(
                                                            confirmingSlot.end_at,
                                                        ),
                                                    )}
                                                    className="mt-1 rounded-xl border border-[#E6E9F2] p-2 text-sm text-[#22284A] focus:border-[#1E2A5A] focus:outline-none dark:border-white/15 dark:bg-background dark:text-white"
                                                />
                                            </div>
                                        </div>

                                        {!validateSelectedRange() && (
                                            <p className="text-xs font-bold text-red-500">
                                                {t('booking.invalid_range') ||
                                                    'Selected range is invalid.'}
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    (() => {
                                        const durMins =
                                            lessonType === 'trial'
                                                ? 20
                                                : selectedDuration;
                                        const startDate = new Date(
                                            confirmingSlot.start_at,
                                        );
                                        const computedEndDate = new Date(
                                            startDate.getTime() +
                                                durMins * 60000,
                                        );
                                        const startStr =
                                            startDate.toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            });
                                        const endStr =
                                            computedEndDate.toLocaleTimeString(
                                                [],
                                                {
                                                    hour: '2-digit',
                                                    minute: '2-digit',
                                                },
                                            );
                                        return (
                                            <p className="mt-3 text-sm leading-relaxed text-[#6B7394] dark:text-slate-400">
                                                {t('booking.confirm_message', {
                                                    teacher: teacher.full_name,
                                                    start: startStr,
                                                    end: endStr,
                                                }) ||
                                                    `Book a session with ${teacher.full_name} from ${startStr} to ${endStr}?`}
                                            </p>
                                        );
                                    })()
                                )}

                                {/* Topic selection */}
                                <div className="mt-4 space-y-2 border-t border-[#E6E9F2] pt-3 dark:border-white/10">
                                    <label className="text-xs font-semibold text-[#22284A] dark:text-white">
                                        {t('booking.select_topics') ||
                                            'Select Speaking Topics'}{' '}
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <div className="flex flex-wrap gap-2">
                                        {teacher.teacher_profile?.labels?.map(
                                            (lbl: string) => {
                                                const isChecked =
                                                    selectedTopics.includes(
                                                        lbl,
                                                    );
                                                return (
                                                    <button
                                                        key={lbl}
                                                        type="button"
                                                        onClick={() => {
                                                            if (isChecked) {
                                                                setSelectedTopics(
                                                                    selectedTopics.filter(
                                                                        (t) =>
                                                                            t !==
                                                                            lbl,
                                                                    ),
                                                                );
                                                            } else {
                                                                setSelectedTopics(
                                                                    [
                                                                        ...selectedTopics,
                                                                        lbl,
                                                                    ],
                                                                );
                                                            }
                                                        }}
                                                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                                                            isChecked
                                                                ? 'border-[#1E2A5A] bg-[#1E2A5A] text-white dark:border-brand-yellow dark:bg-brand-yellow dark:text-[#061445]'
                                                                : 'border-[#D8E5F5] bg-[#EEF4FB] text-[#1E2A5A] hover:bg-[#A9C6E8] dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                                                        }`}
                                                    >
                                                        {t(`labels.${lbl}`) ||
                                                            lbl}
                                                    </button>
                                                );
                                            },
                                        )}
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOtherChecked(!otherChecked)
                                            }
                                            className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                                                otherChecked
                                                    ? 'border-[#1E2A5A] bg-[#1E2A5A] text-white dark:border-brand-yellow dark:bg-brand-yellow dark:text-[#061445]'
                                                    : 'border-[#D8E5F5] bg-[#EEF4FB] text-[#1E2A5A] hover:bg-[#A9C6E8] dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                                            }`}
                                        >
                                            {t('booking.topic_other') ||
                                                'Other...'}
                                        </button>
                                    </div>

                                    {otherChecked && (
                                        <div className="mt-2.5">
                                            <input
                                                type="text"
                                                placeholder={
                                                    t(
                                                        'booking.topic_other_placeholder',
                                                    ) || 'Enter custom topic...'
                                                }
                                                value={customTopic}
                                                onChange={(e) =>
                                                    setCustomTopic(
                                                        e.target.value,
                                                    )
                                                }
                                                className="w-full rounded-xl border border-[#E6E9F2] p-2 text-sm text-[#22284A] focus:border-[#1E2A5A] focus:outline-none dark:border-white/15 dark:bg-background dark:text-white"
                                                maxLength={100}
                                            />
                                        </div>
                                    )}
                                </div>

                                {isCoveredByPackage && (
                                    <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-950 dark:border-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-200">
                                        <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-emerald-600 mt-0.5" />
                                        <div>
                                            <p className="font-bold text-emerald-950 dark:text-emerald-100">
                                                {t('packages.covered_badge') || 'Covered by your Conversation Pack (Free)'}
                                            </p>
                                            <p className="mt-0.5 text-[11.5px] text-emerald-700 dark:text-emerald-300">
                                                {t('packages.covered_session_desc', {
                                                    duration: formatDuration(durMins, locale),
                                                    remaining: formatDuration(Math.max(0, cumulativeRemainingMinutes - durMins), locale),
                                                })}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {hasPartialPackage && (
                                    <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950 dark:border-amber-500/20 dark:bg-amber-950/40 dark:text-amber-200">
                                        <AlertCircle className="h-4 w-4 flex-shrink-0 text-amber-600 mt-0.5" />
                                        <div>
                                            <p className="font-bold text-amber-950 dark:text-amber-100">
                                                {t('packages.insufficient_title') || 'Insufficient Conversation Pack Balance'}
                                            </p>
                                            <p className="mt-0.5 text-[11.5px] text-amber-700 dark:text-amber-300">
                                                {t('packages.insufficient_minutes', {
                                                    remaining: formatDuration(cumulativeRemainingMinutes, locale),
                                                    duration: formatDuration(durMins, locale),
                                                })}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {!isCoveredByPackage && activePrice > 0 && lessonType !== 'trial' && (
                                    <PromoCodeField
                                        teacherId={teacher.id}
                                        durationMinutes={selectedDuration}
                                        basePrice={activePrice}
                                        isTrial={false}
                                        sharedPromoCodes={sharedPromoCodes}
                                        appliedPromo={appliedPromo}
                                        onApply={setAppliedPromo}
                                    />
                                )}
                                {!isCoveredByPackage && activePrice > 0 && (
                                    <div className="mt-4 flex items-center justify-between rounded-xl border border-[#D8E5F5] bg-[#EEF4FB]/50 p-3.5 text-xs dark:border-white/10 dark:bg-white/5">
                                        <span className="text-[#6B7394] font-medium dark:text-slate-400">{t('booking.session_price') || 'Session Price'}:</span>
                                        <div className="flex items-center gap-2">
                                            {appliedPromo && (
                                                <span className="text-xs text-[#6B7394] line-through tabular-nums dark:text-slate-400">
                                                    {activePrice.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm
                                                </span>
                                            )}
                                            <span className="font-bold text-[#1E2A5A] dark:text-brand-yellow text-sm tabular-nums">
                                                {(appliedPromo ? appliedPromo.final_price : activePrice).toLocaleString('ru-RU').replace(/,/g, ' ')} so'm
                                            </span>
                                        </div>
                                    </div>
                                )}

                                <div className="mt-6 flex items-center justify-end gap-3">
                                    <button
                                        onClick={() => setConfirmingSlot(null)}
                                        className="cursor-pointer rounded-xl border border-[#E6E9F2] px-4 py-2 text-sm font-semibold text-[#6B7394] transition-colors hover:bg-[#FAFBFD] dark:border-white/15 dark:text-slate-400 dark:hover:bg-white/5"
                                    >
                                        {t('booking.cancel_btn') || 'Cancel'}
                                    </button>
                                    <button
                                        onClick={handleConfirmSubmit}
                                        disabled={
                                            booking || !validateSelectedRange()
                                        }
                                        className="cursor-pointer rounded-xl bg-[#F7DE8B] px-5 py-2 text-sm font-bold text-[#1E2A5A] shadow-md shadow-brand-button/10 transition-colors hover:bg-[#F0CE5F] disabled:opacity-50 dark:bg-brand-yellow dark:text-[#061445]"
                                    >
                                        {booking
                                            ? t('booking.requesting') ||
                                              'Requesting...'
                                            : isCoveredByPackage
                                              ? t('booking.confirm_free_booking') ||
                                                'Confirm Free Booking'
                                              : t('booking.confirm_booking') ||
                                                t('booking.confirm_btn') ||
                                                'Confirm Booking'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Buy Pack Confirmation Modal */}
            {purchasingPackage && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#22284A]/40 backdrop-blur-sm p-4">
                    <div
                        className="relative w-full max-w-md animate-in flex-col rounded-3xl border border-[#E6E9F2] bg-white p-6 shadow-2xl duration-150 zoom-in-95 dark:border-white/10 dark:bg-card dark:text-white"
                        style={{ fontFamily: "'Schibsted Grotesk', sans-serif" }}
                    >
                        <button
                            type="button"
                            onClick={() => setPurchasingPackage(null)}
                            disabled={submittingPurchase}
                            className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF4FB] text-[#6B7394] transition-colors hover:bg-[#A9C6E8] hover:text-[#1E2A5A] dark:bg-white/10 dark:text-slate-400 dark:hover:bg-white/20 dark:hover:text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>

                        <div className="flex items-start gap-4">
                            <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-[#EEF4FB] text-[#1E2A5A] dark:bg-white/10 dark:text-brand-yellow">
                                <Package className="h-6 w-6 text-[#1E2A5A] dark:text-brand-yellow" />
                            </div>
                            <div className="flex-1">
                                <h3
                                    className="text-lg font-bold text-[#1E2A5A] dark:text-white"
                                    style={{ fontFamily: "'Bricolage Grotesque', sans-serif" }}
                                >
                                    {t('packages.buy_button') || 'Buy Conversation Pack'}
                                </h3>
                                <p className="mt-1 text-xs text-[#6B7394] dark:text-slate-400">
                                    {teacher.full_name} · {purchasingPackage.title}
                                </p>
                            </div>
                        </div>

                        <div className="mt-4 rounded-xl border border-[#E6E9F2] bg-[#FAFBFD] p-3 text-xs dark:border-white/10 dark:bg-white/5">
                            <div className="flex justify-between items-center">
                                <span className="text-[#6B7394] font-medium dark:text-slate-400">{t('packages.pack_price') || 'Total Price'}</span>
                                <span className="font-extrabold text-base text-[#1E2A5A] dark:text-brand-yellow">
                                    {purchasingPackage.price.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm
                                </span>
                            </div>
                        </div>

                        <div className="mt-4 rounded-xl border border-[#D4E2F4] bg-[#EEF4FB] p-3.5 text-[11.5px] leading-relaxed text-[#1E2A5A] dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                            <div className="flex items-center gap-1.5 font-bold mb-1 text-[#1E2A5A] dark:text-brand-yellow">
                                <Info className="h-4 w-4 text-[#1E2A5A] dark:text-brand-yellow" />
                                <span>{t('voucher.how_it_works_title') || 'How it works'}</span>
                            </div>
                            <p className="text-[#3C4569] dark:text-slate-300">
                                {t('voucher.how_it_works_desc', { name: teacher.full_name })}
                            </p>
                        </div>

                        <div className="mt-6 flex items-center justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setPurchasingPackage(null)}
                                disabled={submittingPurchase}
                                className="cursor-pointer rounded-xl border border-[#E6E9F2] px-4 py-2 text-sm font-semibold text-[#6B7394] transition-colors hover:bg-[#FAFBFD] dark:border-white/15 dark:text-slate-400 dark:hover:bg-white/5"
                            >
                                {t('booking.cancel_btn') || 'Cancel'}
                            </button>
                            <button
                                type="button"
                                onClick={handlePurchasePackage}
                                disabled={submittingPurchase}
                                className="cursor-pointer rounded-xl bg-[#F7DE8B] px-5 py-2 text-sm font-bold text-[#1E2A5A] shadow-md shadow-brand-button/10 transition-colors hover:bg-[#F0CE5F] disabled:opacity-50 dark:bg-brand-yellow dark:text-[#061445]"
                            >
                                {submittingPurchase
                                    ? (t('packages.buying') || 'Processing...')
                                    : (t('packages.buy_button') || 'Confirm & Order')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <DeleteUserModal
                isOpen={!!deletingUser}
                onClose={() => setDeletingUser(null)}
                userId={deletingUser?.id ?? null}
                userName={deletingUser?.name}
            />

            <CertificatePreviewModal
                isOpen={Boolean(selectedCertForPreview)}
                onClose={() => setSelectedCertForPreview(null)}
                certificate={selectedCertForPreview}
            />

            {paymentModalPackage && (
                <PaymentModal
                    isOpen={!!paymentModalPackage}
                    onClose={() => setPaymentModalPackage(null)}
                    pupilPackageId={paymentModalPackage.pupilPackageId}
                    groupEnrollmentId={paymentModalPackage.groupEnrollmentId}
                    itemTitle={paymentModalPackage.title}
                    amount={paymentModalPackage.price}
                    teacherName={paymentModalPackage.teacherName}
                    pupilId={auth?.user?.short_id || auth?.user?.id?.substring(0, 8).toUpperCase()}
                    pupilName={auth?.user?.full_name}
                    onSuccess={() => router.reload({ only: ['upcomingGroupSessions', 'pendingPupilPackage'] })}
                />
            )}
        </>
    );
}

TeacherProfile.layout = {
    breadcrumbs: [
        { title: 'find teachers', href: '/pupil/teachers' },
        { title: '...', href: '#' },
    ],
};
