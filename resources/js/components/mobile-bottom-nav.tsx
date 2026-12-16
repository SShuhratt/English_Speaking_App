import React, { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import {
    Bell,
    Building2,
    Calendar,
    CreditCard,
    GraduationCap,
    HelpCircle,
    LayoutDashboard,
    LayoutGrid,
    Menu,
    Mic,
    Users,
    Video,
    Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { useTranslation } from '@/hooks/use-translation';
import { useSidebar } from '@/components/ui/sidebar';

interface MobileNavEntry {
    title: string;
    href?: string;
    icon: LucideIcon;
    badge?: number;
    isMenu?: boolean;
}

export function MobileBottomNav() {
    const { auth } = usePage<any>().props;
    const { t } = useTranslation();
    const { isCurrentUrl } = useCurrentUrl();
    const { openMobile, setOpenMobile } = useSidebar();
    const [speakingLive, setSpeakingLive] = useState(false);

    useEffect(() => {
        if (typeof document === 'undefined') return;
        const sync = () => {
            setSpeakingLive(document.body.dataset.speakingLive === 'true');
        };
        sync();
        window.addEventListener('speaking-live-change', sync);
        return () => window.removeEventListener('speaking-live-change', sync);
    }, []);

    const role = (auth?.user?.role as string) || 'pupil';
    const pendingCount = auth?.pending_requests_count || 0;
    const pendingVerificationsCount = auth?.pending_verifications_count || 0;
    const unreadSupportCount = auth?.unread_support_count || 0;

    if (!auth?.user || openMobile || speakingLive) {
        return null;
    }

    let items: MobileNavEntry[];

    if (role === 'teacher') {
        items = [
            {
                title: t('nav.mobile_home') || 'Home',
                href: '/dashboard',
                icon: LayoutGrid,
            },
            {
                title: t('nav.mobile_requests') || 'Requests',
                href: '/teacher/appointments',
                icon: Bell,
                badge: pendingCount,
            },
            {
                title: t('nav.mobile_schedule') || 'Schedule',
                href: '/teacher/schedule',
                icon: Calendar,
            },
            {
                title: t('nav.mobile_sessions') || 'Sessions',
                href: '/teacher/sessions',
                icon: Video,
            },
            {
                title: t('nav.mobile_menu') || 'Menu',
                icon: Menu,
                badge: unreadSupportCount,
                isMenu: true,
            },
        ];
    } else if (role === 'admin') {
        items = [
            {
                title: t('nav.mobile_overview') || 'Overview',
                href: '/admin/overview',
                icon: LayoutDashboard,
            },
            {
                title: t('nav.mobile_payments') || 'Payments',
                href: '/admin/dashboard',
                icon: CreditCard,
                badge: pendingVerificationsCount,
            },
            {
                title: t('nav.mobile_teachers') || 'Teachers',
                href: '/admin/teachers',
                icon: GraduationCap,
            },
            {
                title: t('nav.mobile_partners') || 'Partners',
                href: '/admin/partners',
                icon: Building2,
            },
            {
                title: t('nav.mobile_menu') || 'Menu',
                icon: Menu,
                badge: unreadSupportCount,
                isMenu: true,
            },
        ];
    } else if (role === 'partner') {
        items = [
            {
                title: t('nav.mobile_overview') || 'Overview',
                href: '/partner/dashboard',
                icon: LayoutDashboard,
            },
            {
                title: t('nav.mobile_students') || 'Students',
                href: '/partner/students',
                icon: Users,
            },
            {
                title: t('nav.mobile_payouts') || 'Payouts',
                href: '/partner/payouts',
                icon: Wallet,
            },
            {
                title: t('nav.mobile_support') || 'Support',
                href: '/support',
                icon: HelpCircle,
                badge: unreadSupportCount,
            },
            {
                title: t('nav.mobile_menu') || 'Menu',
                icon: Menu,
                isMenu: true,
            },
        ];
    } else {
        items = [
            {
                title: t('nav.mobile_home') || 'Home',
                href: '/dashboard',
                icon: LayoutGrid,
            },
            {
                title: t('nav.mobile_speaking') || 'Speaking',
                href: '/speaking',
                icon: Mic,
            },
            {
                title: t('nav.mobile_teachers') || 'Teachers',
                href: '/pupil/teachers',
                icon: Users,
            },
            {
                title: t('nav.mobile_bookings') || 'Bookings',
                href: '/pupil/bookings',
                icon: Calendar,
            },
            {
                title: t('nav.mobile_menu') || 'Menu',
                icon: Menu,
                badge: unreadSupportCount,
                isMenu: true,
            },
        ];
    }

    return (
        <nav
            aria-label="Mobile Bottom Navigation"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#091334] pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(6,20,69,0.28)] md:hidden"
        >
            <div className="grid h-16 w-full grid-cols-5">
                {items.map((item) => {
                    const Icon = item.icon;
                    const active = item.href ? isCurrentUrl(item.href) : false;

                    if (item.isMenu) {
                        return (
                            <button
                                key="mobile-nav-menu"
                                type="button"
                                onClick={() => setOpenMobile(true)}
                                className="relative flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-1 text-slate-300/90 transition-all duration-150 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#F7DE8B]"
                            >
                                <span className="relative inline-flex items-center justify-center">
                                    <Icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
                                    {item.badge && item.badge > 0 ? (
                                        <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                                            {item.badge > 99 ? '99+' : item.badge}
                                        </span>
                                    ) : null}
                                </span>
                                <span className="max-w-full truncate text-[11px] leading-none font-semibold">
                                    {item.title}
                                </span>
                            </button>
                        );
                    }

                    return (
                        <Link
                            key={item.href}
                            href={item.href!}
                            prefetch
                            aria-current={active ? 'page' : undefined}
                            className={`relative flex min-w-0 flex-col items-center justify-center gap-1 px-1 transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#F7DE8B] ${
                                active
                                    ? 'text-[#F7DE8B]'
                                    : 'text-slate-300/90 hover:text-white'
                            }`}
                        >
                            {active && (
                                <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-[#F7DE8B]" />
                            )}
                            <span className="relative inline-flex items-center justify-center">
                                <Icon
                                    className="h-[22px] w-[22px]"
                                    strokeWidth={active ? 2.3 : 1.9}
                                />
                                {item.badge && item.badge > 0 ? (
                                    <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                                        {item.badge > 99 ? '99+' : item.badge}
                                    </span>
                                ) : null}
                            </span>
                            <span
                                className={`max-w-full truncate text-[11px] leading-none ${
                                    active ? 'font-bold' : 'font-semibold'
                                }`}
                            >
                                {item.title}
                            </span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}

