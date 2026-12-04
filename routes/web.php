<?php

use App\Http\Controllers\AdminDashboardController;
use App\Http\Controllers\AdminOffPlatformReportController;
use App\Http\Controllers\AdminOverviewController;
use App\Http\Controllers\AdminPartnerController;
use App\Http\Controllers\AdminPromoCodeController;
use App\Http\Controllers\AdminSupportController;
use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\BookingController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\FeedbackController;
use App\Http\Controllers\GamificationController;
use App\Http\Controllers\GoogleOAuthController;
use App\Http\Controllers\MatchmakingController;
use App\Http\Controllers\OffPlatformReportController;
use App\Http\Controllers\PartnerAttributionController;
use App\Http\Controllers\PartnerPassController;
use App\Http\Controllers\PartnerPortalController;
use App\Http\Controllers\PartnerSsoController;
use App\Http\Controllers\PaymentLinkController;
use App\Http\Controllers\ProfileViewController;
use App\Http\Controllers\PupilBookingController;
use App\Http\Controllers\PupilGroupSessionController;
use App\Http\Controllers\PupilPackageController;
use App\Http\Controllers\PupilProgressController;
use App\Http\Controllers\PupilSessionController;
use App\Http\Controllers\SupportController;
use App\Http\Controllers\TeacherAppointmentController;
use App\Http\Controllers\TeacherAvailabilityController;
use App\Http\Controllers\TeacherController;
use App\Http\Controllers\TeacherFeedbackController;
use App\Http\Controllers\TeacherGroupSessionController;
use App\Http\Controllers\TeacherPackageController;
use App\Http\Controllers\TelegramAuthController;
use App\Http\Controllers\TelegramConnectController;
use App\Http\Controllers\WritingMentorController;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    if (auth()->check()) {
        return redirect()->route('dashboard');
    }

    $certifiedTeachers = User::where('role', 'teacher')
        ->whereHas('teacherProfile', fn ($q) => $q->where('is_verified', true))
        ->join('teacher_profiles', 'users.id', '=', 'teacher_profiles.user_id')
        ->select('users.*', 'teacher_profiles.speaking_band', 'teacher_profiles.overall_level', 'teacher_profiles.headline', 'teacher_profiles.bio', 'teacher_profiles.rating_cache', 'teacher_profiles.price')
        ->with(['feedbacks'])
        ->when(
            DB::connection()->getDriverName() === 'pgsql',
            fn ($query) => $query->orderByRaw("CAST(NULLIF(teacher_profiles.speaking_band, '') AS NUMERIC) DESC NULLS LAST"),
            fn ($query) => $query->orderByDesc('teacher_profiles.speaking_band')
        )
        ->orderByDesc('teacher_profiles.rating_cache')
        ->take(6)
        ->get()
        ->map(function ($teacher) {
            return [
                'id' => $teacher->id,
                'name' => $teacher->full_name ?: $teacher->name,
                'avatar' => $teacher->avatar,
                'speaking_band' => $teacher->speaking_band,
                'overall_level' => $teacher->overall_level,
                'headline' => $teacher->headline,
                'bio' => $teacher->bio,
                'rating' => $teacher->rating_cache > 0 ? number_format((float) $teacher->rating_cache, 1) : '5.0',
                'reviews' => (string) max($teacher->feedbacks?->count() ?? 0, 12),
                'price' => $teacher->price,
            ];
        });

    return Inertia::render('welcome', [
        'certifiedTeachers' => $certifiedTeachers,
    ]);
})->name('home');
Route::inertia('/privacy', 'privacy')->name('privacy');
Route::inertia('/terms', 'terms')->name('terms');

// Smart Dynamic Payment Landing Page (Mobile App Deeplink + Desktop QR & Web)
Route::get('/pay/{type}/{id}', [PaymentLinkController::class, 'show'])->name('payment.show');
Route::get('/pay/{type}/{id}/qr', [PaymentLinkController::class, 'qrSvg'])->name('payment.qr');
Route::post('/pay/{type}/{id}/receipt', [PaymentLinkController::class, 'uploadReceipt'])->name('payment.receipt');

