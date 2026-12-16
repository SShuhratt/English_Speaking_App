import { Head, usePage, Link, router } from '@inertiajs/react';
import {
    Calendar,
    Clock,
    Video,
    Star,
    Mic,
    Play,
    TrendingUp,
    CheckCircle2,
    Users,
    ChevronDown,
    ChevronRight,
    Bell,
    Sparkles,
    CreditCard,
    Copy,
    Check,
    ExternalLink,
    ShieldAlert,
    X,
    Send,
    Loader2,
    Award,
    Package,
} from 'lucide-react';
import { dashboard } from '@/routes';
import type { Auth } from '@/types';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { useTranslation } from '@/hooks/use-translation';
import { formatDuration, formatSpeakingTime } from '@/lib/duration';
import AppLayout from '@/layouts/app-layout';
import GoogleCalendarWarningBanner from '@/components/teachers/GoogleCalendarWarningBanner';
import PhoneNumberReminderBanner from '@/components/PhoneNumberReminderBanner';
import FluencyLevelBadge from '@/components/gamification/FluencyLevelBadge';
import StreakFlameBadge from '@/components/gamification/StreakFlameBadge';
import WeeklyLeaderboardCard from '@/components/gamification/WeeklyLeaderboardCard';
import DailySpeakingSparkCard from '@/components/gamification/DailySpeakingSparkCard';
import SessionCelebrationModal from '@/components/gamification/SessionCelebrationModal';
import WeeklyMomentumRingCard from '@/components/gamification/WeeklyMomentumRingCard';
import SpeakingPassportCard from '@/components/gamification/SpeakingPassportCard';
import MilestoneBadgesCard from '@/components/gamification/MilestoneBadgesCard';
import ReferralCard from '@/components/gamification/ReferralCard';
import LevelUpCelebrationModal from '@/components/gamification/LevelUpCelebrationModal';
import XpStoreModal from '@/components/gamification/XpStoreModal';
import VerifiedFluencyCardModal from '@/components/gamification/VerifiedFluencyCardModal';
import MeetingCompanion, {
    openGoogleMeetSession,
    requestCompanionPiPWindow,
} from '@/components/session/MeetingCompanion';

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
    const isMeetingStarted = Boolean(apt.meeting_started || apt.google_meet_link);

    // If teacher has started the meeting, pupil can join immediately!
    if (isMeetingStarted) {
        return (
            <button
                onClick={() => handleJoin(apt)}
                className="flex cursor-pointer items-center gap-2 rounded-full bg-[#061445] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-[#061445]/10 transition-all hover:-translate-y-0.5 hover:shadow-lg"
            >
                <Video className="h-3.5 w-3.5" /> {t('meeting.join')}
            </button>
        );
    }

    if (!hasStartedTime) {
        return (
            <button
                disabled
                className="flex cursor-not-allowed items-center gap-2 rounded-full border border-brand-lightblue/50 bg-brand-lightblue/35 px-4 py-2.5 text-xs font-semibold text-brand-brown/80"
            >
                <Clock className="h-3.5 w-3.5" /> {t('meeting.scheduled')}
            </button>
        );
    }

    return (
        <button
            disabled
            title={t('meeting.not_ready')}
            className="flex cursor-not-allowed items-center gap-2 rounded-full border border-amber-300/40 bg-amber-50/80 dark:bg-amber-950/20 px-4 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-all select-none"
        >
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse inline-block" />
            <span>{t('meeting.waiting_teacher')}</span>
        </button>
    );

    return (
        <button
            onClick={() => handleJoin(apt)}
            className="flex cursor-pointer items-center gap-2 rounded-full bg-[#061445] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-[#061445]/10 transition-all hover:-translate-y-0.5 hover:shadow-lg"
        >
            <Video className="h-3.5 w-3.5" /> {t('meeting.join')}
        </button>
    );
}

function TeacherMeetingButton({
    apt,
    handleStart,
    startingAptId,
}: {
    apt: any;
    handleStart: (apt: any) => void;
    startingAptId: string | null;
}) {
    const [currentTime, setCurrentTime] = useState(new Date());
    const { t } = useTranslation();

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const start = new Date(apt.start_at);
    const hasStartedTime = currentTime >= start;

    if (!hasStartedTime) {
        return (
            <button
                disabled
                className="flex cursor-not-allowed items-center gap-2 rounded-full border border-brand-lightblue/50 bg-brand-lightblue/35 px-4 py-2.5 text-xs font-semibold text-brand-brown/80"
            >
                <Clock className="h-3.5 w-3.5" /> {t('meeting.scheduled')}
            </button>
        );
    }

    return (
        <button
            disabled={startingAptId === apt.id}
            onClick={() => handleStart(apt)}
            className="flex cursor-pointer items-center gap-2 rounded-full bg-[#061445] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-[#061445]/10 transition-all hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
        >
            <Video className="h-3.5 w-3.5" />
            {startingAptId === apt.id
                ? t('meeting.starting')
                : t('meeting.start')}
        </button>
    );
}

