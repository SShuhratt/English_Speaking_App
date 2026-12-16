import React, { useEffect, useState } from 'react';
import AppLayout from '@/layouts/app-layout';
import { Head, router, usePage, Link } from '@inertiajs/react';
import {
    Calendar,
    Clock,
    User,
    Video,
    XCircle,
    Trash2,
    Sparkles,
    BookOpen,
    CreditCard,
    Copy,
    Check,
    ExternalLink,
    ShieldAlert,
    X,
} from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { useTranslation } from '@/hooks/use-translation';
import PaymentModal from '@/components/PaymentModal';

interface Props {
    bookings: {
        data: any[];
    };
}

function PupilMeetingButton({
    apt,
    handleJoin,
}: {
    apt: any;
    handleJoin: (apt: any) => void;
}) {
    const [currentTime, setCurrentTime] = useState(new Date());
    const { t } = useTranslation();

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const start = new Date(apt.start_at);
    const hasStartedTime = currentTime >= start;
    const isTeacherStarted = Boolean(apt.meeting_started);
    const hasMeetLink = Boolean(apt.google_meet_link);

    // If teacher has started the meeting early, pupil can join immediately!
    if (isTeacherStarted) {
        return (
            <button
                onClick={() => handleJoin(apt)}
                className="flex animate-pulse cursor-pointer items-center gap-2 rounded-xl bg-brand-button px-4 py-2.5 text-xs font-bold text-brand-brown shadow-md shadow-brand-button/10 transition-all duration-300 hover:-translate-y-0.5 hover:bg-brand-button-hover hover:shadow-lg dark:bg-brand-yellow dark:text-[#061445]"
            >
                <Video className="h-3.5 w-3.5" /> {t('meeting.join')}
            </button>
        );
    }

    // Strict to exact starting time: until currentTime >= start, show Scheduled!
    if (!hasStartedTime) {
        return (
            <button
                disabled
                className="flex cursor-not-allowed items-center gap-2 rounded-xl border border-border/50 bg-muted/60 px-4 py-2.5 text-xs font-semibold text-muted-foreground"
            >
                <Clock className="h-3.5 w-3.5" /> {t('meeting.scheduled')}
            </button>
        );
    }

    // Exact time has arrived: if meeting link or meeting started, pupil can join!
    if (hasMeetLink || isTeacherStarted) {
        return (
            <button
                onClick={() => handleJoin(apt)}
                className="flex animate-pulse cursor-pointer items-center gap-2 rounded-xl bg-brand-button px-4 py-2.5 text-xs font-bold text-brand-brown shadow-md shadow-brand-button/10 transition-all duration-300 hover:-translate-y-0.5 hover:bg-brand-button-hover hover:shadow-lg dark:bg-brand-yellow dark:text-[#061445]"
            >
                <Video className="h-3.5 w-3.5" /> {t('meeting.join')}
            </button>
        );
    }

    return (
        <button
            disabled
            title={t('meeting.not_ready')}
            className="flex cursor-not-allowed items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-50/80 dark:bg-amber-950/20 px-4 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-all select-none"
        >
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse inline-block" />
            <span>{t('meeting.waiting_teacher')}</span>
        </button>
    );
}

