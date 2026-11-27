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
import {
    Copy,
    Globe,
    GraduationCap,
    KeyRound,
    Lock,
    Plus,
    Trash2,
    UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import {
    attachTeacher,
    detachTeacher,
    storeInviteCode,
    toggleInviteCode,
} from '@/actions/App/Http/Controllers/PartnerPortalController';

interface CenterTeacherItem {
    id: string;
    teacher_id: string;
    status: string;
    created_at?: string | null;
    full_name?: string | null;
    email?: string | null;
    avatar?: string | null;
    is_verified: boolean;
    price: number;
    speaking_band?: number | null;
    visibility_scope: 'public' | 'center_only' | string;
}

interface InviteCodeItem {
    id: string;
    code: string;
    role: 'pupil' | 'teacher';
    max_uses?: number | null;
    used_count: number;
    expires_at?: string | null;
    is_active: boolean;
    created_at: string;
}

interface Props {
    organization: {
        id: string;
        name: string;
        slug?: string | null;
        custom_domain?: string | null;
        portal_enabled: boolean;
        billing_mode: 'student_pay' | 'b2b_saas';
        allow_self_registration: boolean;
        partner_code: string;
    };
    teachers: CenterTeacherItem[];
    inviteCodes: InviteCodeItem[];
    staffRole?: string | null;
}

export default function PartnerTeachers({
    organization,
    teachers,
    inviteCodes,
}: Props) {
    const [teacherEmail, setTeacherEmail] = useState('');
    const [attachingTeacher, setAttachingTeacher] = useState(false);

    const [inviteRole, setInviteRole] = useState<'pupil' | 'teacher'>('pupil');
    const [customCode, setCustomCode] = useState('');
    const [maxUses, setMaxUses] = useState('');
    const [creatingInvite, setCreatingInvite] = useState(false);

    const handleAttachTeacher = (e: FormEvent) => {
        e.preventDefault();
        if (!teacherEmail.trim()) return;
        setAttachingTeacher(true);
        router.post(
            attachTeacher.url(),
            { email: teacherEmail.trim() },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setTeacherEmail('');
                    toast.success('Teacher added to your learning center.');
                },
                onError: (errors) => {
                    toast.error(errors.email || 'Could not add teacher.');
                },
                onFinish: () => setAttachingTeacher(false),
            },
        );
    };

    const handleDetachTeacher = (teacherId: string, fullName?: string | null) => {
        router.delete(detachTeacher.url({ teacher: teacherId }), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(`${fullName || 'Teacher'} removed from your center.`);
            },
        });
    };

    const handleCreateInvite = (e: FormEvent) => {
        e.preventDefault();
        setCreatingInvite(true);
        router.post(
            storeInviteCode.url(),
            {
                role: inviteRole,
                code: customCode.trim() || null,
                max_uses: maxUses ? Number(maxUses) : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCustomCode('');
                    setMaxUses('');
                    toast.success('Invite code created.');
                },
                onError: (errors) => {
                    toast.error(errors.code || 'Could not create invite code.');
                },
                onFinish: () => setCreatingInvite(false),
            },
        );
    };

    const handleToggleInvite = (inviteId: string) => {
        router.patch(
            toggleInviteCode.url({ inviteCode: inviteId }),
            {},
            {
                preserveScroll: true,
            },
        );
    };

    const copyText = (text: string, label: string) => {
        navigator.clipboard?.writeText(text);
        toast.success(`${label} copied.`);
    };

    return (
        <AppLayout>
            <Head title={`Teachers & Invites — ${organization.name}`} />

            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Teachers & Invite Codes
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Manage which teachers appear on {organization.name}&apos;s portal and issue invite codes for students or staff.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Badge variant={organization.billing_mode === 'b2b_saas' ? 'default' : 'secondary'}>
                            {organization.billing_mode === 'b2b_saas'
                                ? 'B2B SaaS (Included Lessons)'
                                : 'Student Pay'}
                        </Badge>
                        {organization.slug && organization.portal_enabled && (
                            <Badge variant="outline">
                                {organization.custom_domain || `${organization.slug}.convomate.uz`}
                            </Badge>
                        )}
                    </div>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <GraduationCap className="h-5 w-5 text-orange-500" />
                                Center Teachers ({teachers.length})
                            </CardTitle>
                            <CardDescription>
                                Attach registered ConvoMate teachers to your center portal. Teachers stay public by default unless they switch to private in their own settings.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <form onSubmit={handleAttachTeacher} className="flex gap-2">
                                <Input
                                    type="email"
                                    required
                                    value={teacherEmail}
                                    onChange={(e) => setTeacherEmail(e.target.value)}
                                    placeholder="teacher@example.com"
                                />
                                <Button type="submit" disabled={attachingTeacher}>
                                    <UserPlus className="mr-1.5 h-4 w-4" />
                                    Add
                                </Button>
                            </form>

                            {teachers.length === 0 ? (
                                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                                    No teachers attached yet. Add a teacher by email or generate a teacher invite code.
                                </div>
                            ) : (
                                <div className="divide-y rounded-lg border">
                                    {teachers.map((item) => (
                                        <div
                                            key={item.id}
                                            className="flex items-center justify-between gap-3 p-3"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <p className="truncate font-medium">
                                                        {item.full_name || 'Unnamed Teacher'}
                                                    </p>
                                                    <Badge
                                                        variant="outline"
                                                        className="gap-1 text-[11px]"
                                                    >
                                                        {item.visibility_scope === 'center_only' ? (
                                                            <>
                                                                <Lock className="h-3 w-3" />
                                                                Center Only
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Globe className="h-3 w-3" />
                                                                Public
                                                            </>
                                                        )}
                                                    </Badge>
                                                </div>
                                                <p className="truncate text-xs text-muted-foreground">
                                                    {item.email} · {item.price.toLocaleString()} UZS/hr
                                                </p>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={() =>
                                                    handleDetachTeacher(item.teacher_id, item.full_name)
                                                }
                                                aria-label="Remove teacher"
                                            >
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <KeyRound className="h-5 w-5 text-orange-500" />
                                Portal Invite Codes ({inviteCodes.length})
                            </CardTitle>
                            <CardDescription>
                                {organization.allow_self_registration
                                    ? 'Optional invite codes to onboard specific cohorts or teachers into your portal.'
                                    : 'Required for new signups on your B2B SaaS portal.'}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <form onSubmit={handleCreateInvite} className="grid gap-3 rounded-lg border bg-muted/20 p-3">
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="grid gap-1">
                                        <Label htmlFor="invite-role" className="text-xs">
                                            Role
                                        </Label>
                                        <select
                                            id="invite-role"
                                            value={inviteRole}
                                            onChange={(e) =>
                                                setInviteRole(e.target.value as 'pupil' | 'teacher')
                                            }
                                            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                                        >
                                            <option value="pupil">Student</option>
                                            <option value="teacher">Teacher</option>
                                        </select>
                                    </div>
                                    <div className="grid gap-1">
                                        <Label htmlFor="invite-max-uses" className="text-xs">
                                            Max Uses (Optional)
                                        </Label>
                                        <Input
                                            id="invite-max-uses"
                                            type="number"
                                            min={1}
                                            value={maxUses}
                                            onChange={(e) => setMaxUses(e.target.value)}
                                            placeholder="Unlimited"
                                        />
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <Input
                                        value={customCode}
                                        onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                                        placeholder="Custom code (or leave blank to auto-generate)"
                                        className="uppercase"
                                    />
                                    <Button type="submit" disabled={creatingInvite}>
                                        <Plus className="mr-1.5 h-4 w-4" />
                                        Create
                                    </Button>
                                </div>
                            </form>

                            {inviteCodes.length === 0 ? (
                                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                                    No invite codes created yet.
                                </div>
                            ) : (
                                <div className="divide-y rounded-lg border">
                                    {inviteCodes.map((invite) => (
                                        <div
                                            key={invite.id}
                                            className="flex items-center justify-between gap-3 p-3"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <code className="rounded bg-muted px-2 py-0.5 text-sm font-semibold">
                                                        {invite.code}
                                                    </code>
                                                    <Badge variant="outline" className="capitalize">
                                                        {invite.role === 'pupil' ? 'Student' : 'Teacher'}
                                                    </Badge>
                                                    <Badge variant={invite.is_active ? 'default' : 'secondary'}>
                                                        {invite.is_active ? 'Active' : 'Paused'}
                                                    </Badge>
                                                </div>
                                                <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                                                    Used {invite.used_count}
                                                    {invite.max_uses ? ` / ${invite.max_uses}` : ' (unlimited)'}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => copyText(invite.code, 'Invite code')}
                                                    aria-label="Copy invite code"
                                                >
                                                    <Copy className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleToggleInvite(invite.id)}
                                                >
                                                    {invite.is_active ? 'Pause' : 'Enable'}
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AppLayout>
    );
}

