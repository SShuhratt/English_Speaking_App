<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Cache;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Passkeys\Contracts\PasskeyUser;
use Laravel\Passkeys\PasskeyAuthenticatable;

class User extends Authenticatable implements PasskeyUser
{
    use HasFactory, HasUuids, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    protected $appends = [
        'name',
        'short_id',
    ];

    protected function shortId(): Attribute
    {
        return Attribute::make(
            get: fn () => 'PUPIL-'.strtoupper(substr($this->id, 0, 8)),
        );
    }

    protected $fillable = [
        'name',
        'email',
        'phone_number',
        'password',
        'full_name',
        'role',
        'avatar',
        'gender',
        'has_password',
        'telegram_chat_id',
        'telegram_username',
        'telegram_locale',
        'referral_code',
        'referred_by_id',
        'learning_center_id',
        'learning_center_status',
        'other_learning_center_name',
        'learning_center_verified_at',
        'learning_center_verified_by',

        // Google OAuth
        'google_connected',
        'google_access_token',
        'google_refresh_token',
        'google_token_expires_at',
        'google_scopes',
    ];

    protected $hidden = [
        'password',
        'google_access_token',
        'google_refresh_token',
    ];

    protected $casts = [
        'has_password' => 'boolean',
        'google_connected' => 'boolean',
        'google_scopes' => 'array',
        'google_token_expires_at' => 'datetime',
        'learning_center_verified_at' => 'datetime',
    ];

    /**
     * Route notification for Telegram channel.
     */
    public function routeNotificationForTelegram($notification = null): ?string
    {
        return $this->telegram_chat_id;
    }

    /**
     * Get the phone number with fallback to profile phone numbers.
     */
    public function getPhoneNumberAttribute(?string $value): ?string
    {
        if ($value !== null && trim($value) !== '') {
            return $value;
        }

        return $this->teacherProfile?->phone_number
            ?: $this->pupilProfile?->phone_number;
    }

    /**
     * Route notification for SMS channel.
     */
    public function routeNotificationForSms($notification = null): ?string
    {
        return $this->phone_number;
    }

    /**
     * Generate a 6-digit pairing code for Telegram linking (valid for 15 minutes).
     */
    public function generateTelegramPairingCode(): string
    {
        // Check if user already has an active pairing code
        $existingCode = Cache::get("user_telegram_code:{$this->id}");
        if ($existingCode) {
            return (string) $existingCode;
        }

        $code = (string) random_int(100000, 999999);
        Cache::put("telegram_pairing:{$code}", $this->id, now()->addMinutes(15));
        Cache::put("user_telegram_code:{$this->id}", $code, now()->addMinutes(15));

        return $code;
    }

    /**
     * Unlink Telegram from this account.
     */
    public function unlinkTelegram(): void
    {
        $this->update([
            'telegram_chat_id' => null,
            'telegram_username' => null,
        ]);
    }

    /**
     * Get the display name for the passkey.
     */
    public function getPasskeyDisplayName(): string
    {
        return $this->full_name;
    }

    /**
     * Get or set the user's name.
     */
    protected function name(): Attribute
    {
        return Attribute::make(
            get: fn () => $this->full_name,
            set: fn ($value) => [
                'full_name' => $value,
            ],
        );
    }

    /*
    |--------------------------------------------------------------------------
    | RELATIONS
    |--------------------------------------------------------------------------
    */

    public function teacherProfile()
    {
        return $this->hasOne(TeacherProfile::class);
    }

    public function pupilProfile()
    {
        return $this->hasOne(PupilProfile::class);
    }

    public function availabilities()
    {
        return $this->hasMany(TeacherAvailability::class, 'teacher_id');
    }

    public function teacherAppointments()
    {
        return $this->hasMany(Appointment::class, 'teacher_id');
    }

    public function pupilAppointments()
    {
        return $this->hasMany(Appointment::class, 'pupil_id');
    }

    public function meetings()
    {
        return $this->hasMany(Meeting::class, 'teacher_id');
    }

