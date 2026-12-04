import { useEffect } from 'react';
import { Link, usePage, router } from '@inertiajs/react';
import {
    BookOpen,
    Calendar,
    Clock,
    LayoutGrid,
    MessageSquare,
    Users,
    Video,
    Bell,
    Mic,
    CreditCard,
    HelpCircle,
    GraduationCap,
    UserCheck,
    LayoutDashboard,
    ShieldAlert,
    Building2,
    Sparkles,
    Ticket,
    Wallet,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import { useTranslation } from '@/hooks/use-translation';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
} from '@/components/ui/sidebar';
import type { NavItem } from '@/types';

export function AppSidebar() {
    const { auth, integrations } = usePage<any>().props;
    const { t } = useTranslation();
    const role = (auth.user?.role as string) || 'pupil';
    const pendingCount = auth.pending_requests_count || 0;
    const pendingVerificationsCount = auth.pending_verifications_count || 0;
    const unreadSupportCount = auth.unread_support_count || 0;

    useEffect(() => {
        if (!auth.user || auth.user.role !== 'teacher' || typeof window === 'undefined' || !window.Echo) return;
        const channel = window.Echo.private(`teacher.${auth.user.id}`);
        const handleUpdate = () => {
            router.reload({ only: ['auth'] });
        };
        channel.listen('.booking.updated', handleUpdate);
        channel.listen('.ConversationBooked', handleUpdate);
        return () => {
            channel.stopListening('.booking.updated', handleUpdate);
            channel.stopListening('.ConversationBooked', handleUpdate);
        };
    }, [auth.user?.id, auth.user?.role]);

    const baseItems: NavItem[] = [
        {
            title: t('nav.dashboard'),
            href:
                role === 'admin'
                    ? '/admin/dashboard'
                    : role === 'partner'
                      ? '/partner/dashboard'
                      : '/dashboard',
            icon: LayoutGrid,
        },
    ];

    let mainNavItems: NavItem[] = [];

    if (role === 'teacher') {
        mainNavItems = [
            ...baseItems,
            {
                title: t('nav.booking_requests'),
                href: '/teacher/appointments',
                icon: Bell,
                badge: pendingCount,
            },
            {
                title: t('nav.my_schedule'),
                href: '/teacher/schedule',
                icon: Calendar,
            },
            {
                title: t('nav.availability'),
                href: '/teacher/availability',
                icon: Clock,
            },
            {
                title: t('nav.my_sessions'),
                href: '/teacher/sessions',
                icon: Video,
            },
            {
                title: t('nav.group_sessions', 'Group Sessions'),
                href: '/teacher/sessions?tab=groups',
                icon: Users,
            },
            {
                title: t('nav.pupil_feedback'),
                href: '/teacher/feedback',
                icon: MessageSquare,
            },
            {
                title: t('nav.teachers_directory') || 'Teachers Directory',
                href: '/teacher/teachers',
                icon: GraduationCap,
            },
            {
                title: t('support.title'),
                href: '/support',
                icon: HelpCircle,
                badge: unreadSupportCount,
            },
        ];
    } else if (role === 'admin') {
        mainNavItems = [
            {
                title: t('nav.overview', 'Overview'),
                href: '/admin/overview',
                icon: LayoutDashboard,
            },
            {
                title: t('nav.payment_confirmations'),
                href: '/admin/dashboard',
                icon: CreditCard,
                badge: pendingVerificationsCount,
            },
            {
                title: t('nav.teachers'),
                href: '/admin/teachers',
                icon: GraduationCap,
            },
            {
                title: t('nav.pupils'),
                href: '/admin/pupils',
                icon: Users,
            },
            {
                title: 'Violation Reports',
                href: '/admin/off-platform-reports',
                icon: ShieldAlert,
            },
            {
                title: 'Partner Centers',
                href: '/admin/partners',
                icon: Building2,
            },
            {
                title: 'Promo Codes',
                href: '/admin/promo-codes',
                icon: Ticket,
            },
            {
                title: t('support.title'),
                href: '/admin/support',
                icon: HelpCircle,
                badge: unreadSupportCount,
            },
        ];
    } else if (role === 'partner') {
        mainNavItems = [
            {
                title: 'Partner Overview',
                href: '/partner/dashboard',
                icon: LayoutDashboard,
            },
            {
                title: 'Attributed Students',
                href: '/partner/students',
                icon: Users,
            },
            {
                title: 'Teachers & Invites',
                href: '/partner/teachers',
                icon: GraduationCap,
            },
            {
                title: 'Portal Settings',
                href: '/partner/settings',
                icon: Building2,
            },
            {
                title: 'Vouchers & Passes',
                href: '/partner/codes',
                icon: Ticket,
            },
            {
                title: 'Commissions & Payouts',
                href: '/partner/payouts',
                icon: Wallet,
            },
            {
                title: t('support.title'),
                href: '/support',
                icon: HelpCircle,
                badge: unreadSupportCount,
            },
        ];
    } else {
        // Default to pupil
        mainNavItems = [
            ...baseItems,
            {
                title: t('nav.start_speaking'),
                href: '/speaking',
                icon: Mic,
            },
            {
                title: t('nav.find_teachers'),
                href: '/pupil/teachers',
                icon: Users,
            },
            {
                title: t('nav.my_bookings'),
                href: '/pupil/bookings',
                icon: Calendar,
            },
            {
                title: t('nav.past_sessions'),
                href: '/pupil/sessions',
                icon: Video,
            },
            {
                title: t('nav.my_progress'),
                href: '/pupil/progress',
                icon: BookOpen,
            },
            ...(integrations?.writing_mentor_enabled
                ? [
                      {
                          title: 'WritingMentor AI',
                          href: '/integrations/writing-mentor/launch',
                          icon: Sparkles,
                      },
                  ]
                : []),
            {
                title: t('support.title'),
                href: '/support',
                icon: HelpCircle,
                badge: unreadSupportCount,
            },
        ];
    }

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader className="p-3 group-data-[collapsible=icon]:p-1 group-data-[collapsible=icon]:py-3">
                <Link
                    href={role === 'admin' ? '/admin/dashboard' : '/dashboard'}
                    prefetch
                    className="flex items-center"
                >
                    <AppLogo variant="white" size="md" />
                </Link>
            </SidebarHeader>

            <SidebarContent>
                <NavMain items={mainNavItems} />
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