Route::get('/tma', [TelegramAuthController::class, 'entry'])->name('telegram.tma');
Route::get('/telegram/token/{token}', [TelegramAuthController::class, 'consumeToken'])->name('telegram.consume-token');
Route::post('/telegram/auth', [TelegramAuthController::class, 'auth'])->name('telegram.auth');
Route::post('/telegram/send-link-code', [TelegramAuthController::class, 'sendLinkCode'])->name('telegram.send-link-code');
Route::post('/telegram/verify-link-code', [TelegramAuthController::class, 'verifyLinkCode'])->name('telegram.verify-link-code');
Route::post('/telegram/quick-register', [TelegramAuthController::class, 'quickRegister'])->name('telegram.quick-register');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');
    Route::get('/profile/{id}', [ProfileViewController::class, 'show'])->name('profile.show');

    // Friendly top-level /teachers redirect routes
    Route::get('/teachers', function () {
        $role = auth()->user()?->role;
        if ($role === 'admin') {
            return redirect()->route('admin.teachers');
        }
        if ($role === 'teacher') {
            return redirect()->route('teacher.teachers');
        }

        return redirect()->route('pupil.teachers.index');
    })->name('teachers.redirect');

    Route::get('/teachers/{id}', function (string $id) {
        $role = auth()->user()?->role;
        if ($role === 'admin') {
            return redirect()->route('admin.teachers.show', ['id' => $id]);
        }
        if ($role === 'teacher') {
            return redirect()->route('teacher.teachers.show', ['id' => $id]);
        }

        return redirect()->route('pupil.teachers.show', ['id' => $id]);
    })->name('teachers.show.redirect');

    // Convomate Support Routes for Pupils & Teachers
    Route::get('/support', [SupportController::class, 'index'])->name('support.index');
    Route::post('/support', [SupportController::class, 'store'])->name('support.store');

    // Admin Routes
    Route::prefix('admin')->name('admin.')->middleware('admin')->group(function () {
        Route::get('/overview', [AdminOverviewController::class, 'index'])->name('overview');
        Route::get('/dashboard', [AdminDashboardController::class, 'index'])->name('dashboard');
        Route::post('/appointments/{id}/confirm-payment', [AdminDashboardController::class, 'confirmPayment'])->name('appointments.confirm-payment');
        Route::post('/appointments/{id}/reject-payment', [AdminDashboardController::class, 'rejectPayment'])->name('appointments.reject-payment');
        Route::post('/packages/{id}/confirm-payment', [AdminDashboardController::class, 'confirmPackagePayment'])->name('packages.confirm-payment');
        Route::post('/packages/{id}/reject-payment', [AdminDashboardController::class, 'rejectPackagePayment'])->name('packages.reject-payment');
        Route::post('/group-enrollments/{id}/confirm-payment', [AdminDashboardController::class, 'confirmGroupEnrollmentPayment'])->name('group-enrollments.confirm-payment');
        Route::post('/group-enrollments/{id}/reject-payment', [AdminDashboardController::class, 'rejectGroupEnrollmentPayment'])->name('group-enrollments.reject-payment');

        Route::get('/teachers', [AdminUserController::class, 'teachers'])->name('teachers');
        Route::get('/teachers/{id}', [TeacherController::class, 'show'])->name('teachers.show');
        Route::post('/teachers/{id}/verify', [AdminUserController::class, 'verifyTeacher'])->name('teachers.verify');
        Route::post('/teachers/{id}/certificates', [AdminUserController::class, 'updateCertificates'])->name('teachers.certificates.update');
        Route::post('/teachers/{id}/certificates/{index}/verify', [AdminUserController::class, 'verifySingleCertificate'])->name('teachers.certificates.verify-single');
        Route::get('/teachers/{id}/download-video', [AdminUserController::class, 'downloadIntroVideo'])->name('teachers.download-video');
        Route::get('/pupils', [AdminUserController::class, 'pupils'])->name('pupils');
        Route::delete('/users/{id}', [AdminUserController::class, 'destroy'])->name('users.destroy');

        Route::get('/support', [AdminSupportController::class, 'index'])->name('support');
        Route::post('/support/reply', [AdminSupportController::class, 'reply'])->name('support.reply');
        Route::post('/support/broadcast', [AdminSupportController::class, 'broadcast'])->name('support.broadcast');

        Route::get('/off-platform-reports', [AdminOffPlatformReportController::class, 'index'])->name('off-platform-reports.index');
        Route::post('/off-platform-reports/{id}/verify', [AdminOffPlatformReportController::class, 'verify'])->name('off-platform-reports.verify');
        Route::post('/off-platform-reports/{id}/reject', [AdminOffPlatformReportController::class, 'reject'])->name('off-platform-reports.reject');

        Route::get('/partners', [AdminPartnerController::class, 'index'])->name('partners.index');
        Route::post('/partners', [AdminPartnerController::class, 'storePartner'])->name('partners.store');
        Route::put('/partners/{partner}', [AdminPartnerController::class, 'updatePartner'])->name('partners.update');
        Route::post('/partners/{partner}/voucher-batches', [AdminPartnerController::class, 'storeVoucherBatch'])->name('partners.batches.store');
        Route::post('/partner-batches/{batch}/activate', [AdminPartnerController::class, 'activateVoucherBatch'])->name('partners.batches.activate');
        Route::post('/partners/sync-completed', [AdminPartnerController::class, 'syncCompletedAppointments'])->name('partners.sync-completed');
        Route::post('/appointments/{appointment}/void-no-show', [AdminPartnerController::class, 'voidUnstartedAppointment'])->name('appointments.void-no-show');
        Route::post('/partner-payouts/generate', [AdminPartnerController::class, 'generatePayouts'])->name('partners.payouts.generate');
        Route::post('/partner-payouts/{payout}/mark-paid', [AdminPartnerController::class, 'markPayoutPaid'])->name('partners.payouts.mark-paid');
        Route::get('/partner-payouts/{payout}/export-csv', [AdminPartnerController::class, 'exportPayoutCsv'])->name('partners.payouts.export-csv');
        Route::post('/partner-settings', [AdminPartnerController::class, 'updateMonetizationSettings'])->name('partners.settings.update');
        Route::post('/partners/{partner}/pass-batches', [AdminPartnerController::class, 'storePassBatch'])->name('partners.pass-batches.store');
        Route::post('/partner-pass-batches/{batch}/activate', [AdminPartnerController::class, 'activatePassBatch'])->name('partners.pass-batches.activate');
        Route::post('/partner-passes/{partnerPass}/confirm', [AdminPartnerController::class, 'confirmRetailPass'])->name('partners.passes.confirm');
        Route::post('/partner-passes/{partnerPass}/reject', [AdminPartnerController::class, 'rejectRetailPass'])->name('partners.passes.reject');
        Route::post('/partners/{partner}/staff', [AdminPartnerController::class, 'storeStaff'])->name('partners.staff.store');
        Route::patch('/partner-staff/{membership}/toggle', [AdminPartnerController::class, 'toggleStaffStatus'])->name('partners.staff.toggle');
        Route::delete('/partner-staff/{membership}', [AdminPartnerController::class, 'destroyStaff'])->name('partners.staff.destroy');
        Route::post('/partners/{partner}/teachers', [AdminPartnerController::class, 'attachTeacher'])->name('partners.teachers.attach');
        Route::delete('/partners/{partner}/teachers/{teacher}', [AdminPartnerController::class, 'detachTeacher'])->name('partners.teachers.detach');
        Route::post('/partners/{partner}/rotate-api-key', [AdminPartnerController::class, 'rotateApiKey'])->name('partners.rotate-api-key');

        Route::get('/promo-codes', [AdminPromoCodeController::class, 'index'])->name('promo-codes.index');
        Route::post('/promo-codes', [AdminPromoCodeController::class, 'store'])->name('promo-codes.store');
        Route::patch('/promo-codes/{promoCode}/toggle', [AdminPromoCodeController::class, 'toggle'])->name('promo-codes.toggle');
        Route::post('/promo-codes/{promoCode}/share', [AdminPromoCodeController::class, 'share'])->name('promo-codes.share');
        Route::delete('/promo-codes/{promoCode}', [AdminPromoCodeController::class, 'destroy'])->name('promo-codes.destroy');
    });

    // Partner Portal Routes
    Route::prefix('partner')->name('partner.')->middleware('partner')->group(function () {
        Route::get('/dashboard', [PartnerPortalController::class, 'dashboard'])->name('dashboard');
        Route::get('/students', [PartnerPortalController::class, 'students'])->name('students');
        Route::get('/teachers', [PartnerPortalController::class, 'teachers'])->name('teachers');
        Route::post('/teachers', [PartnerPortalController::class, 'attachTeacher'])->name('teachers.attach');
        Route::delete('/teachers/{teacher}', [PartnerPortalController::class, 'detachTeacher'])->name('teachers.detach');
        Route::post('/invite-codes', [PartnerPortalController::class, 'storeInviteCode'])->name('invite-codes.store');
        Route::patch('/invite-codes/{inviteCode}/toggle', [PartnerPortalController::class, 'toggleInviteCode'])->name('invite-codes.toggle');
        Route::get('/settings', [PartnerPortalController::class, 'settings'])->name('settings');
        Route::put('/settings', [PartnerPortalController::class, 'updateSettings'])->name('settings.update');
        Route::post('/crm-credentials/rotate-api-key', [PartnerPortalController::class, 'rotateApiKey'])->name('crm-credentials.rotate-api-key');
        Route::post('/crm-credentials/rotate-webhook-secret', [PartnerPortalController::class, 'rotateWebhookSecret'])->name('crm-credentials.rotate-webhook-secret');
        Route::post('/crm-credentials/test-webhook', [PartnerPortalController::class, 'sendTestWebhook'])->name('crm-credentials.test-webhook');
        Route::get('/codes', [PartnerPortalController::class, 'codes'])->name('codes');
        Route::get('/payouts', [PartnerPortalController::class, 'payouts'])->name('payouts');
        Route::get('/export/ledger-csv', [PartnerPortalController::class, 'exportLedgerCsv'])->name('export.ledger-csv');
        Route::get('/export/students-csv', [PartnerPortalController::class, 'exportStudentsCsv'])->name('export.students-csv');
    });

    // Teacher Routes
    Route::prefix('teacher')->name('teacher.')->middleware('teacher')->group(function () {
        Route::get('/appointments', [TeacherAppointmentController::class, 'index'])->name('appointments.index');
        Route::post('/appointments/{id}/approve', [TeacherAppointmentController::class, 'approve'])->name('appointments.approve');
        Route::post('/appointments/{id}/reject', [TeacherAppointmentController::class, 'reject'])->name('appointments.reject');
        Route::post('/appointments/{id}/start', [TeacherAppointmentController::class, 'start'])->name('appointments.start');
        Route::post('/appointments/{id}/assess', [TeacherAppointmentController::class, 'assess'])->name('appointments.assess');

        Route::get('/schedule', [TeacherAppointmentController::class, 'schedule'])->name('schedule');
        Route::get('/availability', [TeacherAvailabilityController::class, 'index'])->name('availability.index');
        Route::post('/availability', [TeacherAvailabilityController::class, 'store'])->name('availability.store');
        Route::put('/availability/{id}', [TeacherAvailabilityController::class, 'update'])->name('availability.update');
        Route::post('/availability/clear', [TeacherAvailabilityController::class, 'clear'])->name('availability.clear');
        Route::delete('/availability/{id}', [TeacherAvailabilityController::class, 'destroy'])->name('availability.destroy');

        Route::get('/packages', [TeacherPackageController::class, 'index'])->name('packages.index');
        Route::post('/packages', [TeacherPackageController::class, 'store'])->name('packages.store');
        Route::put('/packages/{id}', [TeacherPackageController::class, 'update'])->name('packages.update');
        Route::post('/packages/{id}/toggle', [TeacherPackageController::class, 'toggleActive'])->name('packages.toggle');
        Route::delete('/packages/{id}', [TeacherPackageController::class, 'destroy'])->name('packages.destroy');

        Route::get('/group-sessions', [TeacherGroupSessionController::class, 'index'])->name('group-sessions.index');
        Route::post('/group-sessions', [TeacherGroupSessionController::class, 'store'])->name('group-sessions.store');
        Route::put('/group-sessions/{groupSession}', [TeacherGroupSessionController::class, 'update'])->name('group-sessions.update');
        Route::post('/group-sessions/{groupSession}/start', [TeacherGroupSessionController::class, 'start'])->name('group-sessions.start');
        Route::post('/group-sessions/{groupSession}/cancel', [TeacherGroupSessionController::class, 'cancel'])->name('group-sessions.cancel');
        Route::post('/session-format-preferences', [TeacherGroupSessionController::class, 'updatePreferences'])->name('session-format-preferences.update');
        Route::post('/visibility-scope', [TeacherGroupSessionController::class, 'updateVisibilityScope'])->name('visibility-scope.update');

        Route::get('/sessions', [TeacherAppointmentController::class, 'sessions'])->name('sessions');
        Route::get('/feedback', [TeacherFeedbackController::class, 'index'])->name('feedback');
        Route::get('/teachers', [TeacherController::class, 'teacherDirectory'])->name('teachers');
        Route::get('/teachers/{id}', [TeacherController::class, 'show'])->name('teachers.show');
    });

    // Pupil Routes
    Route::prefix('pupil')->name('pupil.')->middleware('pupil')->group(function () {
        Route::get('/teachers', [TeacherController::class, 'index'])->name('teachers.index');
        Route::get('/teachers/{id}', [TeacherController::class, 'show'])->name('teachers.show');
        Route::get('/booking', [TeacherController::class, 'showBooking'])->name('booking.show');
        Route::get('/bookings', [PupilBookingController::class, 'index'])->name('bookings.index');
        Route::post('/bookings/{appointment}/receipt', [PupilBookingController::class, 'uploadReceipt'])->name('bookings.receipt');
        Route::post('/bookings/{appointment}/send-telegram-link', [PaymentLinkController::class, 'sendTelegramBookingLink'])
            ->name('bookings.send-telegram-link');
        Route::get('/packages', [PupilPackageController::class, 'index'])->name('packages.index');
        Route::post('/packages/purchase', [PupilPackageController::class, 'purchase'])->name('packages.purchase');
        Route::post('/packages/{pupilPackage}/receipt', [PupilPackageController::class, 'uploadReceipt'])->name('packages.receipt');
        Route::post('/packages/{pupilPackage}/send-telegram-link', [PaymentLinkController::class, 'sendTelegramPackageLink'])
            ->name('packages.send-telegram-link');

        Route::get('/group-sessions', [PupilGroupSessionController::class, 'index'])->name('group-sessions.index');
        Route::post('/group-sessions/{groupSession}/enroll', [PupilGroupSessionController::class, 'enroll'])->name('group-sessions.enroll');
        Route::post('/group-enrollments/{enrollment}/receipt', [PupilGroupSessionController::class, 'uploadReceipt'])->name('group-enrollments.receipt');
        Route::delete('/group-enrollments/{enrollment}', [PupilGroupSessionController::class, 'cancelEnrollment'])->name('group-enrollments.cancel');
        Route::get('/sessions', [PupilSessionController::class, 'index'])->name('sessions.index');
        Route::post('/appointments/{id}/join', [PupilSessionController::class, 'join'])->name('appointments.join');
        Route::get('/progress', [PupilProgressController::class, 'index'])->name('progress.index');
        Route::post('/progress/goal', [PupilProgressController::class, 'updateGoal'])->name('progress.goal');
        Route::post('/partner-code', [PartnerAttributionController::class, 'applyCode'])->name('partner-code.apply');
        Route::post('/partner-pass/redeem', [PartnerPassController::class, 'redeemCode'])->name('partner-pass.redeem');
        Route::post('/partner-pass/purchase', [PartnerPassController::class, 'purchaseRetail'])->name('partner-pass.purchase');
        Route::post('/partner-pass/{partnerPass}/receipt', [PartnerPassController::class, 'uploadReceipt'])->name('partner-pass.receipt');
    });

    // Speaking & Matchmaking Routes (only for Pupils)
    Route::middleware('pupil')->group(function () {
        Route::get('/speaking', function () {
            return Inertia::render('speaking');
        })->name('speaking');

        Route::get('/matchmaking/quota', [MatchmakingController::class, 'quota'])->name('matchmaking.quota');

        Route::get('/matchmaking/topics', [MatchmakingController::class, 'topics'])->name('matchmaking.topics');
        Route::post('/matchmaking/join', [MatchmakingController::class, 'join'])->name('matchmaking.join');
        Route::post('/matchmaking/leave', [MatchmakingController::class, 'leave'])->name('matchmaking.leave');
        Route::get('/matchmaking/active-session', [MatchmakingController::class, 'activeSession'])->name('matchmaking.active-session');
        Route::post('/matchmaking/heartbeat', [MatchmakingController::class, 'heartbeat'])->name('matchmaking.heartbeat');
        Route::post('/matchmaking/endorse', [MatchmakingController::class, 'endorse'])->name('matchmaking.endorse');
        Route::post('/matchmaking/request', [MatchmakingController::class, 'sendRequest'])->name('matchmaking.request');
        Route::post('/matchmaking/accept', [MatchmakingController::class, 'acceptRequest'])->name('matchmaking.accept');
        Route::post('/matchmaking/decline', [MatchmakingController::class, 'declineRequest'])->name('matchmaking.decline');

        Route::post('/gamification/acknowledge-level', [GamificationController::class, 'acknowledgeLevel'])->name('gamification.acknowledge-level');
        Route::get('/gamification/referrals', [GamificationController::class, 'referralStats'])->name('gamification.referrals');
        Route::get('/gamification/store/catalog', [GamificationController::class, 'storeCatalog'])->name('gamification.store.catalog');
        Route::post('/gamification/store/redeem', [GamificationController::class, 'redeem'])->name('gamification.store.redeem');
        Route::post('/appointments/{id}/apply-voucher', [GamificationController::class, 'applyVoucher'])->name('appointments.apply-voucher');
    });
});

