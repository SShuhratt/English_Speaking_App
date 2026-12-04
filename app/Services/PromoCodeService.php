<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\PartnerOrganizationTeacher;
use App\Models\PromoCode;
use App\Models\PromoCodeRedemption;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class PromoCodeService
{
    public function normalizeCode(string $code): string
    {
        return strtoupper(trim($code));
    }

    /**
     * Validate whether a custom promo code can be applied for this pupil + teacher booking.
     */
    public function validateForBooking(
        string $code,
        User $pupil,
        ?User $teacher = null,
        int $lessonPrice = 0,
        bool $isTrial = false,
        bool $lock = false,
    ): PromoCode {
        $normalized = $this->normalizeCode($code);

        $query = PromoCode::where('code', $normalized);
        if ($lock) {
            $query->lockForUpdate();
        }

        $promo = $query->first();
        if (! $promo) {
            $this->fail('This promo code is invalid.');
        }

        if (! $promo->is_active) {
            $this->fail('This promo code is currently paused.');
        }

        $now = now();
        if ($promo->starts_at && $now->lt($promo->starts_at)) {
            $this->fail('This promo code is not active yet.');
        }

        if ($promo->expires_at && $now->gte($promo->expires_at)) {
            $this->fail('This promo code has expired.');
        }

        if ($promo->exclude_trials && $isTrial) {
            $this->fail('Promo codes cannot be applied to trial lessons.');
        }

        if ($lessonPrice <= 0 && $teacher !== null) {
            $this->fail('This promo code cannot be applied to an already free lesson.');
        }

        if ($promo->max_uses !== null && $promo->used_count >= $promo->max_uses) {
            $this->fail('This promo code has reached its total redemption limit.');
        }

        $pupilUsedCount = PromoCodeRedemption::where('promo_code_id', $promo->id)
            ->where('pupil_id', $pupil->id)
            ->where('status', 'redeemed')
            ->count();

        if ($pupilUsedCount >= (int) $promo->max_uses_per_pupil) {
            $this->fail('You have already used this promo code the maximum allowed number of times.');
        }

        if ($promo->pupil_scope === 'specific') {
            $isTargetedPupil = $promo->pupils()->where('users.id', $pupil->id)->exists();
            if (! $isTargetedPupil) {
                $this->fail('This promo code is restricted to selected students.');
            }
        }

        if ($teacher !== null && ! $this->isTeacherEligible($promo, $teacher)) {
            $this->fail('This promo code is only valid for booking with its assigned teacher(s).');
        }

        return $promo;
    }

    public function isTeacherEligible(PromoCode $promo, User $teacher): bool
    {
        if ($promo->teacher_scope === 'all') {
            return true;
        }

        if ($promo->teacher_scope === 'centers') {
            $orgIds = $promo->partnerOrganizations()
                ->where('partner_organizations.status', 'active')
                ->pluck('partner_organizations.id');

            if ($orgIds->isEmpty()) {
                return false;
            }

            return PartnerOrganizationTeacher::where('teacher_id', $teacher->id)
                ->where('status', 'active')
                ->whereIn('partner_organization_id', $orgIds)
                ->exists();
        }

        return $promo->teachers()->where('users.id', $teacher->id)->exists();
    }

    /**
     * Compute discount_amount and final_price for a given lesson gross price.
     *
     * @return array{discount_amount: int, final_price: int}
     */
    public function calculateDiscount(PromoCode $promo, int $originalPrice): array
    {
        $gross = max(0, $originalPrice);
        if ($gross === 0) {
            return ['discount_amount' => 0, 'final_price' => 0];
        }

        if ($promo->discount_type === 'fixed_uzs') {
            $discountAmount = min($gross, max(0, (int) $promo->discount_value));
        } else {
            $percent = min(100, max(0, (int) $promo->discount_value));
            $discountAmount = (int) round(($gross * $percent) / 100);
        }

        $finalPrice = max(0, $gross - $discountAmount);

        return [
            'discount_amount' => $discountAmount,
            'final_price' => $finalPrice,
        ];
    }

    /**
     * Record a promo code redemption for an appointment inside the booking transaction.
     */
    public function redeemForAppointment(
        PromoCode $promo,
        User $pupil,
        User $teacher,
        Appointment $appointment,
        int $originalPrice,
    ): PromoCodeRedemption {
        ['discount_amount' => $discountAmount, 'final_price' => $finalPrice] = $this->calculateDiscount($promo, $originalPrice);

        $promo->increment('used_count');

        return PromoCodeRedemption::create([
            'promo_code_id' => $promo->id,
            'pupil_id' => $pupil->id,
            'teacher_id' => $teacher->id,
            'appointment_id' => $appointment->id,
            'discount_amount' => $discountAmount,
            'original_price' => $originalPrice,
            'final_price' => $finalPrice,
            'status' => 'redeemed',
            'redeemed_at' => now(),
        ]);
    }

    /**
     * Release a promo code redemption when an appointment is cancelled/rejected before start.
     */
    public function refundForAppointment(Appointment $appointment): void
    {
        if (! $appointment->promo_code_id) {
            return;
        }

        if ($appointment->status !== 'rejected' && ! $appointment->start_at?->isFuture()) {
            return;
        }

        $redemption = PromoCodeRedemption::where('appointment_id', $appointment->id)
            ->where('status', 'redeemed')
            ->lockForUpdate()
            ->first();

        if (! $redemption) {
            return;
        }

        $redemption->update([
            'status' => 'refunded',
            'refunded_at' => now(),
        ]);

        $promo = PromoCode::lockForUpdate()->find($redemption->promo_code_id);
        if ($promo && $promo->used_count > 0) {
            $promo->decrement('used_count');
        }
    }

    /**
     * Promo codes explicitly shared with a specific pupil (and eligible for this teacher).
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function getSharedPromosForPupilAndTeacher(User $pupil, User $teacher): Collection
    {
        $now = now();

        $promos = PromoCode::query()
            ->where('is_active', true)
            ->where('pupil_scope', 'specific')
            ->where(function ($q) use ($now) {
                $q->whereNull('starts_at')->orWhere('starts_at', '<=', $now);
            })
            ->where(function ($q) use ($now) {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', $now);
            })
            ->where(function ($q) {
                $q->whereNull('max_uses')->orWhereColumn('used_count', '<', 'max_uses');
            })
            ->whereHas('pupils', fn ($q) => $q->where('users.id', $pupil->id))
            ->get();

        return $promos
            ->filter(function (PromoCode $promo) use ($pupil, $teacher): bool {
                if (! $this->isTeacherEligible($promo, $teacher)) {
                    return false;
                }

                $used = PromoCodeRedemption::where('promo_code_id', $promo->id)
                    ->where('pupil_id', $pupil->id)
                    ->where('status', 'redeemed')
                    ->count();

                return $used < (int) $promo->max_uses_per_pupil;
            })
            ->values()
            ->map(fn (PromoCode $promo) => [
                'id' => $promo->id,
                'code' => $promo->code,
                'title' => $promo->title,
                'discount_type' => $promo->discount_type,
                'discount_value' => $promo->discount_value,
                'discount_label' => $promo->formatDiscountLabel(),
                'funding_mode' => $promo->funding_mode,
                'expires_at' => $promo->expires_at?->toIso8601String(),
            ]);
    }

    /**
     * Active promo codes assigned to a teacher directly or through an active center.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function getAssignedPromosForTeacher(User $teacher): Collection
    {
        $now = now();
        $teacherCenterIds = PartnerOrganizationTeacher::where('teacher_id', $teacher->id)
            ->where('status', 'active')
            ->pluck('partner_organization_id');

        return PromoCode::query()
            ->where('is_active', true)
            ->where('teacher_scope', '!=', 'all')
            ->where(function ($q) use ($now) {
                $q->whereNull('starts_at')->orWhere('starts_at', '<=', $now);
            })
            ->where(function ($q) use ($now) {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', $now);
            })
            ->where(function ($q) {
                $q->whereNull('max_uses')->orWhereColumn('used_count', '<', 'max_uses');
            })
            ->where(function ($q) use ($teacher, $teacherCenterIds) {
                $q->where(function ($sq) use ($teacher) {
                    $sq->where('teacher_scope', 'specific')
                        ->whereHas('teachers', fn ($tq) => $tq->where('users.id', $teacher->id));
                });

                if ($teacherCenterIds->isNotEmpty()) {
                    $q->orWhere(function ($cq) use ($teacherCenterIds) {
                        $cq->where('teacher_scope', 'centers')
                            ->whereHas('partnerOrganizations', fn ($oq) => $oq->whereIn('partner_organizations.id', $teacherCenterIds));
                    });
                }
            })
            ->latest()
            ->get()
            ->map(fn (PromoCode $promo) => [
                'id' => $promo->id,
                'code' => $promo->code,
                'title' => $promo->title,
                'discount_type' => $promo->discount_type,
                'discount_value' => $promo->discount_value,
                'discount_label' => $promo->formatDiscountLabel(),
                'funding_mode' => $promo->funding_mode,
                'pupil_scope' => $promo->pupil_scope,
                'used_count' => $promo->used_count,
                'max_uses' => $promo->max_uses,
                'expires_at' => $promo->expires_at?->toIso8601String(),
            ]);
    }

    /**
     * Gather unique target users (teachers and pupils) for a promo code notification share.
     *
     * @return array{teachers: Collection<int, User>, pupils: Collection<int, User>}
     */
    public function resolveNotificationRecipients(PromoCode $promo): array
    {
        $teachers = collect();
        if ($promo->teacher_scope === 'specific') {
            $teachers = $promo->teachers()->get();
        } elseif ($promo->teacher_scope === 'centers') {
            $orgIds = $promo->partnerOrganizations()->pluck('partner_organizations.id');
            if ($orgIds->isNotEmpty()) {
                $teacherIds = PartnerOrganizationTeacher::whereIn('partner_organization_id', $orgIds)
                    ->where('status', 'active')
                    ->pluck('teacher_id');
                $teachers = User::whereIn('id', $teacherIds)->get();
            }
        }

        $pupils = $promo->pupil_scope === 'specific'
            ? $promo->pupils()->get()
            : collect();

        return [
            'teachers' => $teachers->unique('id')->values(),
            'pupils' => $pupils->unique('id')->values(),
        ];
    }

    protected function fail(string $message): never
    {
        throw ValidationException::withMessages([
            'voucher_code' => [$message],
        ]);
    }
}

