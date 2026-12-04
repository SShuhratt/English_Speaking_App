<?php

namespace App\Services;

use App\Events\BookingUpdated;
use App\Events\ConversationApproved;
use App\Events\ConversationBooked;
use App\Jobs\SyncAppointmentToGoogleJob;
use App\Models\Appointment;
use App\Models\GroupSession;
use App\Models\PartnerVoucher;
use App\Models\PromoCode;
use App\Models\PupilPackage;
use App\Models\TeacherAvailability;
use App\Models\User;
use App\Models\UserDiscountVoucher;
use App\Notifications\AdminConfirmedNotification;
use App\Notifications\AppointmentCancelledNotification;
use App\Notifications\AppointmentRejectedNotification;
use App\Notifications\BookingRequestedNotification;
use App\Notifications\TeacherApprovedNotification;
use App\Support\PlatformTime;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class BookingService
{
    /**
     * Create booking (DB only + queue sync)
     */
    public function book(
        User $pupil,
        User $teacher,
        string $startAt,
        string $endAt,
        array $meta = []
    ): Appointment {

        return DB::transaction(function () use ($pupil, $teacher, $startAt, $endAt, $meta) {

            if (is_null($pupil->role)) {
                $pupil->update(['role' => 'pupil']);
            }

            if (! $pupil->pupilProfile()->exists()) {
                $pupil->pupilProfile()->create([]);
                $pupil->load('pupilProfile');
            }

            if (is_null($teacher->role)) {
                $teacher->update(['role' => 'teacher']);
            }

            if (! $teacher->teacherProfile()->exists()) {
                $teacher->teacherProfile()->create([]);
            }

            $start = PlatformTime::parseLocal($startAt);
            $isTrialRequested = (bool) ($meta['is_trial'] ?? false);

            $hourlyRate = (float) ($teacher->teacherProfile?->price ?? 0);

            if ($isTrialRequested) {
                if ($pupil->hasBookedWithTeacher($teacher->id)) {
                    throw new \Exception('Trial lessons are available for first-time students only with this teacher.');
                }
                $isTrial = true;
                $duration = 20;
                $end = (clone $start)->addMinutes(20);
                $price = $hourlyRate > 0 ? (int) (round(($hourlyRate / 3) / 1000) * 1000) : 0;
            } else {
                $isTrial = false;
                $end = PlatformTime::parseLocal($endAt);
                $duration = isset($meta['duration_minutes']) ? (int) $meta['duration_minutes'] : (int) $start->diffInMinutes($end);
                if ($duration <= 0) {
                    $duration = 60;
                }
                $price = $hourlyRate > 0 ? (int) (round(($hourlyRate * $duration / 60) / 1000) * 1000) : 0;
            }

            // Check explicit voucher / promo inputs & prevent stacking multiple codes on a single lesson
            $hasPersonalVoucher = ! empty($meta['discount_voucher_id']) || ! empty($meta['discount_voucher_code']);
            $explicitPartnerVoucherCode = ! empty($meta['partner_voucher_code'])
                ? strtoupper(trim((string) $meta['partner_voucher_code']))
                : null;
            $explicitPromoCode = ! empty($meta['promo_code'])
                ? strtoupper(trim((string) $meta['promo_code']))
                : null;
            $rawVoucherCode = ! empty($meta['discount_voucher_code'])
                ? strtoupper(trim((string) $meta['discount_voucher_code']))
                : null;

            if ($explicitPartnerVoucherCode && ($hasPersonalVoucher || $explicitPromoCode)) {
                throw ValidationException::withMessages([
                    'voucher_code' => ['Multiple vouchers or promo codes cannot be combined on a single booking.'],
                ]);
            }

            if ($explicitPromoCode && (! empty($meta['discount_voucher_id']) || ($rawVoucherCode && $rawVoucherCode !== $explicitPromoCode))) {
                throw ValidationException::withMessages([
                    'voucher_code' => ['Multiple vouchers or promo codes cannot be combined on a single booking.'],
                ]);
            }

            // Detect Track B2 institutional bulk voucher when submitted via generic voucher_code
            $partnerVoucherCode = $explicitPartnerVoucherCode;
            if (! $partnerVoucherCode && $rawVoucherCode && (str_starts_with($rawVoucherCode, 'B2-') || PartnerVoucher::where('code', $rawVoucherCode)->exists())) {
                $partnerVoucherCode = $rawVoucherCode;
                $hasPersonalVoucher = false;
            }

            // Detect Admin custom promo code when submitted via promo_code or generic voucher_code
            $customPromoCode = $explicitPromoCode;
            if (! $customPromoCode && ! $partnerVoucherCode && $rawVoucherCode && PromoCode::where('code', $rawVoucherCode)->exists()) {
                $customPromoCode = $rawVoucherCode;
                $hasPersonalVoucher = false;
            }

            // Check if pupil + teacher are covered by an active B2B SaaS Learning Center
            $tenantContext = app(TenantContext::class);
            $b2bSaasOrg = $tenantContext->resolveB2bSaasOrganizationForPair($pupil, $teacher);
            $isB2bSaasCovered = $b2bSaasOrg !== null;
            $partnerOrganizationId = $b2bSaasOrg?->id ?? ($tenantContext->isTenantPortal() ? $tenantContext->id() : null);
            $billingMode = $isB2bSaasCovered ? 'b2b_saas' : 'student_pay';

            if ($isB2bSaasCovered) {
                if ($customPromoCode) {
                    throw ValidationException::withMessages([
                        'voucher_code' => ['Promo codes cannot be applied to lessons already included in your learning center plan.'],
                    ]);
                }
                $price = 0;
            }

            // Check if pupil has active paid packages for this teacher with enough cumulative remaining minutes
            // (Skip automatic package deduction when covered by B2B SaaS or explicitly redeeming a Track B2/custom promo code)
            $isPackageBooking = false;
            $pupilPackageId = null;

            if (! $isB2bSaasCovered && ! $isTrial && ! $partnerVoucherCode && ! $customPromoCode) {
                $activePackages = PupilPackage::where('pupil_id', $pupil->id)
                    ->where('teacher_id', $teacher->id)
                    ->where('status', 'active')
                    ->where('payment_status', 'paid')
                    ->where('remaining_minutes', '>', 0)
                    ->orderBy('created_at', 'asc')
                    ->lockForUpdate()
                    ->get();

                $totalAvailableMinutes = $activePackages->sum('remaining_minutes');

                if ($totalAvailableMinutes >= $duration) {
                    $isPackageBooking = true;
                    $price = 0;
                    $minutesToDeduct = $duration;
                    $primaryPackageId = null;

                    foreach ($activePackages as $pkg) {
                        if ($minutesToDeduct <= 0) {
                            break;
                        }

                        if (! $primaryPackageId) {
                            $primaryPackageId = $pkg->id;
                        }

                        $deductFromThis = min($pkg->remaining_minutes, $minutesToDeduct);
                        $pkg->decrement('remaining_minutes', $deductFromThis);
                        $minutesToDeduct -= $deductFromThis;

                        if ($pkg->fresh()->remaining_minutes <= 0) {
                            $pkg->update(['status' => 'exhausted']);
                        }
                    }

                    $pupilPackageId = $primaryPackageId;
                }
            }

            // 1. Validate teacher availability
            $this->validateAvailability($teacher->id, $start, $end);

            // 2. Prevent overlaps
            $this->ensureNoConflicts($teacher->id, $start, $end);

            $calculator = app(MonetizationCalculator::class);
            $isZeroCashIncluded = $isPackageBooking || $isB2bSaasCovered;
            $breakdown = $calculator->calculateBreakdown(
                grossAmount: $isZeroCashIncluded ? 0 : (int) $price,
                gatewayProvider: $isB2bSaasCovered ? 'b2b_saas' : ($isPackageBooking ? 'wholesale_bundle' : 'humo_p2p'),
            );

            $appointment = Appointment::create([
                'teacher_id' => $teacher->id,
                'pupil_id' => $pupil->id,
                'partner_organization_id' => $partnerOrganizationId,
                'billing_mode' => $billingMode,
                'start_at' => $start->copy()->utc(),
                'end_at' => $end->copy()->utc(),
                'status' => 'pending',
                'notes' => $meta['notes'] ?? null,
                'topics' => $meta['topics'] ?? null,
                'is_trial' => $isTrial,
                'duration_minutes' => $duration,
                'price' => $price,
                'gross_amount' => $breakdown['gross_amount'],
                'gateway_provider' => $isB2bSaasCovered ? 'b2b_saas' : 'humo_p2p',
                'gateway_fee_bps' => $isZeroCashIncluded ? 0 : $breakdown['gateway_fee_bps'],
                'gateway_fee_amount' => $isZeroCashIncluded ? 0 : $breakdown['gateway_fee_amount'],
                'net_cash_amount' => $isZeroCashIncluded ? 0 : $breakdown['net_cash_amount'],
                'is_promotional_zero_cash' => false,
                'pupil_package_id' => $pupilPackageId,
                'is_package_booking' => $isPackageBooking,
                'payment_status' => $isZeroCashIncluded ? 'paid' : 'pending',

                // Google fields intentionally empty for now
                'google_event_id' => null,
                'google_meet_link' => null,
                'provider' => 'google',
            ]);

            // Apply Track B2 institutional wholesale voucher OR personal XP/bounty discount voucher
            if (! $isZeroCashIncluded && $partnerVoucherCode) {
                $partnerVoucherService = app(PartnerVoucherService::class);
                $partnerVoucher = $partnerVoucherService->validateForBooking(
                    code: $partnerVoucherCode,
                    pupil: $pupil,
                    teacher: $teacher,
                    durationMinutes: $duration,
                    lessonPrice: (int) $price,
                    isTrial: $isTrial,
                );

                $partnerVoucherService->redeemForAppointment($partnerVoucher, $pupil, $appointment);

                $appointment->update([
                    'price' => 0,
                    'gross_amount' => 0,
                    'gateway_provider' => 'wholesale_bundle',
                    'gateway_fee_bps' => 0,
                    'gateway_fee_amount' => 0,
                    'net_cash_amount' => 0,
                    'is_promotional_zero_cash' => false,
                    'partner_voucher_id' => $partnerVoucher->id,
                    'discount_amount' => (int) $price,
                    'payment_status' => 'paid',
                ]);
            } elseif (! $isZeroCashIncluded && $hasPersonalVoucher) {
                $voucherQuery = UserDiscountVoucher::where('user_id', $pupil->id)
                    ->where('is_redeemed', false)
                    ->lockForUpdate();

                if (! empty($meta['discount_voucher_code'])) {
                    $voucherQuery->where('voucher_code', strtoupper(trim($meta['discount_voucher_code'])));
                } else {
                    $voucherQuery->where('id', $meta['discount_voucher_id']);
                }

                $voucher = $voucherQuery->first();

                if (! $voucher) {
                    throw ValidationException::withMessages([
                        'voucher_code' => 'This voucher code is invalid or has already been used.',
                    ]);
                }

                $discountAmount = (int) round(($price * $voucher->discount_percent) / 100);
                $finalPrice = max(0, $price - $discountAmount);
                $discountedBreakdown = $calculator->calculateBreakdown(
                    grossAmount: $finalPrice,
                    gatewayProvider: $finalPrice === 0 ? 'free_voucher' : 'humo_p2p',
                );

                $voucher->update([
                    'is_redeemed' => true,
                    'redeemed_at' => now(),
                    'appointment_id' => $appointment->id,
                ]);

                $appointmentUpdates = [
                    'price' => $finalPrice,
                    'original_price' => (int) $price,
                    'gross_amount' => $discountedBreakdown['gross_amount'],
                    'gateway_provider' => $finalPrice === 0 ? 'free_voucher' : 'humo_p2p',
                    'gateway_fee_bps' => $discountedBreakdown['gateway_fee_bps'],
                    'gateway_fee_amount' => $discountedBreakdown['gateway_fee_amount'],
                    'net_cash_amount' => $discountedBreakdown['net_cash_amount'],
                    'is_promotional_zero_cash' => $finalPrice === 0,
                    'discount_voucher_id' => $voucher->id,
                    'discount_amount' => $discountAmount,
                    'platform_subsidy_amount' => $discountAmount,
                ];

                if ($finalPrice === 0) {
                    $appointmentUpdates['payment_status'] = 'paid';
                }

                $appointment->update($appointmentUpdates);
            } elseif (! $isZeroCashIncluded && $customPromoCode) {
                $promoService = app(PromoCodeService::class);
                $promoCode = $promoService->validateForBooking(
                    code: $customPromoCode,
                    pupil: $pupil,
                    teacher: $teacher,
                    lessonPrice: (int) $price,
                    isTrial: $isTrial,
                    lock: true,
                );

                ['discount_amount' => $discountAmount, 'final_price' => $finalPrice] = $promoService->calculateDiscount(
                    $promoCode,
                    (int) $price,
                );

                $promoService->redeemForAppointment(
                    promo: $promoCode,
                    pupil: $pupil,
                    teacher: $teacher,
                    appointment: $appointment,
                    originalPrice: (int) $price,
                );

                $discountedBreakdown = $calculator->calculateBreakdown(
                    grossAmount: $finalPrice,
                    gatewayProvider: $finalPrice === 0 ? 'free_voucher' : 'humo_p2p',
                );

                $appointmentUpdates = [
                    'price' => $finalPrice,
                    'original_price' => (int) $price,
                    'gross_amount' => $discountedBreakdown['gross_amount'],
                    'gateway_provider' => $finalPrice === 0 ? 'free_voucher' : 'humo_p2p',
                    'gateway_fee_bps' => $discountedBreakdown['gateway_fee_bps'],
                    'gateway_fee_amount' => $discountedBreakdown['gateway_fee_amount'],
                    'net_cash_amount' => $discountedBreakdown['net_cash_amount'],
                    'is_promotional_zero_cash' => $finalPrice === 0,
                    'promo_code_id' => $promoCode->id,
                    'promo_funding_mode' => $promoCode->funding_mode,
                    'discount_amount' => $discountAmount,
                    'platform_subsidy_amount' => $promoCode->funding_mode === 'platform_funded' ? $discountAmount : 0,
                ];

                if ($finalPrice === 0) {
                    $appointmentUpdates['payment_status'] = 'paid';
                }

                $appointment->update($appointmentUpdates);
            }

            // 4. Clear slot cache
            $startTz = $start->copy()->setTimezone('Asia/Tashkent');
            $endTz = $end->copy()->setTimezone('Asia/Tashkent');
            $current = $startTz->copy()->subDay();
            $limit = $endTz->copy()->addDay();
            while ($current->lte($limit)) {
                $dateStr = $current->toDateString();
                Cache::forget("teacher:{$teacher->id}:slots:{$dateStr}");
                $current->addDay();
            }

            // 5. Queue Google sync and dispatch notifications AFTER commit
            DB::afterCommit(function () use ($appointment, $teacher, $pupil) {
                SyncAppointmentToGoogleJob::dispatch($appointment->id);
                try {
                    BookingUpdated::dispatch($appointment);
                    ConversationBooked::dispatch($appointment);
                } catch (\Exception $e) {
                    Log::error('Failed to broadcast booking update on booking creation: '.$e->getMessage());
                }
                try {
                    $teacher->notify(new BookingRequestedNotification($appointment));
                } catch (\Exception $e) {
                    Log::error('Failed to dispatch BookingRequestedNotification: '.$e->getMessage());
                }
                if ($appointment->partner_organization_id) {
                    app(PartnerWebhookService::class)->dispatchEvent(
                        $appointment->partner_organization_id,
                        'session.booked',
                        [
                            'appointment_id' => $appointment->id,
                            'pupil_id' => $pupil->id,
                            'pupil_email' => $pupil->email,
                            'teacher_id' => $teacher->id,
                            'teacher_email' => $teacher->email,
                            'billing_mode' => $appointment->billing_mode,
                            'price_uzs' => (int) $appointment->price,
                            'start_at' => $appointment->start_at?->toIso8601String(),
                            'end_at' => $appointment->end_at?->toIso8601String(),
                            'duration_minutes' => (int) $appointment->duration_minutes,
                        ]
                    );
                }
            });

            return $appointment;
        });
    }

    /**
     * Cancel appointment
     */
    public function cancel(string $id, string $reason, string $userId): Appointment
    {
        return DB::transaction(function () use ($id, $reason, $userId) {
            $appointment = Appointment::with('teacher')->findOrFail($id);

            if ($appointment->pupil_id !== $userId && $appointment->teacher_id !== $userId) {
                abort(403, 'Unauthorized');
            }

            if (in_array($appointment->status, ['cancelled', 'rejected'])) {
                throw new \Exception("Cannot cancel an appointment that is already {$appointment->status}.");
            }

            if ($appointment->status === 'completed' || $appointment->end_at->isPast()) {
                throw new \Exception('Cannot cancel a past or completed appointment.');
            }

            $googleEventId = $appointment->google_event_id;

            $appointment->update([
                'status' => 'cancelled',
                'cancellation_reason' => $reason,
                'cancelled_by' => $userId,
                'google_event_id' => null,
                'google_meet_link' => null,
            ]);

            $this->refundPackageMinutesIfNeeded($appointment);
            $this->refundVoucherIfNeeded($appointment);

            // Clear cache
            $current = $appointment->start_at->copy()->subDay();
            $limit = $appointment->end_at->copy()->addDay();
            while ($current->lte($limit)) {
                $dateStr = $current->toDateString();
                Cache::forget("teacher:{$appointment->teacher_id}:slots:{$dateStr}");
                $current = $current->addDay();
            }

            // Delete Google Calendar event if exists
            $teacher = $appointment->teacher;
            if ($googleEventId && $teacher && $teacher->google_connected) {
                try {
                    app(GoogleCalendarService::class)->deleteEvent($teacher, $googleEventId);
                } catch (\Exception $e) {
                    Log::error("Failed to delete Google event {$googleEventId} on cancellation: ".$e->getMessage());
                }
            }

            DB::afterCommit(function () use ($appointment, $reason, $userId) {
                try {
                    BookingUpdated::dispatch($appointment);
                } catch (\Exception $e) {
                    Log::error('Failed to broadcast booking update on cancellation: '.$e->getMessage());
                }
                try {
                    $isPupilCancelling = $appointment->pupil_id === $userId;
                    $cancelledByName = $isPupilCancelling
                        ? ($appointment->pupil?->full_name ?? 'The student')
                        : ($appointment->teacher?->full_name ?? 'The teacher');
                    $recipient = $isPupilCancelling ? $appointment->teacher : $appointment->pupil;
                    $recipient?->notify(new AppointmentCancelledNotification($appointment, $reason, $cancelledByName));
                } catch (\Exception $e) {
                    Log::error('Failed to dispatch AppointmentCancelledNotification: '.$e->getMessage());
                }
            });

            return $appointment;
        });
    }

    /**
     * Approve appointment by teacher (Status becomes accepted, payment status verifying)
     */
    public function approve(string $id, ?string $userId = null): Appointment
    {
        return DB::transaction(function () use ($id, $userId) {
            $appointment = Appointment::findOrFail($id);

            if ($userId && $appointment->teacher_id !== $userId) {
                abort(403, 'Unauthorized');
            }

            if ($appointment->status !== 'pending') {
                throw new \Exception("Cannot approve an appointment that is {$appointment->status}.");
            }

            if ($appointment->end_at->isPast()) {
                throw new \Exception('Cannot approve an expired appointment.');
            }

            $isPrepaidSession = ($appointment->is_package_booking
                || $appointment->billing_mode === 'b2b_saas'
                || $appointment->partner_voucher_id !== null
                || (($appointment->discount_voucher_id !== null || $appointment->promo_code_id !== null) && (int) $appointment->price === 0))
                && $appointment->payment_status === 'paid';

            $appointment->update([
                'status' => $isPrepaidSession ? 'confirmed' : 'accepted',
                'payment_status' => $isPrepaidSession ? 'paid' : 'verifying',
            ]);

            DB::afterCommit(function () use ($appointment, $isPrepaidSession) {
                if ($isPrepaidSession) {
                    SyncAppointmentToGoogleJob::dispatch($appointment);
                }

                try {
                    BookingUpdated::dispatch($appointment);
                    ConversationApproved::dispatch($appointment);
                } catch (\Exception $e) {
                    Log::error('Failed to broadcast booking update on approval: '.$e->getMessage());
                }
                try {
                    $appointment->loadMissing(['teacher', 'pupil']);
                    $appointment->pupil?->notify(new TeacherApprovedNotification($appointment));
                } catch (\Exception $e) {
                    Log::error('Failed to dispatch TeacherApprovedNotification: '.$e->getMessage());
                }
            });

            return $appointment;
        });
    }

    /**
     * Admin confirms payment for appointment
     */
    public function adminConfirmPayment(string $id): Appointment
    {
        return DB::transaction(function () use ($id) {
            $appointment = Appointment::with('teacher')->findOrFail($id);

            if (in_array($appointment->status, ['cancelled', 'rejected'])) {
                throw new \Exception("Cannot confirm payment for an appointment that is already {$appointment->status}.");
            }

            if ($appointment->status !== 'accepted') {
                throw new \Exception("Cannot confirm payment for an appointment with status '{$appointment->status}'. Only 'accepted' sessions can be confirmed.");
            }

            $updates = [
                'status' => 'confirmed',
                'payment_status' => 'paid',
            ];

            if ($appointment->gross_amount === null || $appointment->net_cash_amount === null) {
                $provider = $appointment->gateway_provider ?: 'humo_p2p';
                $breakdown = app(MonetizationCalculator::class)->calculateBreakdown(
                    grossAmount: (int) ($appointment->price ?? 0),
                    gatewayProvider: $provider,
                );
                $updates['gross_amount'] = $breakdown['gross_amount'];
                $updates['gateway_provider'] = $provider;
                $updates['gateway_fee_bps'] = $breakdown['gateway_fee_bps'];
                $updates['gateway_fee_amount'] = $breakdown['gateway_fee_amount'];
                $updates['net_cash_amount'] = $breakdown['net_cash_amount'];
            }

            $appointment->update($updates);

            DB::afterCommit(function () use ($appointment) {
                SyncAppointmentToGoogleJob::dispatch($appointment);

                try {
                    BookingUpdated::dispatch($appointment);
                } catch (\Exception $e) {
                    Log::error('Failed to broadcast booking update on admin payment confirmation: '.$e->getMessage());
                }
                try {
                    $appointment->teacher?->notify(new AdminConfirmedNotification($appointment));
                    $appointment->pupil?->notify(new AdminConfirmedNotification($appointment));
                } catch (\Exception $e) {
                    Log::error('Failed to dispatch AdminConfirmedNotification: '.$e->getMessage());
                }
            });

            return $appointment;
        });
    }

    /**
     * Admin rejects payment for appointment with reason
     */
    public function adminRejectPayment(string $id, string $reason): Appointment
    {
        return DB::transaction(function () use ($id, $reason) {
            $appointment = Appointment::with('teacher')->findOrFail($id);

            if (in_array($appointment->status, ['cancelled', 'rejected'])) {
                throw new \Exception("Cannot reject payment for an appointment that is already {$appointment->status}.");
            }

            if ($appointment->status !== 'accepted') {
                throw new \Exception("Cannot reject payment for an appointment with status '{$appointment->status}'. Only 'accepted' sessions can be rejected.");
            }

            $googleEventId = $appointment->google_event_id;

            $appointment->update([
                'status' => 'rejected',
                'payment_status' => 'rejected',
                'payment_rejection_reason' => $reason,
                'cancellation_reason' => $reason,
                'google_event_id' => null,
                'google_meet_link' => null,
            ]);

            $this->refundPackageMinutesIfNeeded($appointment);
            $this->refundVoucherIfNeeded($appointment);

            // Clear slot cache
            $current = $appointment->start_at->copy()->subDay();
            $limit = $appointment->end_at->copy()->addDay();
            while ($current->lte($limit)) {
                $dateStr = $current->toDateString();
                Cache::forget("teacher:{$appointment->teacher_id}:slots:{$dateStr}");
                $current = $current->addDay();
            }

            // Delete Google Calendar event if exists
            $teacher = $appointment->teacher;
            if ($googleEventId && $teacher && $teacher->google_connected) {
                try {
                    app(GoogleCalendarService::class)->deleteEvent($teacher, $googleEventId);
                } catch (\Exception $e) {
                    Log::error("Failed to delete Google event {$googleEventId} on admin payment rejection: ".$e->getMessage());
                }
            }

            DB::afterCommit(function () use ($appointment, $reason) {
                try {
                    BookingUpdated::dispatch($appointment);
                } catch (\Exception $e) {
                    Log::error('Failed to broadcast booking update on admin payment rejection: '.$e->getMessage());
                }
                try {
                    $appointment->pupil?->notify(new AppointmentRejectedNotification($appointment, $reason));
                } catch (\Exception $e) {
                    Log::error('Failed to dispatch AppointmentRejectedNotification: '.$e->getMessage());
                }
            });

            return $appointment;
        });
    }

    /**
     * Reject appointment
     */
    public function reject(string $id, string $reason, string $userId): Appointment
    {
        return DB::transaction(function () use ($id, $reason, $userId) {
            $appointment = Appointment::with('teacher')->findOrFail($id);

            if ($appointment->teacher_id !== $userId) {
                abort(403, 'Unauthorized');
            }

            if (in_array($appointment->status, ['cancelled', 'rejected'])) {
                throw new \Exception("Cannot reject an appointment that is already {$appointment->status}.");
            }

            if ($appointment->status === 'completed' || $appointment->end_at->isPast()) {
                throw new \Exception('Cannot reject an expired or completed appointment.');
            }

            $googleEventId = $appointment->google_event_id;

            $appointment->update([
                'status' => 'rejected',
                'cancellation_reason' => $reason,
                'cancelled_by' => $userId,
                'google_event_id' => null,
                'google_meet_link' => null,
            ]);

            $this->refundPackageMinutesIfNeeded($appointment);
            $this->refundVoucherIfNeeded($appointment);

            // Clear cache to make slot available again
            $current = $appointment->start_at->copy()->subDay();
            $limit = $appointment->end_at->copy()->addDay();
            while ($current->lte($limit)) {
                $dateStr = $current->toDateString();
                Cache::forget("teacher:{$appointment->teacher_id}:slots:{$dateStr}");
                $current = $current->addDay();
            }

            // Delete Google Calendar event if exists
            $teacher = $appointment->teacher;
            if ($googleEventId && $teacher && $teacher->google_connected) {
                try {
                    app(GoogleCalendarService::class)->deleteEvent($teacher, $googleEventId);
                } catch (\Exception $e) {
                    Log::error("Failed to delete Google event {$googleEventId} on rejection: ".$e->getMessage());
                }
            }

            DB::afterCommit(function () use ($appointment, $reason) {
                try {
                    BookingUpdated::dispatch($appointment);
                } catch (\Exception $e) {
                    Log::error('Failed to broadcast booking update on rejection: '.$e->getMessage());
                }
                try {
                    $appointment->pupil?->notify(new AppointmentRejectedNotification($appointment, $reason));
                } catch (\Exception $e) {
                    Log::error('Failed to dispatch AppointmentRejectedNotification: '.$e->getMessage());
                }
            });

            return $appointment;
        });
    }

    /**
     * Check if teacher is available
     */
    protected function validateAvailability(string $teacherId, Carbon $start, Carbon $end): void
    {
        $startTz = PlatformTime::toLocal($start);
        $endTz = PlatformTime::toLocal($end);
        $startUtc = PlatformTime::toUtc($start);
        $endUtc = PlatformTime::toUtc($end);
        $day = strtolower($startTz->format('l'));

        $available = TeacherAvailability::where('teacher_id', $teacherId)
            ->where('is_active', true)
            ->where(function ($q) use ($startTz, $endTz, $startUtc, $endUtc, $day) {

                // recurring schedule
                $q->where(function ($q) use ($startTz, $endTz, $day) {
                    $q->where('type', 'recurring')
                        ->where('day_of_week', $day)
                        ->whereTime('start_time', '<=', $startTz->format('H:i:s'))
                        ->whereTime('end_time', '>=', $endTz->format('H:i:s'));
                })

                // custom availability override (stored in UTC)
                    ->orWhere(function ($q) use ($startUtc, $endUtc) {
                        $q->where('type', 'custom')
                            ->where('start_at', '<=', $endUtc)
                            ->where('end_at', '>=', $startUtc);
                    });

            })
            ->exists();

        if (! $available) {
            throw new \Exception('not suitable to teacher\'s availability');
        }

        $isBlackedOut = TeacherAvailability::where('teacher_id', $teacherId)
            ->where('type', 'custom')
            ->where('is_active', false)
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->exists();

        if ($isBlackedOut) {
            throw new \Exception('not suitable to teacher\'s availability');
        }
    }

    /**
     * Prevent overlapping bookings
     */
    protected function ensureNoConflicts(string $teacherId, Carbon $start, Carbon $end): void
    {
        $startUtc = PlatformTime::toUtc($start);
        $endUtc = PlatformTime::toUtc($end);

        $conflict = Appointment::where('teacher_id', $teacherId)
            ->whereIn('status', ['pending', 'accepted', 'confirmed'])
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->exists();

        if ($conflict) {
            throw new \Exception('Time slot already booked.');
        }

        $groupConflict = GroupSession::where('teacher_id', $teacherId)
            ->whereIn('status', ['scheduled', 'in_progress'])
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->exists();

        if ($groupConflict) {
            throw new \Exception('Time slot reserved for a group conversation session.');
        }
    }

    /**
     * Refund package minutes if appointment was booked using a package
     */
    protected function refundPackageMinutesIfNeeded(Appointment $appointment): void
    {
        if ($appointment->is_package_booking && $appointment->pupil_package_id) {
            // Only refund if cancelled before lesson starts or rejected by teacher
            if ($appointment->status === 'rejected' || $appointment->start_at->isFuture()) {
                $pupilPackage = PupilPackage::lockForUpdate()->find($appointment->pupil_package_id);
                if ($pupilPackage) {
                    $pupilPackage->increment('remaining_minutes', $appointment->duration_minutes);
                    if ($pupilPackage->status === 'exhausted' && $pupilPackage->remaining_minutes > 0) {
                        $pupilPackage->update(['status' => 'active']);
                    }
                }
            }
        }
    }

    /**
     * Refund discount voucher or wholesale B2 voucher if appointment was cancelled/rejected before start.
     */
    protected function refundVoucherIfNeeded(Appointment $appointment): void
    {
        if ($appointment->discount_voucher_id) {
            if ($appointment->status === 'rejected' || $appointment->start_at->isFuture()) {
                $voucher = UserDiscountVoucher::find($appointment->discount_voucher_id);
                if ($voucher && $voucher->is_redeemed && $voucher->appointment_id === $appointment->id) {
                    $voucher->update([
                        'is_redeemed' => false,
                        'redeemed_at' => null,
                        'appointment_id' => null,
                    ]);
                }
            }
        }

        if ($appointment->partner_voucher_id) {
            if ($appointment->status === 'rejected' || $appointment->start_at->isFuture()) {
                $partnerVoucher = PartnerVoucher::lockForUpdate()->find($appointment->partner_voucher_id);
                if ($partnerVoucher && $partnerVoucher->redeemed_appointment_id === $appointment->id) {
                    app(PartnerVoucherService::class)->refundIfEligible($partnerVoucher);
                }
            }
        }

        if ($appointment->promo_code_id) {
            app(PromoCodeService::class)->refundForAppointment($appointment);
        }
    }
}