function PupilDashboard({
    user,
    appointments = [],
    stats = {},
    recentFeedback = null,
    gamification = null,
    activePackages = [],
}: {
    user: any;
    appointments?: any[];
    stats?: any;
    recentFeedback?: any;
    gamification?: any;
    activePackages?: any[];
}) {
    const { t, locale } = useTranslation();
    const [paymentBooking, setPaymentBooking] = useState<any | null>(null);
    const [copiedCard, setCopiedCard] = useState(false);
    const [isConnectingTelegram, setIsConnectingTelegram] = useState(false);
    const [activeLevelUp, setActiveLevelUp] = useState<any | null>(
        gamification?.new_level_up || null
    );
    const [isXpStoreOpen, setIsXpStoreOpen] = useState(false);
    const [isCredentialOpen, setIsCredentialOpen] = useState(false);
    const [activeCompanionAptId, setActiveCompanionAptId] = useState<string | null>(null);
    const [externalPipWindow, setExternalPipWindow] = useState<Window | null>(null);
    const [companionMeetLink, setCompanionMeetLink] = useState<string | null>(null);
    const [companionMeetWindow, setCompanionMeetWindow] = useState<Window | null>(null);
    const [packsExpanded, setPacksExpanded] = useState(false);

    const handleAcknowledgeLevel = async (level: number) => {
        try {
            await axios.post('/gamification/acknowledge-level', { level });
            setActiveLevelUp(null);
        } catch {
            setActiveLevelUp(null);
        }
    };

    const handleConnectTelegram = async () => {
        setIsConnectingTelegram(true);
        try {
            const response = await fetch('/settings/telegram/deep-link', {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });
            const data = await response.json();
            if (data.deep_link) {
                window.open(data.deep_link, '_blank');
            } else {
                router.visit('/settings/profile#telegram');
            }
        } catch (error) {
            console.error('Failed to get Telegram deep link:', error);
            router.visit('/settings/profile#telegram');
        } finally {
            setIsConnectingTelegram(false);
        }
    };

    const handleCopyCardNumber = (cardNumber: string) => {
        navigator.clipboard.writeText(cardNumber);
        setCopiedCard(true);
        toast.success(t('payment.copied_toast') || 'Card number copied!');
        setTimeout(() => setCopiedCard(false), 2500);
    };

    useEffect(() => {
        if (!user) return;

        const channel = window.Echo.private(`pupil.${user.id}`);

        channel.listen('.booking.updated', (e: any) => {
            if (e?.appointment?.meeting_started) {
                toast.info(t('meeting.teacher_started', 'Your teacher has started the lesson! You can join now.'));
            }
            router.reload({ only: ['appointments'] });
        });
        channel.listen('.ConversationApproved', (e: any) => {
            toast.info(
                t('dashboard.booking_approved_toast', 'Your session has been approved!')
            );
            router.reload({ only: ['appointments'] });
        });

        // Background polling fallback every 4 seconds for upcoming or active sessions
        const pollTimer = setInterval(() => {
            const hasActiveOrUpcomingSession = appointments?.some((b: any) => {
                if (b.status !== 'confirmed') return false;
                if (b.meeting_started) return false;
                const startTime = new Date(b.start_at).getTime();
                const now = Date.now();
                return startTime - now < 15 * 60 * 1000 && now - startTime < 60 * 60 * 1000;
            });

            if (hasActiveOrUpcomingSession) {
                router.reload({ only: ['appointments'] });
            }
        }, 4000);

        return () => {
            clearInterval(pollTimer);
            channel.stopListening('.booking.updated');
            channel.stopListening('.ConversationApproved');
        };
    }, [user?.id, appointments]);

    const handleCancel = async (id: string) => {
        const reason = prompt(
            t('dashboard.cancel_reason_prompt') ||
                'Please enter the reason for cancellation (minimum 3 characters):',
        );
        if (reason === null) {
            return;
        }
        const trimmedReason = reason.trim();
        if (trimmedReason.length < 3) {
            toast.error(
                t('dashboard.cancel_reason_min_length') ||
                    'Cancellation reason must be at least 3 characters.',
            );
            return;
        }
        try {
            await axios.delete(`/bookings/${id}`, {
                data: { reason: trimmedReason },
            });
            toast.success(t('dashboard.cancel_success'));
            router.reload();
        } catch (error: any) {
            toast.error(
                error.response?.data?.message || t('dashboard.cancel_error'),
            );
        }
    };

    const handleJoin = async (apt: any) => {
        // Request Document Picture-in-Picture window immediately using direct user click gesture!
        const pipWin = await requestCompanionPiPWindow(() => {
            toast.info(
                t(
                    'companion.unsupported_browser_pip',
                    'Floating companion is optimized for Google Chrome and Edge. Your companion is active inside this tab.',
                ),
            );
        });
        if (pipWin) {
            setExternalPipWindow(pipWin);
        }
        setActiveCompanionAptId(apt.id);

        try {
            const response = await axios.post(
                `/pupil/appointments/${apt.id}/join`,
            );
            if (response.data.google_meet_link) {
                setCompanionMeetLink(response.data.google_meet_link);
                try {
                    const meetWin = openGoogleMeetSession(
                        response.data.google_meet_link,
                    );
                    if (meetWin) {
                        setCompanionMeetWindow(meetWin);
                    }
                } catch (e) {
                    // Handled inside the always-on-top companion window
                }
            }
        } catch (error: any) {
            if (pipWin) {
                pipWin.close();
                setExternalPipWindow(null);
            }
            setActiveCompanionAptId(null);
            setCompanionMeetWindow(null);
            toast.error(
                error.response?.data?.message || t('meeting.not_ready'),
            );
        }
    };

    const renderUpcomingSessions = (extraWrapperClass = '') => (
        <div
            className={`shadow-ambient rounded-2xl bg-white sm:rounded-3xl dark:border dark:border-white/10 dark:bg-card ${
                appointments.length > 0 ? 'p-5 md:p-8' : 'p-4 sm:p-5'
            } ${extraWrapperClass}`}
        >
            <h2
                className={`flex items-center space-x-2 font-bold tracking-tight text-[#1b1b1f] dark:text-white ${
                    appointments.length > 0
                        ? 'mb-5 text-lg'
                        : 'mb-3 text-base sm:text-lg'
                }`}
            >
                <span className="inline-block h-5 w-2.5 rounded-sm bg-[#061445] dark:bg-brand-yellow"></span>
                <span>{t('dashboard.upcoming_sessions')}</span>
            </h2>

            {appointments.length > 0 ? (
                <div className="flex flex-col gap-5">
                    {appointments.map((apt) => (
                        <div
                            key={apt.id}
                            className="group hover:shadow-ambient-md overflow-hidden rounded-3xl border border-[#c6c5d0]/35 bg-white shadow-sm transition-all duration-300 hover:border-[#061445]/20 dark:border-white/10 dark:bg-[#070e24] dark:hover:border-white/20"
                        >
                            <div className="flex flex-col justify-between gap-4 border-b border-[#c6c5d0]/35 p-6 sm:flex-row sm:items-center dark:border-white/10">
                                <div className="flex items-center gap-4">
                                    {apt.teacher ? (
                                        <Link
                                            href={`/profile/${apt.teacher.id}`}
                                            className="shrink-0"
                                        >
                                            <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-[#d0e4ff] text-[#061445] transition-transform group-hover:scale-105 dark:bg-brand-yellow/15 dark:text-brand-yellow">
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
                                                    <Mic className="h-6 w-6" />
                                                )}
                                            </div>
                                        </Link>
                                    ) : (
                                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#d0e4ff] text-[#061445] dark:bg-brand-yellow/15 dark:text-brand-yellow">
                                            <Mic className="h-6 w-6" />
                                        </div>
                                    )}
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h4 className="text-base font-bold text-[#1b1b1f] dark:text-white">
                                                {t(
                                                    'dashboard.speaking_practice',
                                                )}
                                            </h4>
                                            {apt.status === 'accepted' && (
                                                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-black tracking-wider text-amber-800 uppercase dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300">
                                                    {t('bookings.status_accepted')}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm font-medium text-[#45464f] dark:text-muted-foreground">
                                            {(() => {
                                                const textWithPlaceholder =
                                                    t(
                                                        'dashboard.with_teacher',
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
                                                            className="font-bold text-[#061445] dark:text-brand-yellow hover:underline"
                                                        >
                                                            {
                                                                apt
                                                                    .teacher
                                                                    .full_name
                                                            }
                                                        </Link>
                                                    ) : null;

                                                return (
                                                    <>
                                                        {parts[0]}
                                                        {teacherLink}
                                                        {parts[1] ||
                                                            ''}
                                                    </>
                                                );
                                            })()}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex flex-col sm:text-right">
                                    <span className="font-bold text-[#061445] dark:text-white">
                                        {new Date(
                                            apt.start_at,
                                        ).toLocaleDateString(locale, {
                                            month: 'long',
                                            day: 'numeric',
                                            year: 'numeric',
                                        })}
                                    </span>
                                    <span className="mt-0.5 text-xs font-semibold text-[#45464f] dark:text-slate-400">
                                        {new Date(
                                            apt.start_at,
                                        ).toLocaleTimeString(locale, {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                        })}{' '}
                                        -{' '}
                                        {new Date(
                                            apt.end_at,
                                        ).toLocaleTimeString(locale, {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                        })}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-center justify-end gap-3 bg-brand-lightblue/20 px-6 py-4 dark:bg-white/5">
                                {apt.status === 'accepted' ? (
                                    <>
                                        <span className="mr-auto text-xs font-bold text-amber-800 dark:text-amber-300">
                                            {t('dashboard.awaiting_payment_desc') ||
                                                'Awaiting payment & admin confirmation'}
                                        </span>
                                        <button
                                            onClick={() =>
                                                setPaymentBooking(apt)
                                            }
                                            className="flex animate-pulse cursor-pointer items-center gap-2 rounded-full bg-brand-button px-4 py-2.5 text-xs font-bold text-brand-brown shadow-md shadow-brand-button/20 transition-all hover:-translate-y-0.5 hover:bg-brand-button-hover dark:bg-brand-yellow dark:text-[#061445]"
                                        >
                                            💳{' '}
                                            {t('booking.pay_now') ||
                                                'Pay Now'}
                                        </button>
                                        <button
                                            onClick={() =>
                                                handleCancel(apt.id)
                                            }
                                            className="cursor-pointer rounded-full border border-destructive/20 px-4 py-2.5 text-xs font-bold text-destructive transition-all hover:bg-destructive hover:text-white"
                                        >
                                            {t('dashboard.cancel_button')}
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <button
                                            onClick={() =>
                                                handleCancel(apt.id)
                                            }
                                            className="cursor-pointer rounded-full border border-destructive/20 px-4 py-2.5 text-xs font-bold text-destructive transition-all hover:bg-destructive hover:text-white"
                                        >
                                            {t('dashboard.cancel_button')}
                                        </button>
                                        <PupilMeetingButton
                                            apt={apt}
                                            handleJoin={handleJoin}
                                        />
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex flex-col gap-3 rounded-2xl border border-[#E6E9F2]/80 bg-[#FAFBFD] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4 dark:border-white/10 dark:bg-[#070e24]">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#d0e4ff] text-xl shadow-inner dark:bg-white/10">
                            🎙️
                        </div>
                        <div className="min-w-0 space-y-0.5">
                            <h3 className="text-sm font-bold text-[#1b1b1f] sm:text-base dark:text-white">
                                {t('dashboard.no_upcoming')}
                            </h3>
                            <p className="line-clamp-2 text-xs leading-snug text-[#45464f] dark:text-slate-400">
                                {t('dashboard.no_upcoming_sub')}
                            </p>
                        </div>
                    </div>

                    <Link
                        href="/pupil/teachers"
                        className="shrink-0 rounded-full bg-[#061445] px-5 py-2 text-center text-xs font-bold text-white shadow-sm shadow-[#061445]/10 transition-all duration-150 hover:scale-[1.01] hover:bg-[#061445]/90 active:scale-[0.99] sm:text-sm dark:bg-brand-yellow dark:text-[#061445] dark:hover:bg-brand-yellow/90"
                    >
                        {t('dashboard.book_now')}
                    </Link>
                </div>
            )}
        </div>
    );
    return (
        <div className="flex h-full flex-1 flex-col gap-8 p-4 md:p-8">
            {/* Header / Welcome Back Banner */}
            <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl bg-brand-navy p-6 text-white shadow-xl shadow-brand-navy/10 md:p-8">
                <div className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/10 blur-2xl"></div>
                <div className="pointer-events-none absolute right-1/4 -bottom-10 h-32 w-32 rounded-full bg-brand-pale-blue/20 blur-xl"></div>

                <div className="z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
                    <div className="flex items-center space-x-4 md:space-x-6">
                        <div className="relative">
                            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/40 bg-white/20 text-3xl font-bold shadow-inner backdrop-blur-md md:h-20 md:w-20">
                                {user.avatar ? (
                                    <img
                                        src={user.avatar}
                                        className="h-full w-full object-cover"
                                        alt="avatar"
                                    />
                                ) : (
                                    <span>👤</span>
                                )}
                            </div>
                            <span className="absolute -right-1 -bottom-1 rounded-full border-2 border-brand-navy bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                                {gamification?.fluency ? (
                                    <span>{gamification.fluency.badge} L{gamification.fluency.level}</span>
                                ) : (
                                    t('dashboard.level', { level: 3 })
                                )}
                            </span>
                        </div>
                        <div>
                            {user.role !== 'admin' && (
                                <div className="mb-2">
                                    {gamification?.streak ? (
                                        <StreakFlameBadge streak={gamification.streak} />
                                    ) : (
                                        <div className="flex animate-pulse items-center space-x-1.5 rounded-full border border-orange-500/30 bg-orange-500/20 px-3 py-1 text-xs font-bold text-orange-200 shadow-sm">
                                            <span>
                                                {t('dashboard.streak', {
                                                    count:
                                                        (user.streak_count as number) ??
                                                        0,
                                                })}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}
                            <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
                                {t('dashboard.welcome_back', {
                                    name: user.full_name || user.name,
                                })}{' '}
                                👋
                            </h1>
                            <p className="mt-1 text-sm font-medium text-brand-yellow/80 opacity-90 md:text-base">
                                {t('dashboard.learning_journey_desc')}
                            </p>
                        </div>
                    </div>

                    <Link
                        href="/pupil/teachers"
                        className="group z-10 flex shrink-0 items-center justify-center space-x-2 rounded-full bg-white px-6 py-3.5 font-bold text-brand-navy shadow-md transition-all duration-200 hover:scale-[1.02] hover:bg-[#F7DE8B] hover:text-[#061445] hover:shadow-lg active:scale-[0.98]"
                    >
                        <Calendar className="h-4 w-4 transition-transform group-hover:rotate-12" />
                        <span>{t('dashboard.book_now')}</span>
                    </Link>
                </div>

                {/* Dynamic Fluency Level & XP Progress Banner */}
                {gamification?.fluency && (
                    <div className="z-10 mt-2 border-t border-white/15 pt-4">
                        <FluencyLevelBadge fluency={gamification.fluency} />
                    </div>
                )}
            </div>

            {/* Phone Number Reminder Banner */}
            <PhoneNumberReminderBanner user={user} />

            {/* Telegram Bot Connection Reminder */}
            {!user?.telegram_chat_id && (
                <div className="relative overflow-hidden rounded-3xl border border-sky-200/90 bg-gradient-to-r from-sky-50 via-white to-blue-50/60 p-5 shadow-sm transition-all duration-200 sm:p-6">
                    <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-sky-200/30 blur-2xl"></div>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2AABEE] text-white shadow-md shadow-sky-300/50">
                                <Send className="h-6 w-6" />
                            </div>
                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-bold text-gray-900">
                                        {t('dashboard.telegram_reminder_title')}
                                    </h3>
                                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-100/90 px-2.5 py-0.5 text-xs font-bold text-sky-800">
                                        <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse" />
                                        {t('dashboard.telegram_recommended_badge')}
                                    </span>
                                </div>
                                <p className="max-w-2xl text-xs leading-relaxed text-gray-600 sm:text-sm">
                                    {t('dashboard.telegram_reminder_desc')}
                                </p>
                            </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
                            <button
                                type="button"
                                onClick={handleConnectTelegram}
                                disabled={isConnectingTelegram}
                                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#2AABEE] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-400/20 transition-all hover:bg-[#229ED9] hover:shadow-lg active:scale-95 disabled:opacity-50 sm:text-sm"
                            >
                                {isConnectingTelegram ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Send className="h-4 w-4" />
                                )}
                                <span>{t('dashboard.connect_telegram_btn')}</span>
                                <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                            </button>
                            <Link
                                href="/settings/profile#telegram"
                                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-gray-200 bg-white px-3.5 py-2.5 text-xs font-bold text-gray-700 shadow-sm transition-all hover:bg-gray-50 active:scale-95 sm:text-sm"
                            >
                                <span>{t('dashboard.telegram_settings_btn')}</span>
                            </Link>
                        </div>
                    </div>
                </div>
            )}

            {/* Stats Cards Grid */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {/* Jami gapirish vaqti */}
                <div className="group shadow-ambient hover:shadow-ambient-md relative overflow-hidden rounded-3xl bg-white p-6 transition duration-200">
                    <div className="absolute top-0 left-0 h-full w-2 bg-emerald-500"></div>
                    <div className="flex items-start justify-between">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold tracking-wider text-[#45464f] uppercase">
                                {t('dashboard.speaking_sessions') ||
                                    'TOTAL SPEAKING SESSIONS'}
                            </p>
                            <div className="flex items-baseline space-x-2">
                                <span className="text-4xl font-extrabold tracking-tight text-[#1b1b1f]">
                                    {stats.speaking_sessions || 0}
                                </span>
                                <span className="text-sm font-semibold text-[#45464f]">
                                    {t('dashboard.sessions_unit') || 'sessions'}
                                </span>
                            </div>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-500 transition duration-200 group-hover:scale-110">
                            <Clock className="h-5 w-5" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-center space-x-1.5 text-xs font-medium text-emerald-600">
                        <TrendingUp className="h-3.5 w-3.5" />
                        <span>{t('dashboard.practice_perfect')}</span>
                    </div>
                </div>

                {/* Kelgusi darslar */}
                <div className="group shadow-ambient hover:shadow-ambient-md relative overflow-hidden rounded-3xl bg-white p-6 transition duration-200">
                    <div className="absolute top-0 left-0 h-full w-2 bg-[#061445]"></div>
                    <div className="flex items-start justify-between">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold tracking-wider text-[#45464f] uppercase">
                                {t('dashboard.upcoming_sessions')}
                            </p>
                            <div className="flex items-baseline space-x-2">
                                <span className="text-4xl font-extrabold tracking-tight text-[#1b1b1f]">
                                    {stats.upcoming_sessions || 0}
                                </span>
                                <span className="text-sm font-semibold text-[#45464f]">
                                    {t('dashboard.sessions_unit')}
                                </span>
                            </div>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#d0e4ff] text-[#061445] transition duration-200 group-hover:scale-110">
                            <Calendar className="h-5 w-5" />
                        </div>
                    </div>
                    <div className="mt-4 text-xs font-medium text-[#45464f]">
                        {t('dashboard.book_more')}
                    </div>
                </div>

                {/* O'rtacha baho */}
                <div className="group shadow-ambient hover:shadow-ambient-md relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-50/60 to-orange-50/40 p-6 transition duration-200">
                    <div className="absolute top-0 left-0 h-full w-2 bg-amber-500"></div>
                    <div className="flex items-start justify-between">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold tracking-wider text-amber-800/80 uppercase">
                                {t('dashboard.avg_rating')}
                            </p>
                            <div className="flex items-baseline space-x-1">
                                <span className="text-4xl font-extrabold tracking-tight text-amber-600">
                                    {stats.average_rating || '5.0'}
                                </span>
                                <span className="text-xl font-medium text-slate-400">
                                    /10
                                </span>
                            </div>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-white shadow-md shadow-amber-200 transition duration-200 group-hover:scale-110">
                            <Star className="h-5 w-5 fill-current text-white" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-center space-x-1.5 text-xs font-bold text-amber-700">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{t('dashboard.rating_desc')}</span>
                    </div>
                </div>
            </div>

            {/* Gamification & Upcoming Sessions Sections (Upcoming sessions placed above when appointments > 0) */}
            {(() => {
                const gamificationSection = gamification ? (
                    <div className="space-y-6">
                        {/* Stage 4: XP Store & Credential Actions Banner */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-indigo-50/90 via-purple-50/60 to-amber-50/70 p-5 border border-indigo-100/90 shadow-sm">
                            <div className="flex items-center gap-3">
                                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20">
                                    <Sparkles className="h-5 w-5" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-black text-slate-900">
                                            {gamification.xp_store?.available_xp?.toLocaleString() ?? 0} XP
                                        </span>
                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 border border-amber-300/40">
                                            {t('gamification.available_xp_label', 'Available XP')}
                                        </span>
                                    </div>
                                    <div className="text-xs text-slate-500 mt-0.5">
                                        {t('gamification.store_subtitle', 'Turn your practice XP into valuable rewards and lesson discounts')}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                                <button
                                    onClick={() => setIsXpStoreOpen(true)}
                                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition shadow-sm active:scale-95 cursor-pointer"
                                >
                                    <span>🛍️</span>
                                    <span>{t('gamification.open_store_btn', 'XP Rewards Store')}</span>
                                </button>

                                <button
                                    onClick={() => setIsCredentialOpen(true)}
                                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm active:scale-95 cursor-pointer"
                                >
                                    <Award className="h-4 w-4" />
                                    <span>{t('credential.view_public_btn', 'View Credential')}</span>
                                </button>
                            </div>
                        </div>

                        {gamification.momentum && (
                            <WeeklyMomentumRingCard momentum={gamification.momentum} />
                        )}
                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                            {gamification.daily_spark && (
                                <DailySpeakingSparkCard spark={gamification.daily_spark} />
                            )}
                            {gamification.leaderboard && (
                                <WeeklyLeaderboardCard leaderboard={gamification.leaderboard} />
                            )}
                        </div>
                        {gamification.passport && (
                            <SpeakingPassportCard passport={gamification.passport} />
                        )}
                        {gamification.badges && (
                            <MilestoneBadgesCard badges={gamification.badges} />
                        )}
                        {gamification.referrals && (
                            <ReferralCard referral={gamification.referrals} />
                        )}
                    </div>
                ) : null;

                const totalRemainingMinutes = activePackages.reduce(
                    (acc: number, p: any) => acc + (p.remaining_minutes || 0),
                    0,
                );
                const activePacksSection =
                    activePackages && activePackages.length > 0 ? (
                        <div className="shadow-ambient overflow-hidden rounded-2xl bg-white sm:rounded-3xl dark:border dark:border-white/10 dark:bg-card">
                            <button
                                type="button"
                                onClick={() =>
                                    setPacksExpanded((prev) => !prev)
                                }
                                aria-expanded={packsExpanded}
                                className="flex w-full cursor-pointer items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-emerald-50/40 sm:px-6 sm:py-5 dark:hover:bg-white/[0.03]"
                            >
                                <div className="min-w-0 flex-1">
                                    <h2 className="flex items-center space-x-2 text-base font-bold tracking-tight text-[#1b1b1f] sm:text-lg dark:text-white">
                                        <span className="inline-block h-5 w-2.5 shrink-0 rounded-sm bg-emerald-600"></span>
                                        <span>
                                            {t('packages.active_packs_title') ||
                                                'Active Conversation Packs'}
                                        </span>
                                    </h2>
                                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                        <p className="text-xs text-[#6B7394] dark:text-slate-400">
                                            {t('packages.total_available_balance') ||
                                                'Total Available Balance'}
                                            :{' '}
                                            <span className="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                                {formatDuration(
                                                    totalRemainingMinutes,
                                                    locale,
                                                )}
                                            </span>
                                        </p>
                                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums sm:hidden dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300">
                                            <Package className="h-3 w-3" />
                                            {t('packages.active_packs_count', {
                                                count: activePackages.length,
                                            }) ||
                                                `${activePackages.length} active packs`}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                    <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 tabular-nums sm:inline-flex dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300">
                                        <Package className="h-3.5 w-3.5" />
                                        {t('packages.active_packs_count', {
                                            count: activePackages.length,
                                        }) ||
                                            `${activePackages.length} active packs`}
                                    </span>
                                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-emerald-200/80 bg-emerald-50/70 text-emerald-700 transition-colors dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
                                        <ChevronDown
                                            className={`h-4 w-4 transition-transform duration-200 ${
                                                packsExpanded
                                                    ? 'rotate-180'
                                                    : ''
                                            }`}
                                        />
                                    </span>
                                </div>
                            </button>

                            {packsExpanded && (
                                <div className="max-h-[420px] overflow-y-auto border-t border-emerald-100/80 p-4 sm:px-6 sm:pb-6 dark:border-white/10">
                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                        {activePackages.map((pack: any) => {
                                            const teacher = pack.teacher;
                                            const teacherName =
                                                teacher?.full_name || 'Teacher';
                                            const packHoursTotal = Math.round(
                                                (pack.total_minutes || 0) / 60,
                                            );
                                            const packHoursLeft =
                                                formatDuration(
                                                    pack.remaining_minutes,
                                                    locale,
                                                );
                                            const percentLeft =
                                                pack.total_minutes > 0
                                                    ? Math.min(
                                                          100,
                                                          Math.max(
                                                              0,
                                                              Math.round(
                                                                  (pack.remaining_minutes /
                                                                      pack.total_minutes) *
                                                                      100,
                                                              ),
                                                          ),
                                                      )
                                                    : 0;

                                            return (
                                                <div
                                                    key={pack.id}
                                                    className="flex flex-col justify-between rounded-2xl border border-emerald-100 bg-[#FAFBFD] p-3.5 transition-all hover:border-emerald-300 hover:bg-white hover:shadow-md dark:border-white/10 dark:bg-[#070e24] dark:hover:border-emerald-500/30 dark:hover:bg-[#0a1638]"
                                                >
                                                    <div>
                                                        <div className="flex items-center gap-2.5">
                                                            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                                                {teacher?.avatar ? (
                                                                    <img
                                                                        src={
                                                                            teacher.avatar
                                                                        }
                                                                        alt={
                                                                            teacherName
                                                                        }
                                                                        className="h-full w-full object-cover"
                                                                    />
                                                                ) : (
                                                                    teacherName.charAt(
                                                                        0,
                                                                    )
                                                                )}
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <h4 className="truncate text-sm font-bold text-[#1E2A5A] dark:text-white">
                                                                    {
                                                                        teacherName
                                                                    }
                                                                </h4>
                                                                <p className="truncate text-xs font-medium text-[#6B7394] dark:text-slate-400">
                                                                    {
                                                                        pack.package_title
                                                                    }
                                                                </p>
                                                            </div>
                                                        </div>

                                                        <div className="mt-3 space-y-1.5">
                                                            <div className="flex items-center justify-between text-xs tabular-nums">
                                                                <span className="font-semibold text-emerald-900 dark:text-emerald-300">
                                                                    {t(
                                                                        'packages.pack_left',
                                                                        {
                                                                            time: packHoursLeft,
                                                                        },
                                                                    ) ||
                                                                        `${packHoursLeft} left`}
                                                                </span>
                                                                <span className="text-[11px] text-[#6B7394] dark:text-slate-400">
                                                                    {t(
                                                                        'packages.pack_of_total',
                                                                        {
                                                                            hours: packHoursTotal,
                                                                        },
                                                                    ) ||
                                                                        `of ${packHoursTotal}h total`}
                                                                </span>
                                                            </div>
                                                            <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950">
                                                                <div
                                                                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                                                    style={{
                                                                        width: `${percentLeft}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="mt-3 border-t border-emerald-50 pt-2.5 dark:border-white/10">
                                                        <Link
                                                            href={`/pupil/teachers/${pack.teacher_id}`}
                                                            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-all hover:bg-emerald-700 active:scale-[0.98]"
                                                        >
                                                            <span className="truncate">
                                                                {t(
                                                                    'packages.book_with_teacher',
                                                                    {
                                                                        name: teacherName,
                                                                    },
                                                                ) ||
                                                                    `Book with ${teacherName}`}
                                                            </span>
                                                            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                                                        </Link>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : null;

                return appointments.length > 0 ? (
                    <>
                        {activePacksSection}
                        {renderUpcomingSessions()}
                        {gamificationSection}
                    </>
                ) : (
                    <>
                        {activePacksSection}
                        {gamificationSection}
                        {renderUpcomingSessions()}
                    </>
                );
            })()}

            {/* Payment Modal (Pop-up on Dashboard) */}
            {paymentBooking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 text-left backdrop-blur-sm">
                    <div className="relative flex w-full max-w-lg animate-in flex-col rounded-3xl border border-border bg-white p-6 shadow-2xl duration-150 zoom-in-95">
                        <button
                            onClick={() => setPaymentBooking(null)}
                            className="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted"
                        >
                            <X className="h-4 w-4" />
                        </button>

                        <div className="flex items-center gap-3 border-b pb-4">
                            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-lightblue text-brand-brown">
                                <CreditCard className="h-5 w-5" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-foreground">
                                    {t('payment.modal_title') ||
                                        'Payment & Verification'}
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    {t('payment.modal_desc') ||
                                        'Transfer the session fee to the card below and send your receipt in Telegram.'}
                                </p>
                            </div>
                        </div>

                        {/* Styled Credit Card Component */}
                        <div className="relative mt-5 overflow-hidden rounded-3xl border border-brand-yellow/20 bg-gradient-to-br from-[#061445] via-[#1E2A5A] to-[#0D226B] p-6 text-white shadow-xl">
                            <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-brand-yellow/10 blur-2xl" />
                            <div className="pointer-events-none absolute -bottom-12 -left-12 h-40 w-40 rounded-full bg-brand-lightblue/10 blur-2xl" />

                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="flex h-7 w-10 items-center justify-center rounded-md border border-amber-200 bg-amber-300/80 shadow-inner">
                                        <div className="flex h-4 w-6 items-center justify-center border-y border-amber-500/50">
                                            <div className="h-2 w-2 rounded-full border border-amber-600/50" />
                                        </div>
                                    </div>
                                    <span className="text-[10px] font-bold tracking-widest text-brand-yellow uppercase">
                                        HUMO / UZCARD
                                    </span>
                                </div>
                                <span className="text-sm font-extrabold tracking-wider text-brand-yellow">
                                    Convo
                                    <span className="text-white">Mate</span>
                                </span>
                            </div>

                            <div className="mt-6">
                                <span className="mb-1 block text-[10px] font-semibold tracking-wider text-brand-lightblue/70 uppercase">
                                    {t('payment.card_number') || 'Card Number'}
                                </span>
                                <div className="flex items-center justify-between rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 backdrop-blur-md">
                                    <span className="font-mono text-lg font-black tracking-widest text-white">
                                        9860 1966 1940 4458
                                    </span>
                                    <button
                                        onClick={() =>
                                            handleCopyCardNumber(
                                                '9860196619404458',
                                            )
                                        }
                                        className="hover:bg-brand-yellow-hover flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand-yellow px-2.5 py-1 text-xs font-bold text-brand-brown shadow transition-all hover:scale-105"
                                    >
                                        {copiedCard ? (
                                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                                        ) : (
                                            <Copy className="h-3.5 w-3.5" />
                                        )}
                                        <span>
                                            {copiedCard
                                                ? t('payment.copied') || 'Copied'
                                                : t('payment.copy_card') ||
                                                  'Copy Card'}
                                        </span>
                                    </button>
                                </div>
                            </div>

                            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-2">
                                <div>
                                    <span className="block text-[9px] font-semibold tracking-wider text-brand-lightblue/70 uppercase">
                                        {t('payment.card_holder') ||
                                            'Card Holder'}
                                    </span>
                                    <span className="mt-0.5 block truncate text-xs font-bold text-white uppercase">
                                        Zarnigor Mirsaidova
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-[9px] font-semibold tracking-wider text-brand-lightblue/70 uppercase">
                                        {t('payment.pupil_id') || 'Pupil ID'}
                                    </span>
                                    <span className="mt-0.5 block font-mono text-xs font-black text-brand-yellow">
                                        {user.short_id ||
                                            user.id
                                                .substring(0, 8)
                                                .toUpperCase()}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4">
                            <div className="flex gap-3">
                                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                                <div className="space-y-1">
                                    <p className="text-xs leading-snug font-extrabold text-amber-900">
                                        {t('payment.warning_notice') ||
                                            'Must send proof with your Pupil ID to Telegram for verification!'}
                                    </p>
                                    <p className="text-[11px] font-medium text-amber-800">
                                        {t('payment.name_label') || 'Name:'}{' '}
                                        <strong className="font-bold">
                                            {user.full_name}
                                        </strong>{' '}
                                        | {t('payment.id_label') || 'ID:'}{' '}
                                        <strong className="font-mono font-bold text-amber-950">
                                            {user.short_id ||
                                                user.id
                                                    .substring(0, 8)
                                                    .toUpperCase()}
                                        </strong>
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="mt-5 flex flex-col gap-2.5">
                            <a
                                href="https://t.me/+Z9Gr0FnDDAFhOTky"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#24A1DE] py-3 text-xs font-bold text-white shadow-md transition-all hover:scale-[1.01] hover:bg-[#1D8AC0]"
                            >
                                <ExternalLink className="h-4 w-4" />
                                {t('payment.open_telegram') ||
                                    'Open Telegram Verification Group'}
                            </a>
                            <button
                                onClick={() => setPaymentBooking(null)}
                                className="cursor-pointer rounded-xl border py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted"
                            >
                                {t('bookings.close_btn') || 'Close'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Level-Up Celebration Ceremony Modal */}
            <LevelUpCelebrationModal
                levelUp={activeLevelUp}
                onAcknowledge={handleAcknowledgeLevel}
            />

            {/* Stage 4: XP Rewards Store Modal */}
            <XpStoreModal
                isOpen={isXpStoreOpen}
                onClose={() => setIsXpStoreOpen(false)}
                catalog={gamification?.xp_store}
            />

            {/* Stage 4: Verified Fluency Credential Modal */}
            <VerifiedFluencyCardModal
                isOpen={isCredentialOpen}
                onClose={() => setIsCredentialOpen(false)}
                credential={gamification?.credential}
            />

            {activeCompanionAptId && (
                <MeetingCompanion
                    appointmentId={activeCompanionAptId}
                    isOpen={!!activeCompanionAptId}
                    onClose={() => {
                        setActiveCompanionAptId(null);
                        setExternalPipWindow(null);
                        setCompanionMeetLink(null);
                        setCompanionMeetWindow(null);
                    }}
                    externalPipWindow={externalPipWindow}
                    initialMeetLink={companionMeetLink}
                    initialMeetWindow={companionMeetWindow}
                />
            )}
        </div>
    );
}

function TeacherDashboard({
    user,
    appointments = [],
    stats = {},
}: {
    user: any;
    appointments?: any[];
    stats?: any;
}) {
    const [startingAptId, setStartingAptId] = useState<string | null>(null);
    const [activeCompanionAptId, setActiveCompanionAptId] = useState<string | null>(null);
    const [externalPipWindow, setExternalPipWindow] = useState<Window | null>(null);
    const [companionMeetLink, setCompanionMeetLink] = useState<string | null>(null);
    const [companionMeetWindow, setCompanionMeetWindow] = useState<Window | null>(null);
    const { auth } = usePage<any>().props;
    const { t, locale } = useTranslation();
    const pendingCount = auth.pending_requests_count || 0;

    useEffect(() => {
        if (!user) return;

        const channel = window.Echo.private(`teacher.${user.id}`);

        channel.listen('.booking.updated', (e: any) => {
            router.reload();
        });
        channel.listen('.ConversationBooked', (e: any) => {
            toast.info(
                t('dashboard.new_booking_toast') ||
                    `A new session has been booked!`,
            );
            router.reload();
        });

        return () => {
            channel.stopListening('.booking.updated');
            channel.stopListening('.ConversationBooked');
        };
    }, [user.id]);

    const handleCancel = async (id: string) => {
        const reason = prompt(
            t('dashboard.cancel_reason_prompt') ||
                'Please enter the reason for cancellation (minimum 3 characters):',
        );
        if (reason === null) {
            return;
        }
        const trimmedReason = reason.trim();
        if (trimmedReason.length < 3) {
            toast.error(
                t('dashboard.cancel_reason_min_length') ||
                    'Cancellation reason must be at least 3 characters.',
            );
            return;
        }
        try {
            await axios.delete(`/bookings/${id}`, {
                data: { reason: trimmedReason },
            });
            toast.success(t('dashboard.cancel_conversation_success'));
            router.reload();
        } catch (error: any) {
            toast.error(
                error.response?.data?.message ||
                    t('dashboard.cancel_conversation_error'),
            );
        }
    };

    const handleStart = async (apt: any) => {
        // Request Document Picture-in-Picture window immediately using direct user click gesture!
        const pipWin = await requestCompanionPiPWindow(() => {
            toast.info(
                t(
                    'companion.unsupported_browser_pip',
                    'Floating companion is optimized for Google Chrome and Edge. Your companion is active inside this tab.',
                ),
            );
        });
        if (pipWin) {
            setExternalPipWindow(pipWin);
        }

        setStartingAptId(apt.id);
        setActiveCompanionAptId(apt.id);

        try {
            const response = await axios.post(
                `/teacher/appointments/${apt.id}/start`,
            );
            toast.success(t('dashboard.start_conversation_success'));
            if (response.data.google_meet_link) {
                setCompanionMeetLink(response.data.google_meet_link);
                try {
                    const meetWin = openGoogleMeetSession(
                        response.data.google_meet_link,
                    );
                    if (meetWin) {
                        setCompanionMeetWindow(meetWin);
                    }
                } catch (e) {
                    // Handled inside the always-on-top companion window
                }
            }
            router.reload({ only: ['appointments', 'stats'] });
        } catch (error: any) {
            if (pipWin) {
                pipWin.close();
                setExternalPipWindow(null);
            }
            setActiveCompanionAptId(null);
            setCompanionMeetWindow(null);
            if (error.response?.data?.requires_google_calendar) {
                toast.error(
                    error.response.data.message ||
                        'Google Calendar connection required to generate Google Meet links.',
                    {
                        action: {
                            label: t('dashboard.connect_google') || 'Connect Google',
                            onClick: () => {
                                window.location.href = '/auth/google?calendar=1';
                            },
                        },
                        duration: 10000,
                    },
                );
            } else {
                toast.error(
                    error.response?.data?.message ||
                        t('dashboard.start_conversation_error'),
                );
            }
        } finally {
            setStartingAptId(null);
        }
    };

    return (
        <div className="flex h-full flex-1 flex-col gap-8 p-4 md:p-8">
            {/* Header Banner */}
            <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl bg-brand-navy p-6 text-white shadow-xl shadow-brand-navy/10 md:p-8 lg:flex-row lg:items-center">
                <div className="pointer-events-none absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-white/10 blur-2xl"></div>
                <div className="pointer-events-none absolute -top-12 right-1/3 h-36 w-36 rounded-full bg-[#fae18e]/10 blur-xl"></div>

                <div className="z-10 flex items-center space-x-4 md:space-x-6">
                    <div className="relative">
                        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#fae18e] bg-white/10 text-2xl shadow-inner backdrop-blur-md md:h-20 md:w-20 md:text-3xl">
                            {user.avatar ? (
                                <img
                                    src={user.avatar}
                                    className="h-full w-full object-cover"
                                    alt="avatar"
                                />
                            ) : (
                                <span>👨‍🏫</span>
                            )}
                        </div>
                        <span className="absolute -right-1 -bottom-1 rounded-full bg-[#fae18e] px-2 py-0.5 text-[10px] font-bold text-[#061445] shadow-sm">
                            PRO
                        </span>
                    </div>
                    <div>
                        <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold tracking-wider text-white uppercase backdrop-blur-sm">
                            {t('dashboard.teacher_title')}
                        </span>
                        <h1 className="mt-2 text-2xl font-extrabold tracking-tight md:text-3xl">
                            {t('dashboard.welcome_back', {
                                name: user.full_name || user.name,
                            })}{' '}
                            🌟
                        </h1>
                        <p className="mt-1 text-sm font-medium text-brand-yellow/80 opacity-90 md:text-base">
                            {t('dashboard.teacher_subtitle')}
                        </p>
                    </div>
                </div>

                <div className="z-10 flex shrink-0 flex-wrap items-center gap-3">
                    <Link
                        href="/teacher/appointments"
                        className="relative flex items-center space-x-2 rounded-full border border-white/20 bg-white/10 px-5 py-3 font-semibold text-white backdrop-blur-sm transition-all duration-200 hover:bg-white/20 active:scale-[0.98]"
                    >
                        <Calendar className="h-4 w-4" />
                        <span>{t('nav.booking_requests')}</span>
                        {pendingCount > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 animate-pulse items-center justify-center rounded-full border border-white bg-rose-500 text-[10px] font-extrabold text-white shadow-sm">
                                {pendingCount}
                            </span>
                        )}
                    </Link>
                    <Link
                        href="/teacher/availability"
                        className="group flex items-center space-x-2 rounded-full bg-white px-5 py-3 font-bold text-[#061445] shadow-md transition-all duration-200 hover:scale-[1.02] hover:bg-brand-yellow/10 active:scale-[0.98]"
                    >
                        <Clock className="h-4 w-4 transition-transform group-hover:rotate-45" />
                        <span>{t('dashboard.manage_availability')}</span>
                    </Link>
                </div>
            </div>

            {/* Google Meet status warning */}
            <GoogleCalendarWarningBanner user={user} />

            {/* Phone Number Reminder Banner */}
            <PhoneNumberReminderBanner user={user} />

            {/* Stats grid */}
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {/* Bugungi darslar */}
                <div className="group shadow-ambient hover:shadow-ambient-md relative overflow-hidden rounded-3xl bg-white p-6 transition duration-200">
                    <div className="absolute top-0 left-0 h-full w-2 bg-[#061445]"></div>
                    <div className="flex items-start justify-between">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold tracking-wider text-[#45464f] uppercase">
                                {t('dashboard.sessions_today')}
                            </p>
                            <div className="flex items-baseline space-x-2">
                                <span className="text-4xl font-extrabold tracking-tight text-[#1b1b1f]">
                                    {stats.sessions_today || 0}
                                </span>
                                <span className="text-sm font-semibold text-[#45464f]">
                                    {t('dashboard.sessions_unit')}
                                </span>
                            </div>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#d0e4ff] text-[#061445] transition duration-200 group-hover:scale-110">
                            <Video className="h-5 w-5" />
                        </div>
                    </div>
                    <div className="mt-4 text-xs font-medium text-[#45464f]">
                        {t('dashboard.sessions_today_desc')}
                    </div>
                </div>

                {/* Yakunlangan darslar */}
                <div className="group shadow-ambient hover:shadow-ambient-md relative overflow-hidden rounded-3xl bg-white p-6 transition duration-200">
                    <div className="absolute top-0 left-0 h-full w-2 bg-sky-500"></div>
                    <div className="flex items-start justify-between">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold tracking-wider text-[#45464f] uppercase">
                                {t('dashboard.completed_conversations')}
                            </p>
                            <div className="flex items-baseline space-x-2">
                                <span className="text-4xl font-extrabold tracking-tight text-[#1b1b1f]">
                                    {stats.completed_conversations || 0}
                                </span>
                            </div>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-600 transition duration-200 group-hover:scale-110">
                            <CheckCircle2 className="h-5 w-5" />
                        </div>
                    </div>
                    <div className="mt-4 text-xs font-medium text-[#45464f]">
                        {t('dashboard.completed_conversations_desc')}
                    </div>
                </div>

                {/* Jami suhbat vaqti */}
                <div className="group shadow-ambient hover:shadow-ambient-md relative overflow-hidden rounded-3xl bg-white p-6 transition duration-200">
                    <div className="absolute top-0 left-0 h-full w-2 bg-indigo-500"></div>
                    <div className="flex items-start justify-between">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold tracking-wider text-[#45464f] uppercase">
                                {t('dashboard.speaking_time')}
                            </p>
                            <div className="flex items-baseline space-x-2">
                                <span className="text-4xl font-extrabold tracking-tight text-[#1b1b1f]">
                                    {formatSpeakingTime(stats.speaking_time_minutes ?? stats.speaking_time, locale)}
                                </span>
                            </div>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition duration-200 group-hover:scale-110">
                            <Clock className="h-5 w-5" />
                        </div>
                    </div>
                    <div className="mt-4 text-xs font-medium text-[#45464f]">
                        {t('dashboard.speaking_time_desc')}
                    </div>
                </div>

                {/* Jami o'quvchilar */}
                <div className="group shadow-ambient hover:shadow-ambient-md relative overflow-hidden rounded-3xl bg-white p-6 transition duration-200">
                    <div className="absolute top-0 left-0 h-full w-2 bg-emerald-500"></div>
                    <div className="flex items-start justify-between">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold tracking-wider text-[#45464f] uppercase">
                                {t('dashboard.total_pupils')}
                            </p>
                            <div className="flex items-baseline space-x-2">
                                <span className="text-4xl font-extrabold tracking-tight text-[#1b1b1f]">
                                    {stats.total_pupils || 0}
                                </span>
                                <span className="text-sm font-semibold text-[#45464f]">
                                    {t('dashboard.active_unit')}
                                </span>
                            </div>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-500 transition duration-200 group-hover:scale-110">
                            <Users className="h-5 w-5" />
                        </div>
                    </div>
                    <div className="mt-4 text-xs font-medium text-[#45464f]">
                        {t('dashboard.total_pupils_desc')}
                    </div>
                </div>

                {/* Sizning bahoingiz */}
                <div className="group shadow-ambient hover:shadow-ambient-md relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-50/60 to-orange-50/40 p-6 transition duration-200">
                    <div className="absolute top-0 left-0 h-full w-2 bg-amber-500"></div>
                    <div className="flex items-start justify-between">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold tracking-wider text-amber-800/80 uppercase">
                                {t('dashboard.your_rating')}
                            </p>
                            <div className="flex items-baseline space-x-1">
                                <span className="text-4xl font-extrabold tracking-tight text-amber-600">
                                    {stats.average_rating || '5.0'}
                                </span>
                                <span className="text-xl font-medium text-slate-400">
                                    /10
                                </span>
                            </div>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-white shadow-md shadow-amber-200 transition duration-200 group-hover:scale-110">
                            <Star className="h-5 w-5 fill-current text-white" />
                        </div>
                    </div>
                    <div className="mt-4 flex items-center space-x-1.5 text-xs font-bold text-amber-700">
                        <TrendingUp className="h-3.5 w-3.5" />
                        <span>{t('dashboard.your_rating_desc')}</span>
                    </div>
                </div>
            </div>

            {/* Schedule and feedback sections */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Schedule column */}
                <div className="shadow-ambient flex flex-col justify-between rounded-3xl bg-white p-6 md:p-8">
                    <div>
                        <h2 className="mb-6 flex items-center space-x-2 text-lg font-bold tracking-tight text-[#1b1b1f]">
                            <span className="inline-block h-5 w-2.5 rounded-sm bg-[#061445]"></span>
                            <span>{t('dashboard.todays_schedule')}</span>
                        </h2>

                        {appointments.length > 0 ? (
                            <div className="flex flex-col gap-4">
                                {appointments.map((apt) => {
                                    const start = new Date(apt.start_at);
                                    const end = new Date(apt.end_at);
                                    const durationMin = Math.round(
                                        (end.getTime() - start.getTime()) /
                                            60000,
                                    );

                                    return (
                                        <div
                                            key={apt.id}
                                            className="hover:shadow-ambient-md flex items-center gap-4 rounded-3xl border border-[#d0e4ff] bg-[#d0e4ff]/5 p-4 transition-all"
                                        >
                                            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#c6c5d0]/60 bg-white px-3 py-2.5 text-center shadow-sm">
                                                <span className="text-xs font-bold text-[#061445] uppercase">
                                                    {start.toLocaleTimeString(
                                                        locale,
                                                        {
                                                            hour: '2-digit',
                                                            minute: '2-digit',
                                                        },
                                                    )}
                                                </span>
                                                <span className="mt-0.5 text-[10px] font-semibold text-muted-foreground">
                                                    {formatDuration(durationMin, locale)}
                                                </span>
                                            </div>
                                            <div className="flex-1">
                                                <h4 className="text-sm font-bold text-[#1b1b1f]">
                                                    {t(
                                                        'dashboard.conversation_practice',
                                                    )}
                                                </h4>
                                                <p className="text-xs font-semibold text-[#45464f]">
                                                    {t('dashboard.with_pupil', {
                                                        name: '',
                                                    })}
                                                    {apt.pupil ? (
                                                        <Link
                                                            href={`/profile/${apt.pupil.id}`}
                                                            className="font-bold text-[#061445] hover:underline"
                                                        >
                                                            {
                                                                apt.pupil
                                                                    .full_name
                                                            }
                                                        </Link>
                                                    ) : (
                                                        'Pupil'
                                                    )}
                                                </p>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {apt.status === 'accepted' ? (
                                                    <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[10px] font-black tracking-wider text-amber-800 uppercase">
                                                        {t('sessions.awaiting_payment')}
                                                    </span>
                                                ) : (
                                                    <TeacherMeetingButton
                                                        apt={apt}
                                                        handleStart={
                                                            handleStart
                                                        }
                                                        startingAptId={
                                                            startingAptId
                                                        }
                                                    />
                                                )}
                                                <button
                                                    onClick={() =>
                                                        handleCancel(apt.id)
                                                    }
                                                    className="cursor-pointer rounded-full border border-destructive/20 px-3 py-2 text-xs font-bold text-destructive transition-all hover:bg-destructive hover:text-white"
                                                >
                                                    {t(
                                                        'dashboard.cancel_button',
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center space-y-4 px-4 py-10 text-center">
                                <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-brand-lightblue/30 bg-brand-lightblue/25 text-3xl text-brand-brown">
                                    🗓️
                                </div>
                                <div className="space-y-1">
                                    <h4 className="font-bold text-[#1b1b1f]">
                                        {t('dashboard.no_appointments_today')}
                                    </h4>
                                    <p className="mx-auto max-w-xs text-sm text-[#45464f]">
                                        {t(
                                            'dashboard.no_appointments_today_desc',
                                        )}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    <Link
                        href="/teacher/schedule"
                        className="mt-4 block w-full rounded-full border border-brand-lightblue bg-brand-lightblue/30 py-3 text-center font-semibold text-brand-brown transition duration-150 hover:bg-[#d0e4ff]/60"
                    >
                        {t('dashboard.view_calendar')}
                    </Link>
                </div>

                {/* Feedback column */}
                <div className="shadow-ambient flex flex-col justify-between rounded-3xl bg-white p-6 md:p-8">
                    <div>
                        <h2 className="mb-6 flex items-center space-x-2 text-lg font-bold tracking-tight text-[#1b1b1f]">
                            <span className="inline-block h-5 w-2.5 rounded-sm bg-emerald-500"></span>
                            <span>{t('dashboard.pending_feedback')}</span>
                        </h2>

                        <div className="flex flex-col items-center space-y-4 px-4 py-10 text-center">
                            <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-4xl text-emerald-500 shadow-inner">
                                <CheckCircle2 className="h-10 w-10 text-emerald-500" />
                                <div className="absolute -top-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-xs shadow-sm">
                                    🎉
                                </div>
                            </div>

                            <div className="space-y-1">
                                <h4 className="text-lg font-extrabold text-emerald-900">
                                    {t('dashboard.all_caught_up')}
                                </h4>
                                <p className="mx-auto max-w-xs text-sm font-medium text-emerald-700/70">
                                    {t('dashboard.all_caught_up_desc')}
                                </p>
                            </div>
                        </div>
                    </div>

                    <Link
                        href="/teacher/sessions"
                        className="mt-4 block w-full rounded-full bg-emerald-600 py-3 text-center font-bold text-white shadow-md shadow-emerald-100 transition duration-150 hover:bg-emerald-700"
                    >
                        {t('dashboard.check_history')}
                    </Link>
                </div>
            </div>

            {activeCompanionAptId && (
                <MeetingCompanion
                    appointmentId={activeCompanionAptId}
                    isOpen={!!activeCompanionAptId}
                    onClose={() => {
                        setActiveCompanionAptId(null);
                        setExternalPipWindow(null);
                        setCompanionMeetLink(null);
                        setCompanionMeetWindow(null);
                    }}
                    externalPipWindow={externalPipWindow}
                    initialMeetLink={companionMeetLink}
                    initialMeetWindow={companionMeetWindow}
                />
            )}
        </div>
    );
}

export default function Dashboard({
    appointments = [],
    stats = {},
    recentFeedback = null,
    gamification = null,
    activePackages = [],
}: {
    appointments?: any[];
    stats?: any;
    recentFeedback?: any;
    gamification?: any;
    activePackages?: any[];
}) {
    const { auth } = usePage<any>().props;
    const role = (auth.user?.role as string) || 'pupil';
    const { t } = useTranslation();

    return (
        <>
            <Head title={t('nav.dashboard')} />

            {role === 'teacher' ? (
                <TeacherDashboard
                    user={auth.user}
                    appointments={appointments}
                    stats={stats}
                />
            ) : (
                <PupilDashboard
                    user={auth.user}
                    appointments={appointments}
                    stats={stats}
                    recentFeedback={recentFeedback}
                    gamification={gamification}
                    activePackages={activePackages}
                />
            )}
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Dashboard', href: '/dashboard' }],
};
