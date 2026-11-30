<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Cache;

class PartnerOrganization extends Model
{
    use HasFactory, HasUuids;

    protected static function booted(): void
    {
        $flushTenantCache = function (self $org): void {
            $slugs = array_unique(array_filter([
                $org->slug,
                $org->getOriginal('slug'),
            ]));

            foreach ($slugs as $slug) {
                $slug = strtolower(trim((string) $slug));
                if ($slug !== '') {
                    Cache::forget("tenant_host:{$slug}.convomate.uz");
                    Cache::forget("tenant_host:{$slug}.localhost");
                    Cache::forget("tenant_host_id:{$slug}.convomate.uz");
                    Cache::forget("tenant_host_id:{$slug}.localhost");
                }
            }

            $domains = array_unique(array_filter([
                $org->custom_domain,
                $org->getOriginal('custom_domain'),
            ]));

            foreach ($domains as $domain) {
                $domain = strtolower(trim((string) $domain));
                if ($domain !== '') {
                    Cache::forget("tenant_host:{$domain}");
                    Cache::forget("tenant_host_id:{$domain}");
                }
            }
        };

        static::saved($flushTenantCache);
        static::deleted($flushTenantCache);
    }

    protected $fillable = [
        'name',
        'slug',
        'custom_domain',
        'legal_name',
        'legal_type',
        'inn_stir',
        'bank_account',
        'bank_mfo',
        'bank_name',
        'contact_phone',
        'contact_email',
        'director_user_id',
        'partner_code',
        'commission_rate_bps',
        'contract_number',
        'contract_signed_at',
        'status',
        'portal_enabled',
        'billing_mode',
        'matchmaking_scope',
        'allow_self_registration',
        'branding',
        'api_key_hash',
        'api_key_prefix',
        'webhook_url',
        'webhook_secret',
        'telegram_bot_token',
        'telegram_bot_username',
        'telegram_webhook_secret',
        'notes',
    ];

    protected $hidden = [
        'api_key_hash',
        'webhook_secret',
        'telegram_bot_token',
        'telegram_webhook_secret',
    ];

    protected function casts(): array
    {
        return [
            'commission_rate_bps' => 'integer',
            'contract_signed_at' => 'date',
            'portal_enabled' => 'boolean',
            'allow_self_registration' => 'boolean',
            'branding' => 'array',
            'webhook_secret' => 'encrypted',
            'telegram_bot_token' => 'encrypted',
            'telegram_webhook_secret' => 'encrypted',
        ];
    }

    public function director(): BelongsTo
    {
        return $this->belongsTo(User::class, 'director_user_id');
    }

    public function staffMemberships(): HasMany
    {
        return $this->hasMany(PartnerOrganizationUser::class, 'partner_organization_id');
    }

    public function staffUsers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'partner_organization_users')
            ->withPivot(['id', 'staff_role', 'is_active'])
            ->withTimestamps();
    }

    public function attributions(): HasMany
    {
        return $this->hasMany(PartnerAttribution::class, 'partner_organization_id');
    }

    public function voucherBatches(): HasMany
    {
        return $this->hasMany(PartnerVoucherBatch::class, 'partner_organization_id');
    }

    public function vouchers(): HasMany
    {
        return $this->hasMany(PartnerVoucher::class, 'partner_organization_id');
    }

    public function commissionEntries(): HasMany
    {
        return $this->hasMany(PartnerCommissionEntry::class, 'partner_organization_id');
    }

    public function payouts(): HasMany
    {
        return $this->hasMany(PartnerPayout::class, 'partner_organization_id');
    }

    public function passBatches(): HasMany
    {
        return $this->hasMany(PartnerPassBatch::class, 'partner_organization_id');
    }

    public function passes(): HasMany
    {
        return $this->hasMany(PartnerPass::class, 'partner_organization_id');
    }

    public function teacherMemberships(): HasMany
    {
        return $this->hasMany(PartnerOrganizationTeacher::class, 'partner_organization_id');
    }

    public function teachers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'partner_organization_teachers', 'partner_organization_id', 'teacher_id')
            ->withPivot(['id', 'status', 'added_by_user_id'])
            ->withTimestamps();
    }

    public function inviteCodes(): HasMany
    {
        return $this->hasMany(PartnerInviteCode::class, 'partner_organization_id');
    }

    public function externalUsers(): HasMany
    {
        return $this->hasMany(PartnerExternalUser::class, 'partner_organization_id');
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function isPortalActive(): bool
    {
        return $this->isActive() && (bool) $this->portal_enabled;
    }

    public function isB2bSaas(): bool
    {
        return $this->billing_mode === 'b2b_saas';
    }

    public function usesCenterOnlyMatchmaking(): bool
    {
        return $this->matchmaking_scope !== 'global';
    }

    public function canSelfRegister(): bool
    {
        if ($this->isB2bSaas()) {
            return false;
        }

        return (bool) $this->allow_self_registration;
    }
}