export default function Bookings({ bookings }: Props) {
    const { auth } = usePage<any>().props;
    const { t } = useTranslation();

    const [cancellingBooking, setCancellingBooking] = useState<any | null>(
        null,
    );
    const [cancelReason, setCancelReason] = useState('');
    const [submittingCancel, setSubmittingCancel] = useState(false);

    const [paymentBooking, setPaymentBooking] = useState<any | null>(null);

    useEffect(() => {
        if (!auth.user) return;

        const channel = window.Echo.private(`pupil.${auth.user.id}`);

        channel.listen('.booking.updated', (e: any) => {
            if (e?.appointment?.meeting_started) {
                toast.info(t('meeting.teacher_started', 'Your teacher has started the lesson! You can join now.'));
            }
            router.reload({ only: ['bookings'] });
        });
        channel.listen('.ConversationApproved', (e: any) => {
            toast.info(
                t('dashboard.booking_approved_toast') ||
                    `Your session has been approved!`,
            );
            router.reload({ only: ['bookings'] });
        });

        // Background polling fallback every 4 seconds for upcoming or active sessions
        const pollTimer = setInterval(() => {
            const hasActiveOrUpcomingSession = bookings?.data?.some((b: any) => {
                if (b.status !== 'confirmed') return false;
                if (b.meeting_started) return false;
                const startTime = new Date(b.start_at).getTime();
                const now = Date.now();
                return startTime - now < 15 * 60 * 1000 && now - startTime < 60 * 60 * 1000;
            });

            if (hasActiveOrUpcomingSession) {
                router.reload({ only: ['bookings'] });
            }
        }, 4000);

        return () => {
            clearInterval(pollTimer);
            channel.stopListening('.booking.updated');
            channel.stopListening('.ConversationApproved');
        };
    }, [auth.user?.id, bookings?.data]);

    const handleCancelSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!cancellingBooking) return;
        if (
            cancelReason.trim().length < 3 ||
            cancelReason.trim().length > 1000
        ) {
            toast.error(
                t('bookings.reason_length_validation') ||
                    'Reason must be between 3 and 1000 characters',
            );
            return;
        }

        setSubmittingCancel(true);
        try {
            await axios.delete(`/bookings/${cancellingBooking.id}`, {
                data: { reason: cancelReason.trim() },
            });
            toast.success(t('dashboard.cancel_success'));
            setCancellingBooking(null);
            setCancelReason('');
            router.reload();
        } catch (error: any) {
            toast.error(
                error.response?.data?.message || t('dashboard.cancel_error'),
            );
        } finally {
            setSubmittingCancel(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm(t('bookings.delete_confirm'))) return;
        try {
            await axios.delete(`/appointments/${id}`);
            toast.success(t('bookings.delete_success'));
            router.reload();
        } catch (error: any) {
            toast.error(
                error.response?.data?.message || t('bookings.delete_error'),
            );
        }
    };

    const handleJoin = async (apt: any) => {
        try {
            const response = await axios.post(
                `/pupil/appointments/${apt.id}/join`,
            );
            if (response.data.google_meet_link) {
                window.open(response.data.google_meet_link, '_blank');
            } else {
                toast.error(t('meeting.not_ready') || 'Meeting link is not available yet.');
            }
        } catch (error: any) {
            toast.error(
                error.response?.data?.message || t('meeting.not_ready'),
            );
        }
    };

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'accepted':
                return t('bookings.status_accepted');
            case 'confirmed':
                return t('bookings.status_confirmed');
            case 'pending':
                return (
                    t('bookings.status_pending') || 'Pending Teacher Approval'
                );
            case 'cancelled':
                return t('bookings.status_cancelled');
            case 'rejected':
                return t('bookings.status_rejected');
            default:
                return status;
        }
    };

    return (
        <>
            <Head title={t('bookings.title')} />
            <div className="mx-auto max-w-5xl space-y-4 p-3.5 sm:space-y-6 sm:p-6 md:p-8">
                {/* Header Section */}
                <div className="relative overflow-hidden rounded-2xl bg-brand-navy p-5 text-white shadow-lg shadow-brand-navy/10 sm:rounded-3xl sm:p-7 dark:border dark:border-white/10 dark:bg-gradient-to-r dark:from-[#091334] dark:to-[#0d1b3e]">
                    <div className="pointer-events-none absolute -top-20 -right-20 h-44 w-44 rounded-full bg-brand-lightblue/10 blur-xl" />
                    <div className="pointer-events-none absolute -bottom-20 -left-20 h-44 w-44 rounded-full bg-brand-yellow/10 blur-xl" />

                    <div className="relative z-10 space-y-1">
                        <span className="text-[10px] font-black tracking-widest text-brand-yellow uppercase">
                            MY BOOKINGS
                        </span>
                        <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                            {t('bookings.title')}
                        </h1>
                        <p className="text-xs font-medium text-brand-lightblue/80 sm:text-sm dark:text-slate-300">
                            {t('bookings.desc')}
                        </p>
                    </div>
                </div>

                {/* Booking List */}
                <div className="grid gap-3 sm:gap-3.5">
                    {bookings.data.length > 0 ? (
                        bookings.data.map((apt) => {
                            const isPast = new Date(apt.end_at) < new Date();
                            return (
                                <div
                                    key={apt.id}
                                    className="group flex flex-col justify-between gap-2.5 rounded-2xl border border-border bg-card p-3.5 shadow-xs transition-shadow duration-200 hover:shadow-md sm:p-4 md:flex-row md:items-center md:gap-4"
                                >
                                    <div className="flex min-w-0 flex-1 items-start gap-3">
                                        {apt.teacher ? (
                                            <Link
                                                href={`/profile/${apt.teacher.id}`}
                                                className="shrink-0"
                                            >
                                                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-2xl bg-brand-lightblue text-brand-brown transition-transform group-hover:scale-105 dark:bg-white/10 dark:text-white">
                                                    {apt.teacher?.avatar ? (
                                                        <img
                                                            src={
                                                                apt.teacher
                                                                    .avatar
                                                            }
                                                            className="h-full w-full object-cover"
                                                            alt="avatar"
                                                        />
                                                    ) : (
                                                        <User className="h-5 w-5" />
                                                    )}
                                                </div>
                                            </Link>
                                        ) : (
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-lightblue text-brand-brown dark:bg-white/10 dark:text-white">
                                                <User className="h-5 w-5" />
                                            </div>
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <h4 className="truncate text-sm font-bold text-foreground sm:text-base">
                                                {(() => {
                                                    const textWithPlaceholder =
                                                        t(
                                                            'bookings.teacher_label',
                                                            {
                                                                name: '__NAME__',
                                                            },
                                                        );
                                                    const parts =
                                                        textWithPlaceholder.split(
                                                            '__NAME__',
                                                        );
                                                    const teacherLink =
                                                        apt.teacher ? (
                                                            <Link
                                                                href={`/profile/${apt.teacher.id}`}
                                                                className="font-bold text-[#061445] hover:underline dark:text-brand-yellow"
                                                            >
                                                                {
                                                                    apt.teacher
                                                                        .full_name
                                                                }
                                                            </Link>
                                                        ) : (
                                                            'Expert'
                                                        );

                                                    return (
                                                        <>
                                                            {parts[0]}
                                                            {teacherLink}
                                                            {parts[1] || ''}
                                                        </>
                                                    );
                                                })()}
                                            </h4>
                                            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted-foreground tabular-nums">
                                                <span className="flex items-center gap-1">
                                                    <Calendar className="h-3.5 w-3.5 text-brand-brown dark:text-brand-yellow/80" />
                                                    {new Date(
                                                        apt.start_at,
                                                    ).toLocaleDateString([], {
                                                        month: 'short',
                                                        day: 'numeric',
                                                        year: 'numeric',
                                                    })}
                                                </span>
                                                <span className="hidden h-2.5 w-px bg-border sm:inline-block" />
                                                <span className="flex items-center gap-1">
                                                    <Clock className="h-3.5 w-3.5 text-brand-brown dark:text-brand-yellow/80" />
                                                    {new Date(
                                                        apt.start_at,
                                                    ).toLocaleTimeString([], {
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                    })}{' '}
                                                    -{' '}
                                                    {new Date(
                                                        apt.end_at,
                                                    ).toLocaleTimeString([], {
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                    })}
                                                </span>
                                            </div>

                                            {/* Topics Display */}
                                            {apt.topics &&
                                                apt.topics.length > 0 && (
                                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                                        {apt.topics.map(
                                                            (topic: string) => {
                                                                const topicKey = `labels.${topic.toLowerCase().trim()}`;
                                                                const translated = t(topicKey);
                                                                const displayTopic = translated && translated !== topicKey ? translated : topic;
                                                                return (
                                                                    <span
                                                                        key={topic}
                                                                        className="rounded-md bg-brand-lightblue px-2 py-0.5 text-[10px] font-bold text-brand-brown dark:bg-brand-lightblue/20 dark:text-brand-lightblue"
                                                                    >
                                                                        #{displayTopic}
                                                                    </span>
                                                                );
                                                            },
                                                        )}
                                                    </div>
                                                )}

                                            {/* Cancellation/Rejection Reason Display */}
                                            {(apt.status === 'cancelled' ||
                                                apt.status === 'rejected') &&
                                                apt.cancellation_reason && (
                                                    <div className="mt-2 max-w-md rounded-lg border border-red-100 bg-red-50/20 p-2.5 text-xs dark:border-red-500/20 dark:bg-red-950/30">
                                                        <p className="font-extrabold text-red-800 dark:text-red-300">
                                                            {apt.status ===
                                                            'rejected'
                                                                ? t(
                                                                      'bookings.rejected_by_teacher',
                                                                  ) ||
                                                                  'Rejected by Teacher'
                                                                : t(
                                                                      'bookings.cancelled_by',
                                                                      {
                                                                          name:
                                                                              apt.cancelled_by ===
                                                                              auth
                                                                                  .user
                                                                                  .id
                                                                                  ? t(
                                                                                        'bookings.you',
                                                                                    ) ||
                                                                                    'You'
                                                                                  : apt.cancelled_by ===
                                                                                      apt.teacher_id
                                                                                    ? apt
                                                                                          .teacher
                                                                                          ?.full_name ||
                                                                                      t(
                                                                                          'bookings.teacher',
                                                                                      ) ||
                                                                                      'Teacher'
                                                                                    : t(
                                                                                          'bookings.pupil',
                                                                                      ) ||
                                                                                      'Pupil',
                                                                      },
                                                                  )}
                                                        </p>
                                                        <p className="mt-0.5 font-medium text-muted-foreground italic">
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

                                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 md:shrink-0 md:justify-end md:border-t-0 md:pt-0">
                                        <span
                                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider uppercase ${
                                                apt.status === 'confirmed'
                                                    ? 'border-emerald-200/50 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300'
                                                    : apt.status ===
                                                            'pending' ||
                                                        apt.status ===
                                                            'accepted'
                                                      ? 'border-amber-200/50 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300'
                                                      : apt.status ===
                                                              'cancelled' ||
                                                          apt.status ===
                                                              'rejected'
                                                        ? 'border-red-200/50 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-300'
                                                        : 'border-transparent bg-muted text-muted-foreground'
                                            }`}
                                        >
                                            {getStatusLabel(apt.status)}
                                        </span>

                                        {isPast ? (
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() =>
                                                        handleDelete(apt.id)
                                                    }
                                                    className="flex cursor-pointer items-center gap-1.5 rounded-full border border-destructive/20 px-3 py-1.5 text-xs font-bold text-destructive transition-all duration-200 hover:bg-destructive hover:text-white"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />{' '}
                                                    {t('bookings.delete')}
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-2">
                                                {apt.status === 'confirmed' && (
                                                    <PupilMeetingButton
                                                        apt={apt}
                                                        handleJoin={handleJoin}
                                                    />
                                                )}

                                                {apt.status === 'accepted' && (
                                                    <div className="flex flex-col items-end gap-0.5">
                                                        <button
                                                            onClick={() =>
                                                                setPaymentBooking(
                                                                    apt,
                                                                )
                                                            }
                                                            className="flex animate-pulse cursor-pointer items-center gap-1.5 rounded-full bg-brand-button px-3.5 py-1.5 text-xs font-bold text-brand-brown shadow-sm shadow-brand-button/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-button-hover hover:shadow-md dark:bg-brand-yellow dark:text-[#061445]"
                                                        >
                                                            <CreditCard className="h-3.5 w-3.5" />
                                                            {t('booking.pay_now')}
                                                        </button>
                                                        <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                                            ⏳ {t('booking.expires_in_60m') || 'Expires in 60m'}
                                                        </span>
                                                    </div>
                                                )}

                                                {(apt.status === 'confirmed' ||
                                                    apt.status === 'accepted' ||
                                                    apt.status ===
                                                        'pending') && (
                                                    <button
                                                        onClick={() =>
                                                            setCancellingBooking(
                                                                apt,
                                                            )
                                                        }
                                                        className="flex cursor-pointer items-center gap-1.5 rounded-full border border-destructive/25 px-3 py-1.5 text-xs font-bold text-destructive transition-all duration-200 hover:bg-destructive hover:text-white"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />{' '}
                                                        {t(
                                                            'dashboard.cancel_button',
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className="rounded-3xl border border-dashed border-border bg-card p-16 text-center text-muted-foreground">
                            <BookOpen className="mx-auto mb-4 h-10 w-10 animate-pulse text-muted-foreground/45" />
                            <p className="mb-1 text-base font-bold text-foreground">
                                {t('bookings.none')}
                            </p>
                            <p className="mb-5 text-sm text-muted-foreground">
                                {t('bookings.none_desc')}
                            </p>
                            <Link
                                href="/pupil/teachers"
                                className="inline-flex items-center gap-1.5 rounded-2xl bg-brand-button px-5 py-2.5 text-xs font-bold text-brand-brown shadow-md transition-all hover:scale-102 hover:bg-brand-button-hover dark:bg-brand-yellow dark:text-[#061445]"
                            >
                                {t('teachers.browse')}{' '}
                                <Sparkles className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                    )}
                </div>
            </div>

            {cancellingBooking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="relative mx-4 flex w-full max-w-md animate-in flex-col rounded-2xl border bg-card p-6 shadow-2xl duration-150 zoom-in-95">
                        <h3 className="text-lg font-bold text-foreground">
                            {t('bookings.cancel_title') || 'Cancel Booking'}
                        </h3>
                        <p className="mt-2 text-sm text-muted-foreground">
                            {t('bookings.cancel_desc') ||
                                'Please state the reason for cancellation. This will be visible to the teacher.'}
                        </p>
                        <form
                            onSubmit={handleCancelSubmit}
                            className="mt-4 space-y-4"
                        >
                            <div>
                                <textarea
                                    className="min-h-[100px] w-full rounded-2xl border bg-background px-3 py-2 text-sm focus:ring-2 focus:ring-brand-button/20 focus:outline-none"
                                    placeholder={
                                        t(
                                            'bookings.cancel_reason_placeholder',
                                        ) || 'Enter your reason here...'
                                    }
                                    value={cancelReason}
                                    onChange={(e) =>
                                        setCancelReason(e.target.value)
                                    }
                                    minLength={3}
                                    maxLength={1000}
                                    required
                                />
                                <div className="mt-1 text-right text-[10px] font-semibold text-muted-foreground">
                                    {cancelReason.length} / 1000
                                </div>
                            </div>
                            <div className="flex items-center justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCancellingBooking(null);
                                        setCancelReason('');
                                    }}
                                    className="cursor-pointer rounded-xl border px-4 py-2 text-sm font-semibold transition-colors hover:bg-muted"
                                >
                                    {t('bookings.close_btn') || 'Close'}
                                </button>
                                <button
                                    type="submit"
                                    disabled={
                                        submittingCancel ||
                                        cancelReason.trim().length < 3
                                    }
                                    className="cursor-pointer rounded-xl bg-destructive px-5 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-destructive/90 disabled:opacity-50"
                                >
                                    {submittingCancel
                                        ? t('bookings.cancelling') ||
                                          'Cancelling...'
                                        : t('bookings.confirm_cancel') ||
                                          'Confirm Cancel'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Payment Modal */}
            <PaymentModal
                isOpen={!!paymentBooking}
                onClose={() => setPaymentBooking(null)}
                appointmentId={paymentBooking?.id}
                itemTitle={paymentBooking?.title || t('overview.single_session') || 'Speaking Session'}
                amount={paymentBooking?.price ?? paymentBooking?.hourly_rate}
                originalAmount={paymentBooking?.original_price ?? null}
                discountAmount={paymentBooking?.discount_amount ?? null}
                teacherName={paymentBooking?.teacher?.full_name || paymentBooking?.teacher?.name}
                pupilId={auth.user?.short_id || auth.user?.id?.substring(0, 8).toUpperCase()}
                pupilName={auth.user?.full_name}
            />
        </>
    );
}

Bookings.layout = {
    breadcrumbs: [{ title: 'my bookings', href: '/pupil/bookings' }],
};
