<?php

use App\Http\Controllers\Api\PartnerCrmController;
use App\Http\Controllers\HumoWebhookController;
use App\Http\Controllers\TelegramWebhookController;
use App\Http\Controllers\WritingMentorController;
use Illuminate\Support\Facades\Route;

Route::post('/telegram/webhook', TelegramWebhookController::class)->name('telegram.webhook');
Route::post('/webhooks/humo-payment', HumoWebhookController::class)->name('webhooks.humo-payment');
Route::post('/integrations/writing-mentor/webhook', [WritingMentorController::class, 'webhook'])
    ->name('integrations.writing-mentor.webhook');

Route::prefix('v1/partner')
    ->name('api.v1.partner.')
    ->middleware(['partner.api', 'throttle:120,1'])
    ->group(function () {
        Route::post('/sso-launch', [PartnerCrmController::class, 'ssoLaunch'])->name('sso-launch');
        Route::post('/users/sync', [PartnerCrmController::class, 'syncUsers'])->name('users.sync');
        Route::delete('/users/{externalId}', [PartnerCrmController::class, 'revokeUser'])->name('users.revoke');
    });
