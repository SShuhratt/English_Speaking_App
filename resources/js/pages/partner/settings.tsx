import { FormEvent, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import AppLayout from '@/layouts/app-layout';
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
import { Building2, Globe, Palette, Save, Users } from 'lucide-react';
import { toast } from 'sonner';
import { updateSettings } from '@/actions/App/Http/Controllers/PartnerPortalController';

interface Props {
    organization: {
        id: string;
        name: string;
        slug?: string | null;
        custom_domain?: string | null;
        portal_enabled: boolean;
        billing_mode: 'student_pay' | 'b2b_saas';
        matchmaking_scope: 'center_only' | 'global';
        allow_self_registration: boolean;
        branding: {
            display_name?: string | null;
            logo_url?: string | null;
            primary_color?: string | null;
            accent_color?: string | null;
            welcome_headline?: string | null;
            support_telegram?: string | null;
        };
        partner_code: string;
    };
}

export default function PartnerSettings({ organization }: Props) {
    const [matchmakingScope, setMatchmakingScope] = useState<'center_only' | 'global'>(
        organization.matchmaking_scope || 'center_only',
    );
    const [allowSelfRegistration, setAllowSelfRegistration] = useState<boolean>(
        organization.allow_self_registration,
    );
    const [displayName, setDisplayName] = useState(
        organization.branding?.display_name || organization.name,
    );
    const [logoUrl, setLogoUrl] = useState(organization.branding?.logo_url || '');
    const [primaryColor, setPrimaryColor] = useState(
        organization.branding?.primary_color || '#F97316',
    );
    const [accentColor, setAccentColor] = useState(
        organization.branding?.accent_color || '#061445',
    );
    const [welcomeHeadline, setWelcomeHeadline] = useState(
        organization.branding?.welcome_headline || '',
    );
    const [supportTelegram, setSupportTelegram] = useState(
        organization.branding?.support_telegram || '',
    );
    const [saving, setSaving] = useState(false);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);

        router.put(
            updateSettings.url(),
            {
                matchmaking_scope: matchmakingScope,
                allow_self_registration: allowSelfRegistration,
                branding: {
                    display_name: displayName.trim() || null,
                    logo_url: logoUrl.trim() || null,
                    primary_color: primaryColor.trim() || null,
                    accent_color: accentColor.trim() || null,
                    welcome_headline: welcomeHeadline.trim() || null,
                    support_telegram: supportTelegram.trim() || null,
                },
            },
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Center portal settings saved.'),
                onError: () => toast.error('Please review your portal settings and try again.'),
                onFinish: () => setSaving(false),
            },
        );
    };

    const portalHost =
        organization.custom_domain ||
        (organization.slug ? `${organization.slug}.convomate.uz` : null);

    return (
        <AppLayout>
            <Head title={`Portal Settings — ${organization.name}`} />

            <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Portal Settings & Branding
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Configure your center&apos;s white-label identity and student speaking pool.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Badge variant={organization.portal_enabled ? 'default' : 'secondary'}>
                            {organization.portal_enabled ? 'Portal Active' : 'Portal Inactive'}
                        </Badge>
                        <Badge variant="outline">
                            {organization.billing_mode === 'b2b_saas' ? 'B2B SaaS' : 'Student Pay'}
                        </Badge>
                    </div>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Building2 className="h-4 w-4 text-orange-500" />
                            Portal Address & Billing Mode
                        </CardTitle>
                        <CardDescription>
                            Subdomain, custom domain, and billing plan are provisioned by ConvoMate platform administrators.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border p-3">
                            <p className="text-xs text-muted-foreground">Portal URL</p>
                            <p className="mt-1 font-medium">
                                {portalHost ? `https://${portalHost}` : 'Not assigned yet'}
                            </p>
                        </div>
                        <div className="rounded-lg border p-3">
                            <p className="text-xs text-muted-foreground">Billing Model</p>
                            <p className="mt-1 font-medium">
                                {organization.billing_mode === 'b2b_saas'
                                    ? 'B2B SaaS — Lessons included for your students'
                                    : 'Student Pay — Standard checkout + 5% partner commission'}
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Users className="h-4 w-4 text-orange-500" />
                                Speaking Matchmaking & Access
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-2">
                                <Label>Peer-to-Peer Speaking Pool</Label>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    <button
                                        type="button"
                                        onClick={() => setMatchmakingScope('center_only')}
                                        className={`rounded-lg border p-3 text-left transition ${
                                            matchmakingScope === 'center_only'
                                                ? 'border-orange-500 bg-orange-500/5'
                                                : 'border-border hover:bg-muted/40'
                                        }`}
                                    >
                                        <p className="text-sm font-semibold">Center Students Only</p>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            Match students strictly with peers from your own learning center.
                                        </p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setMatchmakingScope('global')}
                                        className={`rounded-lg border p-3 text-left transition ${
                                            matchmakingScope === 'global'
                                                ? 'border-orange-500 bg-orange-500/5'
                                                : 'border-border hover:bg-muted/40'
                                        }`}
                                    >
                                        <p className="flex items-center gap-1.5 text-sm font-semibold">
                                            <Globe className="h-3.5 w-3.5" />
                                            Global ConvoMate Pool
                                        </p>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            Allow faster matching across all ConvoMate learners.
                                        </p>
                                    </button>
                                </div>
                            </div>

                            {organization.billing_mode !== 'b2b_saas' && (
                                <label className="flex items-center gap-3 rounded-lg border p-3">
                                    <input
                                        type="checkbox"
                                        checked={allowSelfRegistration}
                                        onChange={(e) => setAllowSelfRegistration(e.target.checked)}
                                        className="h-4 w-4 rounded border-input"
                                    />
                                    <span className="text-sm">
                                        Allow open student self-registration on this center portal
                                    </span>
                                </label>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Palette className="h-4 w-4 text-orange-500" />
                                White-Label Branding
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-1.5">
                                <Label htmlFor="display_name">Display Name</Label>
                                <Input
                                    id="display_name"
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="logo_url">Logo URL</Label>
                                <Input
                                    id="logo_url"
                                    value={logoUrl}
                                    onChange={(e) => setLogoUrl(e.target.value)}
                                    placeholder="https://..."
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="primary_color">Primary Color</Label>
                                <Input
                                    id="primary_color"
                                    value={primaryColor}
                                    onChange={(e) => setPrimaryColor(e.target.value)}
                                    placeholder="#F97316"
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="accent_color">Accent Color</Label>
                                <Input
                                    id="accent_color"
                                    value={accentColor}
                                    onChange={(e) => setAccentColor(e.target.value)}
                                    placeholder="#061445"
                                />
                            </div>
                            <div className="grid gap-1.5 sm:col-span-2">
                                <Label htmlFor="welcome_headline">Welcome Headline</Label>
                                <Input
                                    id="welcome_headline"
                                    value={welcomeHeadline}
                                    onChange={(e) => setWelcomeHeadline(e.target.value)}
                                    placeholder="Practice speaking with your center's teachers every day."
                                />
                            </div>
                            <div className="grid gap-1.5 sm:col-span-2">
                                <Label htmlFor="support_telegram">Support Telegram Handle</Label>
                                <Input
                                    id="support_telegram"
                                    value={supportTelegram}
                                    onChange={(e) => setSupportTelegram(e.target.value)}
                                    placeholder="@yourcenter_support"
                                />
                            </div>
                        </CardContent>
                    </Card>

                    <div className="flex justify-end">
                        <Button type="submit" disabled={saving}>
                            <Save className="mr-1.5 h-4 w-4" />
                            {saving ? 'Saving...' : 'Save Portal Settings'}
                        </Button>
                    </div>
                </form>
            </div>
        </AppLayout>
    );
}

