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
    KeyRound,
    Mail,
    Plus,
    ShieldCheck,
    Trash2,
    User,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '@/hooks/use-translation';
import {
    destroy as destroyAdmin,
    store as storeAdmin,
} from '@/actions/App/Http/Controllers/AdminManagementController';

interface AdminUserItem {
    id: string;
    full_name: string;
    email: string;
    created_at?: string | null;
    is_super_admin: boolean;
}

interface Props {
    admins: AdminUserItem[];
    superAdminEmail: string;
}

const formatDate = (iso?: string | null): string => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

export default function AdminAccountsPage({ admins, superAdminEmail }: Props) {
    const { t, locale } = useTranslation();
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleCreateAdmin = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setErrors({});

        router.post(
            storeAdmin.url(),
            {
                full_name: fullName.trim() || null,
                email: email.trim(),
                password,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(t('admins.toast_created'));
                    setFullName('');
                    setEmail('');
                    setPassword('');
                },
                onError: (err) => {
                    setErrors(err);
                    const first = Object.values(err)[0];
                    if (first) toast.error(first);
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const handleDeleteAdmin = (admin: AdminUserItem) => {
        if (admin.is_super_admin) {
            toast.error(t('admins.toast_super_protected'));
            return;
        }
        if (
            typeof window !== 'undefined' &&
            !window.confirm(t('admins.confirm_remove', { email: admin.email }))
        ) {
            return;
        }

        setDeletingId(admin.id);
        router.delete(destroyAdmin.url(admin.id), {
            preserveScroll: true,
            onSuccess: () => toast.success(t('admins.toast_removed', { email: admin.email })),
            onError: (err) => {
                const first = Object.values(err)[0];
                toast.error(first || t('admins.toast_remove_failed'));
            },
            onFinish: () => setDeletingId(null),
        });
    };

    const formatLocalizedDate = (iso?: string | null): string => {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '—';
        const loc = locale === 'uz' ? 'uz-UZ' : locale === 'ru' ? 'ru-RU' : 'en-GB';
        return d.toLocaleDateString(loc, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    };

    return (
        <>
            <Head title={t('admins.page_title')} />

            <div className="mx-auto w-full min-w-0 max-w-5xl space-y-6 p-4 md:p-8">
                <div className="relative overflow-hidden rounded-2xl bg-brand-navy p-6 text-white shadow-lg shadow-brand-navy/10 md:p-8">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10">
                                <ShieldCheck className="h-6 w-6 text-amber-300" />
                            </div>
                            <div className="min-w-0">
                                <h1 className="text-xl font-bold tracking-tight md:text-2xl">
                                    {t('admins.heading')}
                                </h1>
                                <p className="text-sm text-white/75">
                                    {t('admins.subtitle', { email: superAdminEmail })}
                                </p>
                            </div>
                        </div>
                        <Badge className="w-fit bg-white/15 font-semibold text-white tabular-nums hover:bg-white/20">
                            {admins.length === 1
                                ? t('admins.count_singular', { count: admins.length })
                                : t('admins.count_plural', { count: admins.length })}
                        </Badge>
                    </div>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg">
                            <Plus className="h-4 w-4 text-primary" />
                            {t('admins.add_title')}
                        </CardTitle>
                        <CardDescription>
                            {t('admins.add_desc')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleCreateAdmin} className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="admin-full-name" className="flex items-center gap-1.5 text-xs font-medium">
                                    <User className="h-3.5 w-3.5 text-muted-foreground" />
                                    {t('admins.full_name')}
                                </Label>
                                <Input
                                    id="admin-full-name"
                                    type="text"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    placeholder={t('admins.full_name_placeholder')}
                                    disabled={submitting}
                                />
                                {errors.full_name && (
                                    <p className="text-xs text-destructive">{errors.full_name}</p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="admin-email" className="flex items-center gap-1.5 text-xs font-medium">
                                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                                    {t('admins.email')}
                                </Label>
                                <Input
                                    id="admin-email"
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder={t('admins.email_placeholder')}
                                    disabled={submitting}
                                />
                                {errors.email && (
                                    <p className="text-xs text-destructive">{errors.email}</p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="admin-password" className="flex items-center gap-1.5 text-xs font-medium">
                                    <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                                    {t('admins.password')}
                                </Label>
                                <Input
                                    id="admin-password"
                                    type="password"
                                    required
                                    minLength={8}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder={t('admins.password_placeholder')}
                                    disabled={submitting}
                                />
                                {errors.password && (
                                    <p className="text-xs text-destructive">{errors.password}</p>
                                )}
                            </div>

                            <div className="flex items-center justify-end md:col-span-3">
                                <Button type="submit" disabled={submitting} className="gap-1.5">
                                    <Plus className="h-4 w-4" />
                                    {submitting ? t('admins.btn_creating') : t('admins.btn_create')}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                <Card className="overflow-hidden">
                    <CardHeader>
                        <CardTitle className="text-lg">{t('admins.list_title')}</CardTitle>
                        <CardDescription>
                            {t('admins.list_desc')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        {admins.length === 0 ? (
                            <div className="p-8 text-center text-sm text-muted-foreground">
                                {t('admins.empty')}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse text-sm">
                                    <thead>
                                        <tr className="border-y bg-muted/40 text-left text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                            <th className="px-4 py-3 whitespace-nowrap">{t('admins.col_name')}</th>
                                            <th className="px-4 py-3 whitespace-nowrap">{t('admins.col_email')}</th>
                                            <th className="px-4 py-3 whitespace-nowrap">{t('admins.col_role')}</th>
                                            <th className="px-4 py-3 whitespace-nowrap">{t('admins.col_created')}</th>
                                            <th className="px-4 py-3 text-right whitespace-nowrap">{t('admins.col_action')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {admins.map((admin) => (
                                            <tr key={admin.id} className="transition-colors hover:bg-muted/30">
                                                <td className="px-4 py-3 font-medium whitespace-nowrap">
                                                    {admin.full_name}
                                                </td>
                                                <td className="px-4 py-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                                                    {admin.email}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    {admin.is_super_admin ? (
                                                        <Badge className="gap-1 bg-brand-navy text-white dark:bg-amber-400 dark:text-slate-950">
                                                            <ShieldCheck className="h-3 w-3" />
                                                            {t('admins.role_super')}
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="secondary">{t('admins.role_admin')}</Badge>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                                    {formatLocalizedDate(admin.created_at) || formatDate(admin.created_at)}
                                                </td>
                                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                                    {admin.is_super_admin ? (
                                                        <span className="text-xs text-muted-foreground">{t('admins.protected')}</span>
                                                    ) : (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            disabled={deletingId === admin.id}
                                                            onClick={() => handleDeleteAdmin(admin)}
                                                            className="h-8 gap-1 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                            {deletingId === admin.id ? t('admins.btn_removing') : t('admins.btn_remove')}
                                                        </Button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </>
    );
}

AdminAccountsPage.layout = {
    breadcrumbs: [
        { title: 'Overview', href: '/admin/overview' },
        { title: 'Admin Accounts', href: '/admin/admins' },
    ],
};

