import React, { useState, useEffect } from 'react';
import AppLayout from '@/layouts/app-layout';
import { Head, usePage, Link, router } from '@inertiajs/react';
import {
    Check,
    X,
    Clock,
    Calendar,
    User,
    Trash2,
    CalendarDays,
    TrendingUp,
    BookOpen,
    Ticket,
    Copy,
} from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { useTranslation } from '@/hooks/use-translation';
import GoogleCalendarWarningBanner from '@/components/teachers/GoogleCalendarWarningBanner';

type TabType = 'pending' | 'upcoming' | 'completed' | 'all';

interface AssignedPromoCode {
    id: string;
    code: string;
    title: string | null;
    discount_label: string;
    funding_mode: 'platform_funded' | 'shared_split';
    pupil_scope: 'all' | 'specific';
    used_count: number;
    max_uses: number | null;
    expires_at: string | null;
}

export default function Appointments() {
    const [appointments, setAppointments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<TabType>('pending');
    const { auth, assignedPromoCodes = [] } = usePage<{
        auth: any;
        assignedPromoCodes?: AssignedPromoCode[];
    }>().props;
    const { t } = useTranslation();

    const [modalAction, setModalAction] = useState<{
        id: string;
        type: 'cancel' | 'reject';
    } | null>(null);
    const [actionReason, setActionReason] = useState('');
    const [submittingAction, setSubmittingAction] = useState(false);

    const fetchAppointments = async () => {
        setLoading(true);
        try {
            const response = await axios.get('/teacher/appointments');
            setAppointments(response.data.data);
        } catch (error) {
            toast.error(t('teacher.failed_load'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAppointments();
    }, []);

    useEffect(() => {
        if (!auth.user) return;
        const channel = window.Echo.private(`teacher.${auth.user.id}`);
        channel.listen('.booking.updated', () => {
            fetchAppointments();
            router.reload({ only: ['auth'] });
        });
        channel.listen('.ConversationBooked', () => {
            fetchAppointments();
            router.reload({ only: ['auth'] });
        });
        return () => {
            channel.stopListening('.booking.updated');
            channel.stopListening('.ConversationBooked');
        };
    }, [auth.user?.id]);

    const handleAction = async (id: string, action: 'approve') => {
        try {
            await axios.post(`/teacher/appointments/${id}/${action}`);
            toast.success(t(`teacher.${action}_success`));
            fetchAppointments();
            router.reload({ only: ['auth'] });
        } catch (error) {
            toast.error(t(`teacher.${action}_failed`));
        }
    };

    const handleModalActionSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!modalAction) return;
        if (
            actionReason.trim().length < 3 ||
            actionReason.trim().length > 1000
        ) {
            toast.error(
                t('teacher.reason_length_validation') ||
                    'Reason must be between 3 and 1000 characters',
            );
            return;
        }
        setSubmittingAction(true);
        try {
            if (modalAction.type === 'cancel') {
                await axios.delete(`/bookings/${modalAction.id}`, {
                    data: { reason: actionReason.trim() },
                });
                toast.success(t('teacher.cancel_success'));
            } else {
                await axios.post(
                    `/teacher/appointments/${modalAction.id}/reject`,
                    { reason: actionReason.trim() },
                );
                toast.success(t('teacher.reject_success'));
            }
            setModalAction(null);
            setActionReason('');
            fetchAppointments();
            router.reload({ only: ['auth'] });
        } catch (error: any) {
            toast.error(
                error.response?.data?.message ||
                    t('teacher.action_failed') ||
                    'Action failed',
            );
        } finally {
            setSubmittingAction(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm(t('bookings.delete_confirm'))) return;
        try {
            await axios.delete(`/appointments/${id}`);
            toast.success(t('bookings.delete_success'));
            fetchAppointments();
        } catch (error: any) {
            toast.error(
                error.response?.data?.message || t('bookings.delete_error'),
            );
        }
    };

    const now = new Date();
    const filteredAppointments = appointments.filter(
        (apt) => apt.status === 'pending',
    );

    const pendingCount = appointments.filter(
        (a) => a.status === 'pending',
    ).length;
    const upcomingCount = appointments.filter(
        (a) => a.status === 'confirmed' && new Date(a.start_at) >= now,
    ).length;
    const completedCount = appointments.filter(
        (a) => new Date(a.end_at) < now,
    ).length;

    const tabs: { key: TabType; label: string; count?: number }[] = [
        { key: 'pending', label: 'Pending', count: pendingCount },
        { key: 'upcoming', label: 'Upcoming', count: upcomingCount },
        { key: 'completed', label: 'Completed', count: completedCount },
        { key: 'all', label: 'All', count: appointments.length },
    ];

    const statusStyle = (status: string) => {
        if (status === 'confirmed')
            return 'border-emerald-200 bg-emerald-50 text-emerald-700';
        if (status === 'pending')
            return 'border-[#fae18e] bg-[#fffbeb] text-[#92700a]';
        if (status === 'rejected' || status === 'cancelled')
            return 'border-red-200 bg-red-50 text-red-600';
        return 'border-slate-200 bg-slate-50 text-slate-500';
    };

    return (
        <>
            <Head title={t('teacher.appointments_title')} />
            <div className="min-h-screen bg-[#f8f9fc] p-4 md:p-8 dark:bg-[#070e24]">
                {/* Header Banner */}
                <div className="mb-6 overflow-hidden rounded-2xl bg-[#061445] px-6 py-8 md:px-10 dark:border dark:border-white/10 dark:bg-gradient-to-r dark:from-[#091334] dark:to-[#0d1b3e]">
                    <p className="text-xs font-black tracking-widest text-[#fae18e] uppercase">
                        {t('teacher.session_management')}
                    </p>
                    <h1 className="mt-1 text-2xl font-black text-white md:text-3xl">
                        {t('teacher.booking_requests')}
                    </h1>
                    <p className="mt-1 text-sm text-white/70 dark:text-slate-300">
                        {t('teacher.booking_requests_desc')}
                    </p>
                </div>

                {/* Google Calendar Reminder Banner */}
                <GoogleCalendarWarningBanner className="mb-6" />

                {assignedPromoCodes.length > 0 && (
                    <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-500/25 dark:bg-amber-950/20">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Ticket className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                <h2 className="text-sm font-bold text-[#061445] dark:text-white">
                                    Promo Codes Shared With You
                                </h2>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                                Share these codes with your students — valid only for paid 1-on-1 lessons with you (trials excluded).
                            </p>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {assignedPromoCodes.map((promo) => (
                                <div
                                    key={promo.id}
                                    className="flex items-center gap-2.5 rounded-xl border border-amber-300/80 bg-white px-3 py-2 text-xs shadow-xs dark:border-amber-500/30 dark:bg-[#0d1b3e]"
                                >
                                    <span className="font-mono font-bold text-[#061445] dark:text-amber-300">
                                        {promo.code}
                                    </span>
                                    <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                                        {promo.discount_label}
                                    </span>
                                    <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                        {promo.used_count} / {promo.max_uses ?? '∞'} used
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard
                                                .writeText(promo.code)
                                                .then(() =>
                                                    toast.success(
                                                        `Copied ${promo.code} — share it with your students`,
                                                    ),
                                                )
                                                .catch(() =>
                                                    toast.error('Failed to copy promo code'),
                                                );
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#061445] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#061445]/90 dark:bg-amber-400 dark:text-slate-950"
                                    >
                                        <Copy className="h-3 w-3" />
                                        Copy
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
                    {/* Main content */}
                    <div className="flex flex-col gap-4">
                        {/* List */}
                        <div className="flex flex-col gap-3">
                            {loading ? (
                                <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 dark:border-white/10 dark:bg-card">
                                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#061445] border-t-transparent dark:border-brand-yellow" />
                                </div>
                            ) : filteredAppointments.length > 0 ? (
                                filteredAppointments.map((apt) => {
                                    const isPast = new Date(apt.end_at) < now;
                                    const isFuture =
                                        new Date(apt.start_at) >= now;
                                    return (
                                        <div
                                            key={apt.id}
                                            className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md md:flex-row md:items-center dark:border-white/10 dark:bg-card dark:hover:border-white/20"
                                        >
                                            {/* Left: avatar + info */}
                                            <div className="flex items-start gap-4">
                                                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#d0e4ff]/40 text-[#061445] dark:bg-white/10 dark:text-white">
                                                    {apt.pupil?.avatar ? (
                                                        <img
                                                            src={
                                                                apt.pupil.avatar
                                                            }
                                                            className="h-full w-full object-cover"
                                                            alt="avatar"
                                                        />
                                                    ) : (
                                                        <User className="h-5 w-5" />
                                                    )}
                                                </div>
                                                <div>
                                                    <h4 className="text-sm font-bold text-[#061445] dark:text-white">
                                                        {apt.pupil ? (
                                                            <Link
                                                                href={`/profile/${apt.pupil.id}`}
                                                                className="hover:underline"
                                                            >
                                                                {
                                                                    apt.pupil
                                                                        .full_name
                                                                }
                                                            </Link>
                                                        ) : (
                                                            'Student'
                                                        )}
                                                    </h4>
                                                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                                                        <span className="flex items-center gap-1">
                                                            <Calendar className="h-3.5 w-3.5" />
                                                            {new Date(
                                                                apt.start_at,
                                                            ).toLocaleDateString(
                                                                [],
                                                                {
                                                                    month: 'short',
                                                                    day: 'numeric',
                                                                    year: 'numeric',
                                                                },
                                                            )}
                                                        </span>
                                                        <span className="flex items-center gap-1">
                                                            <Clock className="h-3.5 w-3.5" />
                                                            {new Date(
                                                                apt.start_at,
                                                            ).toLocaleTimeString(
                                                                [],
                                                                {
                                                                    hour: '2-digit',
                                                                    minute: '2-digit',
                                                                },
                                                            )}
                                                            {' – '}
                                                            {new Date(
                                                                apt.end_at,
                                                            ).toLocaleTimeString(
                                                                [],
                                                                {
                                                                    hour: '2-digit',
                                                                    minute: '2-digit',
                                                                },
                                                            )}
                                                        </span>
                                                    </div>

                                                    {apt.topics &&
                                                        apt.topics.length >
                                                            0 && (
                                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                                {apt.topics.map(
                                                                    (
                                                                        topic: string,
                                                                    ) => {
                                                                        const topicKey = `labels.${topic.toLowerCase().trim()}`;
                                                                        const translated = t(topicKey);
                                                                        const displayTopic = translated && translated !== topicKey ? translated : topic;
                                                                        return (
                                                                            <span
                                                                                key={topic}
                                                                                className="rounded-lg bg-[#d0e4ff]/30 px-2 py-0.5 text-[10px] font-bold text-[#061445]"
                                                                            >
                                                                                #{displayTopic}
                                                                            </span>
                                                                        );
                                                                    },
                                                                )}
                                                            </div>
                                                        )}

                                                    {(apt.status ===
                                                        'cancelled' ||
                                                        apt.status ===
                                                            'rejected') &&
                                                        apt.cancellation_reason && (
                                                            <div className="mt-2 max-w-md rounded-2xl border border-red-100 bg-red-50/30 p-3 text-xs">
                                                                <p className="font-bold text-red-700">
                                                                    {apt.status ===
                                                                    'rejected'
                                                                        ? t('teacher.rejected_by_you')
                                                                        : t('teacher.cancelled')}
                                                                </p>
                                                                <p className="mt-0.5 text-slate-500 italic">
                                                                    "
                                                                    {
                                                                        apt.cancellation_reason
                                                                    }
                                                                    "
                                                                </p>
                                                            </div>
                                                        )}
                                                </div>
                                            </div>

                                            {/* Right: status + actions */}
                                            <div className="flex flex-wrap items-center gap-2 md:shrink-0">
                                                {isPast ? (
                                                    <>
                                                        <span
                                                            className={`rounded-xl border px-3 py-1 text-[10px] font-black tracking-wider uppercase ${statusStyle(apt.status)}`}
                                                        >
                                                            {t(
                                                                `bookings.status_${apt.status}`,
                                                            )}
                                                        </span>
                                                        <button
                                                            onClick={() =>
                                                                handleDelete(
                                                                    apt.id,
                                                                )
                                                            }
                                                            className="flex cursor-pointer items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-500 transition hover:bg-red-50"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                            {t(
                                                                'bookings.delete',
                                                            )}
                                                        </button>
                                                    </>
                                                ) : apt.status === 'pending' ? (
                                                    <>
                                                        <button
                                                            onClick={() =>
                                                                handleAction(
                                                                    apt.id,
                                                                    'approve',
                                                                )
                                                            }
                                                            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#061445] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0a1f6b]"
                                                        >
                                                            <Check className="h-3.5 w-3.5" />
                                                            {t(
                                                                'teacher.approve',
                                                            )}
                                                        </button>
                                                        <button
                                                            onClick={() =>
                                                                setModalAction({
                                                                    id: apt.id,
                                                                    type: 'reject',
                                                                })
                                                            }
                                                            className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 px-4 py-2.5 text-xs font-bold text-red-500 transition hover:bg-red-50"
                                                        >
                                                            <X className="h-3.5 w-3.5" />
                                                            {t(
                                                                'teacher.reject',
                                                            )}
                                                        </button>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span
                                                            className={`rounded-xl border px-3 py-1 text-[10px] font-black tracking-wider uppercase ${statusStyle(apt.status)}`}
                                                        >
                                                            {t(
                                                                `bookings.status_${apt.status}`,
                                                            )}
                                                        </span>
                                                        {apt.status ===
                                                            'confirmed' &&
                                                            isFuture && (
                                                                <button
                                                                    onClick={() =>
                                                                        setModalAction(
                                                                            {
                                                                                id: apt.id,
                                                                                type: 'cancel',
                                                                            },
                                                                        )
                                                                    }
                                                                    className="flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-50"
                                                                >
                                                                    {t(
                                                                        'teacher.cancel',
                                                                    )}
                                                                </button>
                                                            )}
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center dark:border-white/10 dark:bg-card">
                                    <CalendarDays className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-500" />
                                    <p className="text-sm font-bold text-slate-400 dark:text-slate-300">
                                        {t('teacher.no_appointments')}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-300 dark:text-slate-400">
                                        {t('teacher.no_appointments_sub')}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Sidebar */}
                    <div className="flex flex-col gap-4">
                        {/* Quick Stats */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-card">
                            <p className="mb-3 text-xs font-black tracking-widest text-slate-400 uppercase dark:text-slate-400">
                                {t('teacher.quick_stats')}
                            </p>
                            <div className="flex flex-col gap-3">
                                <div className="flex items-center justify-between rounded-xl bg-[#fffbeb] px-4 py-3 dark:bg-amber-500/10">
                                    <span className="text-xs font-bold text-[#92700a] dark:text-amber-300">
                                        {t('teacher.pending_review')}
                                    </span>
                                    <span className="text-lg font-black text-[#061445] dark:text-white">
                                        {pendingCount}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between rounded-xl bg-[#f0f8ff] px-4 py-3 dark:bg-sky-500/10">
                                    <span className="text-xs font-bold text-[#061445]/60 dark:text-sky-300">
                                        {t('teacher.upcoming')}
                                    </span>
                                    <span className="text-lg font-black text-[#061445] dark:text-white">
                                        {upcomingCount}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 dark:bg-white/5">
                                    <span className="text-xs font-bold text-slate-400 dark:text-slate-400">
                                        {t('teacher.completed')}
                                    </span>
                                    <span className="text-lg font-black text-[#061445] dark:text-white">
                                        {completedCount}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Marketplace Tip */}
                        <div className="rounded-2xl border border-[#fae18e]/60 bg-[#fffbeb] p-5 dark:border-brand-yellow/20 dark:bg-brand-yellow/10">
                            <div className="mb-2 flex items-center gap-2">
                                <TrendingUp className="h-4 w-4 text-[#92700a] dark:text-brand-yellow" />
                                <p className="text-xs font-black tracking-widest text-[#92700a] uppercase dark:text-brand-yellow">
                                    {t('teacher.marketplace_tip')}
                                </p>
                            </div>
                            <p className="text-xs leading-relaxed text-[#92700a]/80 dark:text-brand-yellow/80">
                                {t('teacher.marketplace_tip_desc')}
                            </p>
                        </div>

                        {/* Popular Times */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-card">
                            <div className="mb-3 flex items-center gap-2">
                                <BookOpen className="h-4 w-4 text-[#061445] dark:text-brand-yellow" />
                                <p className="text-xs font-black tracking-widest text-slate-400 uppercase dark:text-slate-400">
                                    {t('teacher.popular_times')}
                                </p>
                            </div>
                            {[
                                '9:00 – 11:00',
                                '14:00 – 16:00',
                                '18:00 – 20:00',
                            ].map((slot, i) => (
                                <div
                                    key={slot}
                                    className="mb-2 flex items-center justify-between"
                                >
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                        {slot}
                                    </span>
                                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                                        <div
                                            className="h-full rounded-full bg-[#061445] dark:bg-brand-yellow"
                                            style={{
                                                width:
                                                    i === 0
                                                        ? '80%'
                                                        : i === 1
                                                          ? '60%'
                                                          : '45%',
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Action Modal */}
            {modalAction && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="relative mx-4 flex w-full max-w-md flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-card">
                        <h3 className="text-lg font-bold text-[#061445] dark:text-white">
                            {modalAction.type === 'cancel'
                                ? t('teacher.cancel_title') ||
                                  'Cancel Appointment'
                                : t('teacher.reject_title') || 'Reject Request'}
                        </h3>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                            {modalAction.type === 'cancel'
                                ? t('teacher.cancel_desc') ||
                                  'Please state the reason for cancelling this appointment.'
                                : t('teacher.reject_desc') ||
                                  'Please state the reason for rejecting this booking request.'}
                        </p>
                        <form
                            onSubmit={handleModalActionSubmit}
                            className="mt-4 space-y-4"
                        >
                            <div>
                                <textarea
                                    className="min-h-[100px] w-full rounded-2xl border border-slate-200 bg-[#f8f9fc] px-3 py-2 text-sm focus:border-[#061445] focus:ring-2 focus:ring-[#061445]/10 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
                                    placeholder={
                                        t('teacher.reason_placeholder') ||
                                        'Enter your reason here...'
                                    }
                                    value={actionReason}
                                    onChange={(e) =>
                                        setActionReason(e.target.value)
                                    }
                                    minLength={3}
                                    maxLength={1000}
                                    required
                                />
                                <div className="mt-1 text-right text-[10px] font-semibold text-slate-400">
                                    {actionReason.length} / 1000
                                </div>
                            </div>
                            <div className="flex items-center justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setModalAction(null);
                                        setActionReason('');
                                    }}
                                    className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                                >
                                    {t('bookings.close_btn') || 'Close'}
                                </button>
                                <button
                                    type="submit"
                                    disabled={
                                        submittingAction ||
                                        actionReason.trim().length < 3
                                    }
                                    className="cursor-pointer rounded-xl bg-red-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-50"
                                >
                                    {submittingAction
                                        ? t('bookings.submitting') ||
                                          'Submitting...'
                                        : t('bookings.confirm_submit') ||
                                          'Submit'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}

Appointments.layout = {
    breadcrumbs: [{ title: 'booking requests', href: '/teacher/appointments' }],
};
