import { Building2, CheckCircle2, Clock, Lock } from 'lucide-react';
import React from 'react';
import InputError from '@/components/input-error';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface LearningCenterOption {
    id: string;
    name: string;
    partner_code?: string;
}

export type LearningCenterChoice = '' | 'partner' | 'other' | 'none';

interface LearningCenterFieldProps {
    role: 'teacher' | 'pupil' | string;
    centers: LearningCenterOption[];
    choice: LearningCenterChoice;
    centerId: string;
    otherName: string;
    status?: string | null;
    verifiedCenterName?: string | null;
    locked?: boolean;
    onChoiceChange: (choice: LearningCenterChoice) => void;
    onCenterIdChange: (id: string) => void;
    onOtherNameChange: (name: string) => void;
    errors?: {
        learning_center_choice?: string;
        learning_center_id?: string;
        other_learning_center_name?: string;
    };
}

export default function LearningCenterField({
    role,
    centers,
    choice,
    centerId,
    otherName,
    status,
    verifiedCenterName,
    locked = false,
    onChoiceChange,
    onCenterIdChange,
    onOtherNameChange,
    errors,
}: LearningCenterFieldProps) {
    const isTeacher = role === 'teacher';
    const heading = isTeacher
        ? 'Currently working / teaching learning center'
        : 'Currently attending / enrolled learning center';

    const noneLabel = isTeacher
        ? 'No — I do not currently work/teach at a learning center'
        : 'No — I do not currently attend a learning center';

    if (locked) {
        return (
            <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#061445]">
                        <Building2 className="h-4 w-4 text-emerald-700" />
                        <span>{heading}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified &amp; Locked
                    </span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#061445]">
                    <Lock className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{verifiedCenterName || 'Verified Partner Center'}</span>
                </div>
                <p className="text-xs text-emerald-900/75">
                    Your learning center affiliation has been verified by an administrator and cannot be modified directly. Contact support if your affiliation changes.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-3 rounded-2xl border border-[#D0E4FF] bg-[#F8FBFF] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="flex items-center gap-2 text-sm font-semibold text-[#061445]">
                    <Building2 className="h-4 w-4 text-[#44617E]" />
                    <span>
                        {heading} <span className="text-red-500">*</span>
                    </span>
                </Label>
                {status === 'self_reported' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        <Clock className="h-3.5 w-3.5" />
                        Pending admin verification
                    </span>
                )}
            </div>

            {/* Hidden fields for native Inertia <Form> serialization */}
            <input type="hidden" name="learning_center_choice" value={choice} />
            <input
                type="hidden"
                name="learning_center_id"
                value={choice === 'partner' ? centerId : ''}
            />
            <input
                type="hidden"
                name="other_learning_center_name"
                value={choice === 'other' ? otherName : ''}
            />

            <div className="grid gap-2">
                {/* Option 1: Registered Partner Center */}
                <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition-colors ${
                        choice === 'partner'
                            ? 'border-[#061445] bg-white shadow-xs'
                            : 'border-[#D0E4FF] bg-white/70 hover:bg-white'
                    }`}
                >
                    <input
                        type="radio"
                        name="_lc_choice_radio"
                        checked={choice === 'partner'}
                        onChange={() => onChoiceChange('partner')}
                        className="mt-0.5 h-4 w-4 accent-[#061445]"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                        <span className="block font-semibold text-[#061445]">
                            Yes — select a registered learning center
                        </span>
                        {choice === 'partner' && (
                            <div className="space-y-1.5">
                                <select
                                    value={centerId}
                                    onChange={(e) => onCenterIdChange(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-[#D0E4FF] bg-white px-3 py-2 text-sm text-[#061445] focus:border-[#061445] focus:outline-none"
                                >
                                    <option value="">Select learning center...</option>
                                    {centers.map((center) => (
                                        <option key={center.id} value={center.id}>
                                            {center.name}
                                        </option>
                                    ))}
                                </select>
                                {centers.length === 0 && (
                                    <p className="text-xs text-muted-foreground">
                                        No registered partner centers listed yet — choose &quot;Other&quot; below to type its name.
                                    </p>
                                )}
                                <InputError message={errors?.learning_center_id} />
                            </div>
                        )}
                    </div>
                </label>

                {/* Option 2: Other (Unpartnered) Center */}
                <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition-colors ${
                        choice === 'other'
                            ? 'border-[#061445] bg-white shadow-xs'
                            : 'border-[#D0E4FF] bg-white/70 hover:bg-white'
                    }`}
                >
                    <input
                        type="radio"
                        name="_lc_choice_radio"
                        checked={choice === 'other'}
                        onChange={() => {
                            onChoiceChange('other');
                            onCenterIdChange('');
                        }}
                        className="mt-0.5 h-4 w-4 accent-[#061445]"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                        <span className="block font-semibold text-[#061445]">
                            Other learning center (not listed)
                        </span>
                        {choice === 'other' && (
                            <div className="space-y-1.5">
                                <Input
                                    type="text"
                                    value={otherName}
                                    onChange={(e) => onOtherNameChange(e.target.value)}
                                    placeholder="Enter learning center name..."
                                    maxLength={150}
                                    required
                                    className="bg-white"
                                />
                                <InputError message={errors?.other_learning_center_name} />
                            </div>
                        )}
                    </div>
                </label>

                {/* Option 3: No Learning Center */}
                <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm transition-colors ${
                        choice === 'none'
                            ? 'border-[#061445] bg-white shadow-xs'
                            : 'border-[#D0E4FF] bg-white/70 hover:bg-white'
                    }`}
                >
                    <input
                        type="radio"
                        name="_lc_choice_radio"
                        checked={choice === 'none'}
                        onChange={() => {
                            onChoiceChange('none');
                            onCenterIdChange('');
                            onOtherNameChange('');
                        }}
                        className="h-4 w-4 accent-[#061445]"
                    />
                    <span className="font-semibold text-[#061445]">{noneLabel}</span>
                </label>
            </div>

            <InputError message={errors?.learning_center_choice} />
        </div>
    );
}

