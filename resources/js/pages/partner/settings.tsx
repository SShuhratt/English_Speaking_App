import { FormEvent, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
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
    Copy,
    Globe,
    KeyRound,
    Palette,
    RefreshCw,
    Save,
    Send,
    Users,
    Webhook,
} from 'lucide-react';
import { toast } from 'sonner';
import {
    rotateApiKey,
    rotateWebhookSecret,
    sendTestWebhook,
    updateSettings,
} from '@/actions/App/Http/Controllers/PartnerPortalController';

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
        webhook_url?: string | null;
        has_webhook_secret?: boolean;
        api_key_prefix?: string | null;
        has_api_key?: boolean;
        api_base_url?: string;
    };
}

export default function PartnerSettings({ organization }: Props) {
    const pageProps = usePage<any>().props;
    const generatedCredentials = pageProps?.generated_crm_credentials as
        | {
              api_key?: string;
              webhook_secret?: string;
          }
        | null
        | undefined;

    const [matchmakingScope, setMatchmakingScope] = useState<'center_only' | 'global'>(
        organization.matchmaking_scope || 'center_only',
    );
    const [allowSelfRegistration, setAllowSelfRegistration] = useState<boolean>(
        organization.allow_self_registration,
    );
    const [webhookUrl, setWebhookUrl] = useState(organization.webhook_url || '');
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
    const [rotatingKey, setRotatingKey] = useState(false);
    const [rotatingSecret, setRotatingSecret] = useState(false);
    const [sendingTestWebhook, setSendingTestWebhook] = useState(false);

    const copyValue = (value: string, label: string) => {
        navigator.clipboard?.writeText(value);
        toast.success(`${label} copied.`);
    };

    const handleRotateApiKey = () => {
        setRotatingKey(true);
        router.post(
            rotateApiKey.url(),
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('New CRM API key generated.'),
                onError: () => toast.error('Could not rotate CRM API key.'),
                onFinish: () => setRotatingKey(false),
            },
        );
    };

    const handleRotateWebhookSecret = () => {
        setRotatingSecret(true);
        router.post(
            rotateWebhookSecret.url(),
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('New webhook signing secret generated.'),
                onError: () => toast.error('Could not rotate webhook secret.'),
                onFinish: () => setRotatingSecret(false),
            },
        );
    };

    const handleSendTestWebhook = () => {
        setSendingTestWebhook(true);
        router.post(
            sendTestWebhook.url(),
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Signed test webhook queued.'),
                onError: (errors) =>
                    toast.error(errors.webhook_url || 'Could not queue test webhook.'),
                onFinish: () => setSendingTestWebhook(false),
            },
        );
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);

        router.put(
            updateSettings.url(),
            {
                matchmaking_scope: matchmakingScope,
                allow_self_registration: allowSelfRegistration,
                webhook_url: webhookUrl.trim() || null,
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
        <>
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

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Webhook className="h-4 w-4 text-orange-500" />
                                CRM Integration & Outbound Webhooks
                            </CardTitle>
                            <CardDescription>
                                Connect Modme, EduCRM, AmoCRM, Bitrix24, or your custom LMS using SSO launch links and HMAC-signed session webhooks.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-1.5">
                                <Label htmlFor="webhook_url">Webhook Receiver URL (POST)</Label>
                                <div className="flex flex-col gap-2 sm:flex-row">
                                    <Input
                                        id="webhook_url"
                                        type="url"
                                        value={webhookUrl}
                                        onChange={(e) => setWebhookUrl(e.target.value)}
                                        placeholder="https://crm.yourcenter.uz/webhooks/convomate"
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={sendingTestWebhook || !organization.webhook_url}
                                        onClick={handleSendTestWebhook}
                                        className="shrink-0"
                                    >
                                        <Send className="mr-1.5 h-4 w-4" />
                                        {sendingTestWebhook ? 'Sending...' : 'Send Test Event'}
                                    </Button>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Save Portal Settings after changing the URL. Events signed with{' '}
                                    <code>X-ConvoMate-Signature: sha256=...</code>.
                                </p>
                            </div>

                            {generatedCredentials?.api_key && (
                                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                                    <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                                        New CRM API Key (copy now — shown once)
                                    </p>
                                    <div className="mt-2 flex items-center gap-2">
                                        <code className="min-w-0 flex-1 truncate rounded bg-background px-2.5 py-1.5 text-xs">
                                            {generatedCredentials.api_key}
                                        </code>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                copyValue(generatedCredentials.api_key!, 'CRM API key')
                                            }
                                        >
                                            <Copy className="mr-1 h-3.5 w-3.5" />
                                            Copy
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {generatedCredentials?.webhook_secret && (
                                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                                    <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                                        New Webhook Signing Secret (copy now — shown once)
                                    </p>
                                    <div className="mt-2 flex items-center gap-2">
                                        <code className="min-w-0 flex-1 truncate rounded bg-background px-2.5 py-1.5 text-xs">
                                            {generatedCredentials.webhook_secret}
                                        </code>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                copyValue(
                                                    generatedCredentials.webhook_secret!,
                                                    'Webhook secret',
                                                )
                                            }
                                        >
                                            <Copy className="mr-1 h-3.5 w-3.5" />
                                            Copy
                                        </Button>
                                    </div>
                                </div>
                            )}

                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                                    <div className="min-w-0">
                                        <p className="flex items-center gap-1.5 text-sm font-medium">
                                            <KeyRound className="h-3.5 w-3.5 text-orange-500" />
                                            CRM API Key
                                        </p>
                                        <p className="truncate text-xs text-muted-foreground">
                                            {organization.has_api_key
                                                ? organization.api_key_prefix || 'Active (hashed)'
                                                : 'Not generated yet'}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={rotatingKey}
                                        onClick={handleRotateApiKey}
                                    >
                                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                                        {organization.has_api_key ? 'Rotate' : 'Generate'}
                                    </Button>
                                </div>

                                <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium">Webhook Signing Secret</p>
                                        <p className="truncate text-xs text-muted-foreground">
                                            {organization.has_webhook_secret
                                                ? 'Configured (HMAC-SHA256)'
                                                : 'Not configured yet'}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={rotatingSecret}
                                        onClick={handleRotateWebhookSecret}
                                    >
                                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                                        {organization.has_webhook_secret ? 'Rotate' : 'Generate'}
                                    </Button>
                                </div>
                            </div>

                            {organization.api_base_url && (
                                <div className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                                    <p className="font-semibold text-foreground">
                                        Endpoints (header: <code>X-Partner-Api-Key</code>)
                                    </p>
                                    <ul className="mt-1 space-y-0.5 font-mono">
                                        <li>POST {organization.api_base_url}/sso-launch</li>
                                        <li>POST {organization.api_base_url}/users/sync</li>
                                        <li>DELETE {organization.api_base_url}/users/&#123;externalId&#125;</li>
                                    </ul>
                                </div>
                            )}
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
        </>
    );
}

