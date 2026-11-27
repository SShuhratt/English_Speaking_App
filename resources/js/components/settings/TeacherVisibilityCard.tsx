import { useState } from 'react';
import { router } from '@inertiajs/react';
import { Globe, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { updateVisibilityScope } from '@/actions/App/Http/Controllers/TeacherGroupSessionController';

interface Props {
    initialScope?: 'public' | 'center_only' | string;
}

export default function TeacherVisibilityCard({ initialScope = 'public' }: Props) {
    const [scope, setScope] = useState<'public' | 'center_only'>(
        initialScope === 'center_only' ? 'center_only' : 'public',
    );
    const [saving, setSaving] = useState(false);

    const handleChange = (nextScope: 'public' | 'center_only') => {
        if (nextScope === scope || saving) return;
        const previous = scope;
        setScope(nextScope);
        setSaving(true);

        router.post(
            updateVisibilityScope.url(),
            { visibility_scope: nextScope },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        nextScope === 'center_only'
                            ? 'Profile set to Learning Center Only.'
                            : 'Profile is now visible on ConvoMate & your Learning Center.',
                    );
                },
                onError: () => {
                    setScope(previous);
                    toast.error('Could not update marketplace visibility.');
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <div className="rounded-2xl border border-brand-pale-blue/30 bg-[#FAFBFD] p-5 dark:border-white/10 dark:bg-white/5">
            <div className="mb-3">
                <h4 className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                    Marketplace Visibility
                </h4>
                <p className="mt-0.5 text-xs text-[#6B7394] dark:text-gray-400">
                    Choose whether students on the main ConvoMate marketplace can discover you, or restrict your profile strictly to your learning center portal.
                </p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleChange('public')}
                    className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                        scope === 'public'
                            ? 'border-orange-500 bg-orange-500/10'
                            : 'border-[#E6E9F2] bg-white hover:bg-muted/40 dark:border-white/10 dark:bg-card'
                    }`}
                >
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1E2A5A] dark:text-white">
                        <Globe className="h-4 w-4 text-orange-500" />
                        Public (Default)
                    </div>
                    <p className="mt-1 text-xs text-[#6B7394] dark:text-gray-400">
                        Visible on both convomate.uz and any learning center you belong to.
                    </p>
                </button>
                <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleChange('center_only')}
                    className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                        scope === 'center_only'
                            ? 'border-orange-500 bg-orange-500/10'
                            : 'border-[#E6E9F2] bg-white hover:bg-muted/40 dark:border-white/10 dark:bg-card'
                    }`}
                >
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1E2A5A] dark:text-white">
                        <Lock className="h-4 w-4 text-orange-500" />
                        Learning Center Only
                    </div>
                    <p className="mt-1 text-xs text-[#6B7394] dark:text-gray-400">
                        Hidden from public ConvoMate search; visible only inside your learning center portal.
                    </p>
                </button>
            </div>
        </div>
    );
}

