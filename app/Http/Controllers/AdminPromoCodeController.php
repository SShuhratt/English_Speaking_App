<?php

namespace App\Http\Controllers;

use App\Models\PartnerOrganization;
use App\Models\PartnerVoucher;
use App\Models\PromoCode;
use App\Models\User;
use App\Models\UserDiscountVoucher;
use App\Notifications\PromoCodeSharedNotification;
use App\Services\PromoCodeService;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AdminPromoCodeController extends Controller
{
    public function __construct(
        protected PromoCodeService $promoCodeService,
    ) {}

    /**
     * Display the Admin Promo Codes management hub.
     */
    public function index(): Response
    {
        $promoCodes = PromoCode::query()
            ->with([
                'teachers:id,full_name,email',
                'partnerOrganizations:id,name',
                'pupils:id,full_name,email',
                'createdByAdmin:id,full_name',
            ])
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (PromoCode $promo) => [
                'id' => $promo->id,
                'code' => $promo->code,
                'title' => $promo->title,
                'description' => $promo->description,
                'discount_type' => $promo->discount_type,
                'discount_value' => $promo->discount_value,
                'has_discount' => $promo->hasDiscount(),
                'discount_label' => $promo->formatDiscountLabel(),
                'funding_mode' => $promo->funding_mode,
                'teacher_scope' => $promo->teacher_scope,
                'pupil_scope' => $promo->pupil_scope,
                'exclude_trials' => $promo->exclude_trials,
                'max_uses' => $promo->max_uses,
                'max_uses_per_pupil' => $promo->max_uses_per_pupil,
                'used_count' => $promo->used_count,
                'starts_at' => $promo->starts_at?->toIso8601String(),
                'expires_at' => $promo->expires_at?->toIso8601String(),
                'is_active' => $promo->is_active,
                'is_scheduled' => $promo->isScheduled(),
                'is_currently_available' => $promo->isCurrentlyAvailable(),
                'last_shared_at' => $promo->last_shared_at?->toIso8601String(),
                'created_at' => $promo->created_at?->toIso8601String(),
                'created_by_name' => $promo->createdByAdmin?->full_name,
                'teachers' => $promo->teachers->map(fn (User $teacher) => [
                    'id' => $teacher->id,
                    'full_name' => $teacher->full_name,
                    'email' => $teacher->email,
                ])->values(),
                'partner_organizations' => $promo->partnerOrganizations->map(fn (PartnerOrganization $org) => [
                    'id' => $org->id,
                    'name' => $org->name,
                ])->values(),
                'pupils' => $promo->pupils->map(fn (User $pupil) => [
                    'id' => $pupil->id,
                    'full_name' => $pupil->full_name,
                    'email' => $pupil->email,
                ])->values(),
            ]);

        $teachers = User::where('role', 'teacher')
            ->whereHas('teacherProfile', fn ($q) => $q->where('is_verified', true))
            ->with('teacherProfile:id,user_id,price')
            ->orderBy('full_name')
            ->get(['id', 'full_name', 'email'])
            ->map(fn (User $teacher) => [
                'id' => $teacher->id,
                'full_name' => $teacher->full_name,
                'email' => $teacher->email,
                'price' => (int) ($teacher->teacherProfile?->price ?? 0),
            ]);

        $pupils = User::where('role', 'pupil')
            ->orderBy('full_name')
            ->get(['id', 'full_name', 'email']);

        $partnerOrganizations = PartnerOrganization::query()
            ->where('status', 'active')
            ->orderBy('name')
            ->get(['id', 'name', 'partner_code'])
            ->map(fn (PartnerOrganization $org) => [
                'id' => $org->id,
                'name' => $org->name,
                'partner_code' => $org->partner_code,
            ]);

        return Inertia::render('admin/promo-codes', [
            'promoCodes' => $promoCodes,
            'teachers' => $teachers,
            'partnerOrganizations' => $partnerOrganizations,
            'pupils' => $pupils,
        ]);
    }

    /**
     * Create a new targeted promo code and optionally notify assigned teachers/pupils.
     */
    public function store(Request $request): RedirectResponse
    {
        $rawCode = trim((string) $request->input('code', ''));
        $normalizedCode = $rawCode !== ''
            ? $this->promoCodeService->normalizeCode($rawCode)
            : 'CM-'.Str::upper(Str::random(6));

        $request->merge(['code' => $normalizedCode]);

        $applyDiscount = $request->has('apply_discount')
            ? $request->boolean('apply_discount')
            : (int) $request->input('discount_value', 0) > 0;

        $discountType = $applyDiscount
            ? (string) $request->input('discount_type', 'percent')
            : 'percent';
        $maxDiscount = $discountType === 'percent' ? 100 : 10_000_000;

        $validated = $request->validate([
            'code' => ['required', 'string', 'min:3', 'max:32', 'regex:/^[A-Z0-9._!@#*:+\-\/]+$/', 'unique:promo_codes,code'],
            'title' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'apply_discount' => ['nullable', 'boolean'],
            'discount_type' => $applyDiscount ? ['required', Rule::in(['percent', 'fixed_uzs'])] : ['nullable', Rule::in(['percent', 'fixed_uzs'])],
            'discount_value' => $applyDiscount ? ['required', 'integer', 'min:1', "max:{$maxDiscount}"] : ['nullable', 'integer', 'min:0'],
            'funding_mode' => $applyDiscount ? ['required', Rule::in(['platform_funded', 'shared_split'])] : ['nullable', Rule::in(['platform_funded', 'shared_split'])],
            'teacher_scope' => ['required', Rule::in(['all', 'specific'])],
            'teacher_ids' => ['nullable', 'array', Rule::requiredIf(fn () => $request->input('teacher_scope') === 'specific')],
            'teacher_ids.*' => ['uuid', Rule::exists('users', 'id')->where('role', 'teacher')],
            'partner_organization_ids' => ['nullable', 'array'],
            'partner_organization_ids.*' => ['uuid', Rule::exists('partner_organizations', 'id')],
            'pupil_scope' => ['required', Rule::in(['all', 'specific'])],
            'pupil_ids' => ['nullable', 'array', Rule::requiredIf(fn () => $request->input('pupil_scope') === 'specific')],
            'pupil_ids.*' => ['uuid', Rule::exists('users', 'id')->where('role', 'pupil')],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'max_uses_per_pupil' => ['nullable', 'integer', 'min:1', 'max:100'],
            'starts_at' => ['nullable', 'date'],
            'expires_at' => ['nullable', 'date'],
            'send_notification' => ['nullable', 'boolean'],
        ]);

        if (
            UserDiscountVoucher::whereRaw('UPPER(voucher_code) = ?', [$normalizedCode])->exists()
            || PartnerVoucher::whereRaw('UPPER(code) = ?', [$normalizedCode])->exists()
        ) {
            throw ValidationException::withMessages([
                'code' => ['This code conflicts with an existing XP or partner voucher code. Please choose another code.'],
            ]);
        }

        $startsAtUtc = ! empty($validated['starts_at'])
            ? Carbon::parse($validated['starts_at'], 'Asia/Tashkent')->utc()
            : null;
        $expiresAtUtc = ! empty($validated['expires_at'])
            ? Carbon::parse($validated['expires_at'], 'Asia/Tashkent')->utc()
            : null;

        if ($startsAtUtc && $expiresAtUtc && $expiresAtUtc->lte($startsAtUtc)) {
            throw ValidationException::withMessages([
                'expires_at' => ['Expiration date must be after the start date.'],
            ]);
        }

        $promo = DB::transaction(function () use ($validated, $request, $applyDiscount, $discountType, $startsAtUtc, $expiresAtUtc) {
            $promo = PromoCode::create([
                'code' => $validated['code'],
                'title' => ! empty($validated['title']) ? trim($validated['title']) : null,
                'description' => ! empty($validated['description']) ? trim($validated['description']) : null,
                'discount_type' => $discountType,
                'discount_value' => $applyDiscount ? (int) ($validated['discount_value'] ?? 0) : 0,
                'funding_mode' => $applyDiscount ? ($validated['funding_mode'] ?? 'platform_funded') : 'platform_funded',
                'teacher_scope' => $validated['teacher_scope'],
                'pupil_scope' => $validated['pupil_scope'],
                'exclude_trials' => true,
                'max_uses' => isset($validated['max_uses']) ? (int) $validated['max_uses'] : null,
                'max_uses_per_pupil' => isset($validated['max_uses_per_pupil']) ? (int) $validated['max_uses_per_pupil'] : null,
                'used_count' => 0,
                'starts_at' => $startsAtUtc,
                'expires_at' => $expiresAtUtc,
                'is_active' => true,
                'created_by_admin_id' => $request->user()->id,
            ]);

            if ($validated['teacher_scope'] === 'specific') {
                $promo->teachers()->sync(array_values(array_unique($validated['teacher_ids'] ?? [])));
            }

            if (! empty($validated['partner_organization_ids'])) {
                $promo->partnerOrganizations()->sync(array_values(array_unique($validated['partner_organization_ids'])));
            }

            if ($validated['pupil_scope'] === 'specific') {
                $promo->pupils()->sync(array_values(array_unique($validated['pupil_ids'] ?? [])));
            }

            return $promo;
        });

        $sentCount = 0;
        if ($request->boolean('send_notification', true)) {
            $sentCount = $this->dispatchShareNotifications($promo);
        }

        $message = $sentCount > 0
            ? "Promo code {$promo->code} created and shared with {$sentCount} recipient(s)."
            : "Promo code {$promo->code} created successfully.";

        return back()->with('success', $message);
    }

    /**
     * Toggle active/paused state of a promo code.
     */
    public function toggle(PromoCode $promoCode): RedirectResponse
    {
        $promoCode->update([
            'is_active' => ! $promoCode->is_active,
        ]);

        $statusLabel = $promoCode->is_active ? 'activated' : 'paused';

        return back()->with('success', "Promo code {$promoCode->code} has been {$statusLabel}.");
    }

    /**
     * Re-send share notifications to assigned teachers and/or pupils.
     */
    public function share(PromoCode $promoCode): RedirectResponse
    {
        $sentCount = $this->dispatchShareNotifications($promoCode);

        if ($sentCount === 0) {
            return back()->with(
                'info',
                "Promo code {$promoCode->code} applies to open audiences (no individual teachers, centers, or students pinned). Copy the code to distribute it manually."
            );
        }

        return back()->with('success', "Promo code {$promoCode->code} shared with {$sentCount} recipient(s).");
    }

    /**
     * Delete an unused promo code, or pause it if redemptions already exist.
     */
    public function destroy(PromoCode $promoCode): RedirectResponse
    {
        if ($promoCode->used_count > 0 || $promoCode->redemptions()->exists()) {
            $promoCode->update(['is_active' => false]);

            return back()->with(
                'info',
                "Promo code {$promoCode->code} has existing redemptions and was paused instead of deleted."
            );
        }

        $code = $promoCode->code;
        $promoCode->delete();

        return back()->with('success', "Promo code {$code} deleted.");
    }

    protected function dispatchShareNotifications(PromoCode $promoCode): int
    {
        $recipients = $this->promoCodeService->resolveNotificationRecipients($promoCode);
        $teacherCount = $recipients['teachers']->count();
        $pupilCount = $recipients['pupils']->count();

        if ($teacherCount > 0) {
            Notification::send(
                $recipients['teachers'],
                new PromoCodeSharedNotification($promoCode, 'teacher')
            );
        }

        if ($pupilCount > 0) {
            $teacherIds = $recipients['teachers']->pluck('id')->all();
            $uniquePupils = $recipients['pupils']->reject(fn (User $pupil) => in_array($pupil->id, $teacherIds, true));
            $pupilCount = $uniquePupils->count();

            if ($pupilCount > 0) {
                Notification::send(
                    $uniquePupils,
                    new PromoCodeSharedNotification($promoCode, 'pupil')
                );
            }
        }

        $total = $teacherCount + $pupilCount;
        if ($total > 0) {
            $promoCode->update(['last_shared_at' => now()]);
        }

        return $total;
    }
}
