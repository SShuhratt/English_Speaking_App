import { router, usePage } from '@inertiajs/react';
import { Building2 } from 'lucide-react';
import React, { useState } from 'react';
import { toast } from 'sonner';
import LearningCenterField, {
    type LearningCenterChoice,
    type LearningCenterOption,
} from '@/components/settings/LearningCenterField';
import { Button } from '@/components/ui/button';

export default function LearningCenterOnboardingModal() {
    const { auth, onboardingLearningCenters = [] } = usePage<{
        auth?: {
            user?: {
                role?: string;
                needs_learning_center_selection?: boolean;
                is_learning_center_locked?: boolean;
                learning_center_status?: string | null;
            } | null;
        };
        onboardingLearningCenters?: LearningCenterOption[];
    }>().props;

    const user = auth?.user;
    const isRequired = Boolean(user?.needs_learning_center_selection);

    const [choice, setChoice] = useState<LearningCenterChoice>('');
    const [centerId, setCenterId] = useState('');
    const [otherName, setOtherName] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    if (!isRequired || !user) {
        return null;
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setErrors({});

        if (!choice) {
            setErrors({ learning_center_choice: 'Please select an option to continue.' });
            return;
        }
        if (choice === 'partner' && !centerId) {
            setErrors({ learning_center_id: 'Please choose your learning center from the list.' });
            return;
        }
        if (choice === 'other' && otherName.trim().length < 2) {
            setErrors({ other_learning_center_name: 'Please enter the name of your learning center.' });
            return;
        }

        setSubmitting(true);
        router.post(
            '/settings/learning-center',
            {
                learning_center_choice: choice,
                learning_center_id: choice === 'partner' ? centerId : null,
                other_learning_center_name: choice === 'other' ? otherName.trim() : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Learning center information saved.');
                },
                onError: (errs: Record<string, string>) => {
                    setErrors(errs);
                },
                onFinish: () => {
                    setSubmitting(false);
                },
            }
        );
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lc-onboarding-title"
        >
            <div className="w-full max-w-lg rounded-2xl border border-[#D0E4FF] bg-white p-6 shadow-2xl">
                <div className="mb-4 flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D0E4FF]/50 text-[#061445]">
                        <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                        <h2
                            id="lc-onboarding-title"
                            className="text-lg font-bold text-[#061445]"
                        >
                            Complete Your Learning Center Details
                        </h2>
                        <p className="mt-0.5 text-sm text-[#44617E]">
                            {user.role === 'teacher'
                                ? 'Please tell us which learning center you currently work/teach at (or select No) to continue.'
                                : 'Please tell us which learning center you currently attend/are enrolled at (or select No) to continue.'}
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <LearningCenterField
                        role={user.role || 'pupil'}
                        centers={onboardingLearningCenters}
                        choice={choice}
                        centerId={centerId}
                        otherName={otherName}
                        status={user.learning_center_status}
                        onChoiceChange={setChoice}
                        onCenterIdChange={setCenterId}
                        onOtherNameChange={setOtherName}
                        errors={errors}
                    />

                    <Button
                        type="submit"
                        disabled={submitting || !choice}
                        className="w-full rounded-xl bg-[#061445] py-2.5 text-sm font-bold text-white hover:bg-[#061445]/90"
                    >
                        {submitting ? 'Saving...' : 'Save & Continue'}
                    </Button>
                </form>
            </div>
        </div>
    );
}

