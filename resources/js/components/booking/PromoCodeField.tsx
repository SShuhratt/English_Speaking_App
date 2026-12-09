import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { CheckCircle2, Loader2, Tag, X } from 'lucide-react';

export interface SharedPromoCodeItem {
    id: string;
    code: string;
    title: string | null;
    discount_type: 'percent' | 'fixed_uzs';
    discount_value: number;
    discount_label: string;
    funding_mode: 'platform_funded' | 'shared_split';
    expires_at: string | null;
}

export interface AppliedPromoState {
    voucher_type: 'custom_promo' | 'personal' | 'partner_voucher';
    voucher_code: string;
    discount_amount: number;
    final_price: number;
    discount_label: string;
}

export function buildBookingPromoPayload(
    applied: AppliedPromoState | null,
): Record<string, string> {
    if (!applied) {
        return {};
    }
    if (applied.voucher_type === 'custom_promo') {
        return { promo_code: applied.voucher_code };
    }
    if (applied.voucher_type === 'partner_voucher') {
        return { partner_voucher_code: applied.voucher_code };
    }
    return { voucher_code: applied.voucher_code };
}

interface PromoCodeFieldProps {
    teacherId: string;
    durationMinutes: number;
    basePrice?: number;
    isTrial?: boolean;
    sharedPromoCodes?: SharedPromoCodeItem[];
    appliedPromo: AppliedPromoState | null;
    onApply: (promo: AppliedPromoState | null) => void;
}

const formatSoM = (amount: number): string =>
    `${amount.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`;

export default function PromoCodeField({
    teacherId,
    durationMinutes,
    basePrice = 0,
    isTrial = false,
    sharedPromoCodes = [],
    appliedPromo,
    onApply,
}: PromoCodeFieldProps) {
    const [codeInput, setCodeInput] = useState(appliedPromo?.voucher_code ?? '');
    const [validating, setValidating] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // Clear applied promo if switching to a trial lesson or changing duration
    useEffect(() => {
        if (isTrial && appliedPromo) {
            onApply(null);
            setErrorMessage(null);
        }
    }, [isTrial]);

    const validateCode = async (rawCode: string) => {
        const cleaned = rawCode.trim().toUpperCase();
        if (!cleaned) {
            setErrorMessage('Enter a promo code to apply.');
            return;
        }
        if (isTrial) {
            setErrorMessage('Promo codes cannot be applied to trial lessons.');
            return;
        }

        setValidating(true);
        setErrorMessage(null);
        try {
            const response = await axios.post('/voucher/validate', {
                voucher_code: cleaned,
                context: 'booking',
                teacher_id: teacherId,
                duration_minutes: durationMinutes,
                is_trial: isTrial,
            });
            const data = response.data;
            const discountPercent = Number(data.discount_percent ?? 0);
            const fallbackDiscount =
                basePrice > 0 && discountPercent > 0
                    ? Math.min(basePrice, Math.round((basePrice * discountPercent) / 100))
                    : 0;
            const discountAmount =
                data.discount_amount !== undefined
                    ? Number(data.discount_amount)
                    : fallbackDiscount;
            const finalPrice =
                data.final_price !== undefined
                    ? Number(data.final_price)
                    : Math.max(0, basePrice - discountAmount);
            const discountLabel =
                discountAmount > 0
                    ? data.discount_label ||
                      (data.discount_percent ? `${data.discount_percent}% OFF` : 'Discount applied')
                    : data.title || data.discount_label || 'Code applied';

            onApply({
                voucher_type: data.voucher_type || 'custom_promo',
                voucher_code: data.voucher_code || cleaned,
                discount_amount: discountAmount,
                final_price: finalPrice,
                discount_label: discountLabel,
            });
            setCodeInput(data.voucher_code || cleaned);
        } catch (err: any) {
            const msg =
                err?.response?.data?.message ||
                err?.response?.data?.errors?.voucher_code?.[0] ||
                'This promo code could not be applied.';
            setErrorMessage(msg);
            onApply(null);
        } finally {
            setValidating(false);
        }
    };

    const handleClear = () => {
        onApply(null);
        setCodeInput('');
        setErrorMessage(null);
    };

    return (
        <div className="mt-4 space-y-2.5 rounded-2xl border border-[#D8E5F5] bg-[#FAFBFD] p-3.5 dark:border-white/10 dark:bg-white/5">
            <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E2A5A] dark:text-white">
                    <Tag className="h-3.5 w-3.5 text-amber-500" />
                    Promo / Discount Code
                </span>
                <span className="text-[11px] text-[#6B7394] dark:text-slate-400">
                    Single 1-on-1 lesson
                </span>
            </div>

            {sharedPromoCodes.length > 0 && !appliedPromo && (
                <div className="flex flex-wrap gap-1.5">
                    {sharedPromoCodes.map((promo) => (
                        <button
                            key={promo.id}
                            type="button"
                            disabled={validating}
                            onClick={() => {
                                setCodeInput(promo.code);
                                void validateCode(promo.code);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                        >
                            <span className="font-mono">{promo.code}</span>
                            <span className="opacity-75">
                                • {promo.discount_value > 0 ? promo.discount_label : promo.title || 'Partner code'}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {appliedPromo ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-700/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                    <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <div className="min-w-0 truncate">
                            <span className="font-mono font-bold">{appliedPromo.voucher_code}</span>
                            <span className="mx-1.5 opacity-60">•</span>
                            <span className="font-medium">{appliedPromo.discount_label}</span>
                            {appliedPromo.discount_amount > 0 && (
                                <span className="ml-1.5 tabular-nums font-semibold">
                                    (-{formatSoM(appliedPromo.discount_amount)})
                                </span>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleClear}
                        className="shrink-0 rounded-lg p-1 text-emerald-700 transition hover:bg-emerald-200/60 dark:text-emerald-300 dark:hover:bg-emerald-800/40"
                        aria-label="Remove promo code"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            ) : (
                <div className="flex gap-2">
                    <input
                        type="text"
                        value={codeInput}
                        onChange={(e) => {
                            setCodeInput(e.target.value.toUpperCase());
                            if (errorMessage) {
                                setErrorMessage(null);
                            }
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                void validateCode(codeInput);
                            }
                        }}
                        placeholder="Enter promo code"
                        disabled={validating}
                        className="h-9 flex-1 rounded-xl border border-[#D8E5F5] bg-white px-3 font-mono text-xs font-semibold uppercase tracking-wide text-[#1E2A5A] placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal focus:border-[#1E2A5A] focus:outline-none dark:border-white/10 dark:bg-[#0b1536] dark:text-white"
                    />
                    <button
                        type="button"
                        disabled={validating || !codeInput.trim()}
                        onClick={() => void validateCode(codeInput)}
                        className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-[#1E2A5A] px-3.5 text-xs font-semibold text-white transition hover:bg-[#1E2A5A]/90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-brand-yellow dark:text-[#061445]"
                    >
                        {validating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Apply'}
                    </button>
                </div>
            )}

            {errorMessage && (
                <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                    {errorMessage}
                </p>
            )}
        </div>
    );
}