    public function feedbacks()
    {
        return $this->hasMany(Feedback::class, 'teacher_id');
    }

    public function teacherPackages()
    {
        return $this->hasMany(TeacherPackage::class, 'teacher_id');
    }

    public function pupilPackages()
    {
        return $this->hasMany(PupilPackage::class, 'pupil_id');
    }

    public function soldPackages()
    {
        return $this->hasMany(PupilPackage::class, 'teacher_id');
    }

    public function hasBookedWithTeacher(string $teacherId): bool
    {
        return Appointment::where('pupil_id', $this->id)
            ->where('teacher_id', $teacherId)
            ->whereIn('status', ['pending_teacher_approval', 'awaiting_payment', 'payment_submitted', 'confirmed'])
            ->exists();
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function referredBy()
    {
        return $this->belongsTo(User::class, 'referred_by_id');
    }

    public function referrals()
    {
        return $this->hasMany(User::class, 'referred_by_id');
    }

    public function referralRecords()
    {
        return $this->hasMany(ReferralRecord::class, 'referrer_id');
    }

    public function givenAssessments()
    {
        return $this->hasMany(AppointmentAssessment::class, 'teacher_id');
    }

    public function receivedAssessments()
    {
        return $this->hasMany(AppointmentAssessment::class, 'pupil_id');
    }

    public function discountVouchers()
    {
        return $this->hasMany(UserDiscountVoucher::class, 'user_id');
    }

    public function partnerAttribution()
    {
        return $this->hasOne(PartnerAttribution::class, 'pupil_id');
    }

    public function partnerPasses()
    {
        return $this->hasMany(PartnerPass::class, 'user_id');
    }

    public function activePartnerPass(): ?PartnerPass
    {
        return $this->partnerPasses()
            ->where('status', 'active')
            ->where('expires_at', '>', now())
            ->orderByDesc('expires_at')
            ->first();
    }

    public function hasActivePartnerPass(): bool
    {
        return $this->partnerPasses()
            ->where('status', 'active')
            ->where('expires_at', '>', now())
            ->exists();
    }

    public function externalEntitlements()
    {
        return $this->hasMany(ExternalEntitlement::class, 'user_id');
    }

    public function directedPartnerOrganizations()
    {
        return $this->hasMany(PartnerOrganization::class, 'director_user_id');
    }

    public function partnerMemberships()
    {
        return $this->hasMany(PartnerOrganizationUser::class, 'user_id');
    }

    public function partnerOrganizations()
    {
        return $this->belongsToMany(PartnerOrganization::class, 'partner_organization_users')
            ->withPivot(['id', 'staff_role', 'is_active'])
            ->withTimestamps();
    }

    public function activePartnerMembership(): ?PartnerOrganizationUser
    {
        return $this->partnerMemberships()
            ->with('partnerOrganization')
            ->where('is_active', true)
            ->orderBy('created_at')
            ->first();
    }

    public function primaryPartnerOrganization(): ?PartnerOrganization
    {
        $membership = $this->activePartnerMembership();
        if ($membership?->partnerOrganization) {
            return $membership->partnerOrganization;
        }

        if ($this->partnerMemberships()->where('is_active', false)->exists()) {
            return null;
        }

        return $this->directedPartnerOrganizations()->first();
    }

    public function learningCenter()
    {
        return $this->belongsTo(PartnerOrganization::class, 'learning_center_id');
    }

    public function learningCenterVerifier()
    {
        return $this->belongsTo(User::class, 'learning_center_verified_by');
    }

    public function hasVerifiedLearningCenter(): bool
    {
        return $this->learning_center_status === 'verified' && $this->learning_center_id !== null;
    }

    public function isLearningCenterLocked(): bool
    {
        return $this->hasVerifiedLearningCenter();
    }

    public function needsLearningCenterSelection(): bool
    {
        return in_array($this->role, ['pupil', 'teacher'], true)
            && ($this->learning_center_status === 'pending' || $this->learning_center_status === null);
    }
}
