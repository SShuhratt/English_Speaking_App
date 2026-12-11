<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PromoCode extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'code',
        'title',
        'description',
        'discount_type',
        'discount_value',
        'funding_mode',
        'teacher_scope',
        'pupil_scope',
        'exclude_trials',
        'max_uses',
        'max_uses_per_pupil',
        'used_count',
        'starts_at',
        'expires_at',
        'is_active',
        'created_by_admin_id',
        'last_shared_at',
    ];

    protected function casts(): array
    {
        return [
            'discount_value' => 'integer',
            'exclude_trials' => 'boolean',
            'max_uses' => 'integer',
            'max_uses_per_pupil' => 'integer',
            'used_count' => 'integer',
            'starts_at' => 'datetime',
            'expires_at' => 'datetime',
            'is_active' => 'boolean',
            'last_shared_at' => 'datetime',
        ];
    }

    public function createdByAdmin(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_admin_id');
    }

    public function teachers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'promo_code_teachers', 'promo_code_id', 'teacher_id');
    }

    public function partnerOrganizations(): BelongsToMany
    {
        return $this->belongsToMany(
            PartnerOrganization::class,
            'promo_code_partner_organizations',
            'promo_code_id',
            'partner_organization_id'
        );
    }

    public function pupils(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'promo_code_pupils', 'promo_code_id', 'pupil_id');
    }

    public function redemptions(): HasMany
    {
        return $this->hasMany(PromoCodeRedemption::class, 'promo_code_id');
    }

    public function isScheduled(): bool
    {
        return $this->is_active && $this->starts_at !== null && now()->lt($this->starts_at);
    }

    public function isCurrentlyAvailable(): bool
    {
        if (! $this->is_active) {
            return false;
        }

        $now = now();
        if ($this->starts_at && $now->lt($this->starts_at)) {
            return false;
        }

        if ($this->expires_at && $now->gte($this->expires_at)) {
            return false;
        }

        if ($this->max_uses !== null && $this->used_count >= $this->max_uses) {
            return false;
        }

        return true;
    }

    public function hasDiscount(): bool
    {
        return (int) $this->discount_value > 0;
    }

    public function formatDiscountLabel(): string
    {
        if (! $this->hasDiscount()) {
            return 'Tracking only';
        }

        if ($this->discount_type === 'fixed_uzs') {
            return number_format((int) $this->discount_value, 0, '.', ' ').' UZS off';
        }

        return "{$this->discount_value}% off";
    }
}