Route::middleware('auth')->group(function () {
    Route::post('/bookings', [BookingController::class, 'store'])->name('bookings.store');
    Route::get('/bookings/slots/{teacherId}', [BookingController::class, 'slots']);
    Route::delete('/bookings/{id}', [BookingController::class, 'cancel']);
    Route::delete('/appointments/{id}', [BookingController::class, 'destroy']);
    Route::post('/feedback', [FeedbackController::class, 'store'])->name('feedback.store');
    Route::post('/off-platform-reports', [OffPlatformReportController::class, 'store'])->name('off-platform-reports.store');
    Route::post('/auth/google/disconnect', [GoogleOAuthController::class, 'disconnect'])->name('google.disconnect');
    Route::get('/telegram/connect', TelegramConnectController::class)
        ->middleware('signed')
        ->name('telegram.connect');
    Route::post('/voucher/validate', [PupilPackageController::class, 'validateVoucher'])->name('voucher.validate');
    Route::get('/integrations/writing-mentor/launch', [WritingMentorController::class, 'launch'])->name('integrations.writing-mentor.launch');
});

Route::get('/credential/{id}', [GamificationController::class, 'showCredential'])->name('credential.show');

Route::get('/auth/google', [GoogleOAuthController::class, 'redirect']);
Route::get('/auth/google/callback', [GoogleOAuthController::class, 'callback']);
Route::get('/auth/google/handoff', [GoogleOAuthController::class, 'handoff'])->name('google.handoff');
Route::get('/sso/{token}', [PartnerSsoController::class, 'consume'])->name('partner.sso.consume');
Route::get('/auth/google/handoff', [GoogleOAuthController::class, 'handoff'])->name('google.handoff');

require __DIR__.'/settings.php';
