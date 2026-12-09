<?php

namespace App\Http\Middleware;

use App\Models\Appointment;
use App\Models\PartnerOrganization;
use App\Models\PupilPackage;
use App\Models\SupportMessage;
use App\Services\StreakService;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $userShared = null;

        if ($user) {
            $user->load('learningCenter:id,name,partner_code');
            if ($user->role === 'teacher') {
                $user->load('teacherProfile');
            } elseif ($user->role === 'pupil') {
                $user->load('pupilProfile');
            }
            $userArray = $user->toArray();
            $userArray['needs_learning_center_selection'] = $user->needsLearningCenterSelection();
            $userArray['is_learning_center_locked'] = $user->isLearningCenterLocked();
            if (! in_array($user->role, ['admin', 'partner'], true)) {
                $userArray['streak_count'] = StreakService::calculateForUser($user);
            }
            $userShared = $userArray;
        }

        $onboardingLearningCenters = ($user && $user->needsLearningCenterSelection())
            ? PartnerOrganization::where('status', 'active')
                ->orderBy('name')
                ->get(['id', 'name', 'partner_code'])
            : [];

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'locale' => app()->getLocale(),
            'auth' => [
                'user' => $userShared,
                'pending_requests_count' => ($user && $user->role === 'teacher')
                    ? Appointment::where('teacher_id', $user->id)->where('status', 'pending')->count()
                    : 0,
                'pending_verifications_count' => ($user && $user->role === 'admin')
                    ? (function () {
                        try {
                            return Appointment::where('status', 'accepted')->count() + PupilPackage::where('payment_status', 'verifying')->count();
                        } catch (\Throwable) {
                            return Appointment::where('status', 'accepted')->count();
                        }
                    })()
                    : 0,
                'unread_support_count' => $user
                    ? ($user->role === 'admin'
                        ? SupportMessage::where('is_read_by_admin', false)->count()
                        : SupportMessage::where('user_id', $user->id)->where('is_read_by_user', false)->count())
                    : 0,
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
            'onboardingLearningCenters' => $onboardingLearningCenters,
            'google_register' => $request->session()->get('google_register'),
            'telegram_register' => $request->session()->get('telegram_register'),
            'integrations' => [
                'writing_mentor_enabled' => (bool) config('monetization.writing_mentor.enabled', false),
            ],
            'payment' => [
                'card_number' => (string) config('services.humo.card_number'),
                'card_holder' => (string) config('services.humo.card_holder'),
                'bot_username' => (string) config('services.telegram.bot_username', 'ConvomateAdminBot'),
                'qr_svg' => (function () {
                    try {
                        $card = (string) config('services.humo.card_number');
                        if (empty($card)) {
                            return null;
                        }

                        $bookingUrl = url('/pupil/bookings');

                        return Cache::rememberForever('payment_qr_svg:'.md5($card.'|'.$bookingUrl), function () use ($bookingUrl) {
                            $renderer = new ImageRenderer(
                                new RendererStyle(200, 1),
                                new SvgImageBackEnd
                            );

                            return (new Writer($renderer))->writeString($bookingUrl);
                        });
                    } catch (\Throwable) {
                        return null;
                    }
                })(),
            ],
        ];

    }
}
