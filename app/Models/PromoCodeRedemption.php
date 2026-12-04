<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PromoCodeRedemption extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'promo_code_id',
        'pupil_id',
        'teacher_id',
        'appointment_id',
        'discount_amount',
        'original_price',
        'final_price',
        'status',
        'redeemed_at',
        'refunded_at',
    ];

    protected function casts(): array
    {
        return [
            'discount_amount' => 'integer',
            'original_price' => 'integer',
            'final_price' => 'integer',
            'redeemed_at' => 'datetime',
            'refunded_at' => 'datetime',
        ];
    }

    public function promoCode(): BelongsTo
    {
        return $this->belongsTo(PromoCode::class, 'promo_code_id');
    }

    public function pupil(): BelongsTo
    {
        return $this->belongsTo(User::class, 'pupil_id');
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class, 'appointment_id');
    }
}

