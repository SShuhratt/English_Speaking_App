<?php

namespace App\Notifications;

use App\Models\PromoCode;
use App\Notifications\Channels\TelegramChannel;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use Illuminate\Queue\SerializesModels;

class PromoCodeSharedNotification extends Notification implements ShouldQueue
{
    use Queueable, SerializesModels;

    public function __construct(
        public PromoCode $promoCode,
        public string $recipientRole = 'teacher',
    ) {}

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        $channels = ['database'];

        if (! empty($notifiable->routeNotificationFor('telegram', $this))) {
            $channels[] = TelegramChannel::class;
        }

        return $channels;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        $hasDiscount = $this->promoCode->hasDiscount();
        $discount = $this->promoCode->formatDiscountLabel();
        $detailSuffix = $hasDiscount ? " ({$discount})" : '';

        return [
            'type' => 'promo_code_shared',
            'promo_code_id' => $this->promoCode->id,
            'code' => $this->promoCode->code,
            'title' => $this->promoCode->title ?? ($hasDiscount ? 'Custom Discount Promo Code' : 'Partner Promo Code'),
            'discount_label' => $discount,
            'recipient_role' => $this->recipientRole,
            'message' => $this->recipientRole === 'teacher'
                ? "New promo code {$this->promoCode->code}{$detailSuffix} has been shared with you to share with your students."
                : "You received a promo code {$this->promoCode->code}{$detailSuffix} for 1-on-1 speaking lessons.",
        ];
    }

    /**
     * @return array{text: string}
     */
    public function toTelegram(object $notifiable): array
    {
        $hasDiscount = $this->promoCode->hasDiscount();
        $discount = $this->promoCode->formatDiscountLabel();
        $expiryText = $this->promoCode->expires_at
            ? "\nValid until: ".$this->promoCode->expires_at->timezone('Asia/Tashkent')->format('d M Y H:i')
            : '';

        if ($this->recipientRole === 'teacher') {
            $discountLine = $hasDiscount ? "\nDiscount: <b>{$discount}</b>" : '';
            $text = "🎁 <b>New ConvoMate Promo Code Shared With You</b>\n\n"
                ."Code: <code>{$this->promoCode->code}</code>"
                .$discountLine
                .$expiryText
                ."\n\nShare this code with your students — it applies to single 1-on-1 paid lessons with you (trial lessons excluded).";
        } else {
            $heading = $hasDiscount
                ? '🎁 <b>You Received a ConvoMate Discount Promo Code!</b>'
                : '🎟 <b>You Received a ConvoMate Partner Promo Code!</b>';
            $discountLine = $hasDiscount ? "\nDiscount: <b>{$discount}</b>" : '';
            $text = "{$heading}\n\n"
                ."Code: <code>{$this->promoCode->code}</code>"
                .$discountLine
                .$expiryText
                ."\n\nApply this code when booking a 1-on-1 speaking session (trial lessons excluded).";
        }

        return ['text' => $text];
    }
}
