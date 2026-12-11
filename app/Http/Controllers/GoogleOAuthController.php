<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\GoogleOAuthService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Laravel\Socialite\Facades\Socialite;

class GoogleOAuthController extends Controller
{
    /**
     * Redirect the user to the Google authentication page.
     */
    public function redirect(Request $request)
    {
        $isCalendar = $request->boolean('calendar') || $request->has('connect_calendar');

        if ($request->filled('tma_token')) {
            $tmaToken = (string) $request->query('tma_token');
            if (Cache::has("telegram_google_handoff:{$tmaToken}")) {
                session([
                    'pending_tma_token' => $tmaToken,
                    'tma_force_account_login' => ! $isCalendar,
                ]);
            }
        } else {
            session()->forget(['pending_tma_token', 'tma_force_account_login']);
        }

        if ($isCalendar) {
            return Socialite::driver('google')
                ->scopes([
                    'openid',
                    'profile',
                    'email',
                    'https://www.googleapis.com/auth/calendar.events',
                ])
                ->with([
                    'access_type' => 'offline',
                    'prompt' => 'consent select_account',
                    'include_granted_scopes' => 'true',
                ])
                ->redirect();
        }

        return Socialite::driver('google')
            ->scopes(['openid', 'profile', 'email'])
            ->with([
                'access_type' => 'offline',
                'prompt' => 'select_account',
                'include_granted_scopes' => 'true',
            ])
            ->redirect();
    }

    /**
     * Obtain the user information from Google.
     */
    public function callback(Request $request)
    {
        try {
            $googleUser = Socialite::driver('google')->user();
            $user = Auth::user();
            $tmaToken = session('pending_tma_token');
            $forceTmaAccountLogin = (bool) $request->session()->pull('tma_force_account_login', false);

            $approvedScopes = $googleUser->approvedScopes ?? [];
            $hasCalendarScope = false;
            foreach ($approvedScopes as $scope) {
                if (str_contains($scope, 'calendar')) {
                    $hasCalendarScope = true;
                    break;
                }
            }

            // A Telegram Mini App Google sign-in always authenticates the Gmail selected in OAuth,
            // never reusing an unrelated stale session (e.g., Admin) that happened to be open in Chrome.
            if ($user && $tmaToken && $forceTmaAccountLogin && ! $hasCalendarScope) {
                Auth::logout();
                $user = null;
            }

            if (! $user) {
                // Try to find existing user by email
                $existingUser = User::whereRaw('LOWER(email) = ?', [mb_strtolower((string) $googleUser->getEmail())])->first();
                if ($existingUser) {
                    $refreshToken = $googleUser->refreshToken ?? $existingUser->google_refresh_token;
                    $isConnected = (bool) ($refreshToken && ($hasCalendarScope || $existingUser->google_connected));

                    $mergedScopes = array_values(array_unique(array_merge(
                        $existingUser->google_scopes ?? [],
                        $approvedScopes
                    )));

                    $updatePayload = [
                        'google_connected' => $isConnected,
                        'google_scopes' => $mergedScopes,
                    ];

                    if ($refreshToken) {
                        $updatePayload['google_refresh_token'] = $refreshToken;
                    }

                    // Only overwrite google_access_token if the incoming token contains calendar scope,
                    // or if the user doesn't have calendar connected. This prevents a basic Google login
                    // from downgrading an active calendar connection with a token lacking calendar permissions.
                    if ($hasCalendarScope || ! $existingUser->google_connected) {
                        $updatePayload['google_access_token'] = $googleUser->token;
                        $updatePayload['google_token_expires_at'] = now()->addSeconds($googleUser->expiresIn);
                    }

                    $existingUser->update($updatePayload);

                    Auth::login($existingUser, remember: true);

                    if ($tmaToken) {
                        return $this->completeTmaHandoff($existingUser, (string) $tmaToken);
                    }

                    return redirect()->intended(route('dashboard'))->with('success', 'Logged in with Google successfully.');
                }

                // New user - store in session for registration prefill and verification bypass
                session([
                    'google_register' => [
                        'email' => $googleUser->getEmail(),
                        'name' => $googleUser->getName(),
                        'google_id' => $googleUser->getId(),
                        'google_token' => $googleUser->token,
                        'google_refresh_token' => $googleUser->refreshToken,
                        'google_expires_in' => $googleUser->expiresIn,
                        'scopes' => $approvedScopes,
                    ],
                ]);

                return redirect()->route('register')->with('info', 'Google authenticated successfully. Please complete your registration details.');
            }

            // Connection flow for authenticated user (Incremental Calendar Authorization)
            $refreshToken = $googleUser->refreshToken ?? $user->google_refresh_token;
            $mergedScopes = array_values(array_unique(array_merge(
                $user->google_scopes ?? [],
                $approvedScopes
            )));

            $updatePayload = [
                'google_connected' => (bool) ($refreshToken && ($hasCalendarScope || $user->google_connected)),
                'google_scopes' => $mergedScopes,
            ];

            if ($refreshToken) {
                $updatePayload['google_refresh_token'] = $refreshToken;
            }

            if ($hasCalendarScope || ! $user->google_connected) {
                $updatePayload['google_access_token'] = $googleUser->token;
                $updatePayload['google_token_expires_at'] = now()->addSeconds($googleUser->expiresIn);
            }

            $user->update($updatePayload);

            if ($tmaToken) {
                return $this->completeTmaHandoff($user, (string) $tmaToken);
            }

            return redirect()->route('dashboard')->with('success', 'Google Calendar connected successfully.');
        } catch (\Exception $e) {
            $redirectRoute = Auth::check() ? 'dashboard' : 'login';

            return redirect()->route($redirectRoute)->with('error', 'Google authentication failed: '.$e->getMessage());
        }
    }

    /**
     * Attach the pending Telegram Mini App identity to an authenticated user and direct them back to Telegram.
     */
    protected function completeTmaHandoff(User $user, string $token)
    {
        session()->forget('pending_tma_token');
        $handoff = Cache::pull("telegram_google_handoff:{$token}");

        if (! is_array($handoff) || empty($handoff['telegram_chat_id'])) {
            return redirect()->route('dashboard')->with('success', 'Logged in with Google successfully.');
        }

        $telegramChatId = (string) $handoff['telegram_chat_id'];
        $telegramUsername = $handoff['telegram_username'] ?? null;

        $claimedElsewhere = User::where('telegram_chat_id', $telegramChatId)
            ->where('id', '!=', $user->id)
            ->exists();

        if ($claimedElsewhere) {
            return redirect()->route('telegram.google-connected')
                ->with('error', 'This Telegram account is already linked to a different ConvoMate account.');
        }

        $user->update([
            'telegram_chat_id' => $telegramChatId,
            'telegram_username' => $telegramUsername ?: $user->telegram_username,
        ]);

        return redirect()->route('telegram.google-connected')
            ->with('success', 'Your Google and Telegram accounts are now connected!');
    }

    /**
     * Disconnect Google Calendar for the authenticated user and revoke remote access.
     */
    public function disconnect(Request $request, GoogleOAuthService $oauthService)
    {
        $user = Auth::user();
        if ($user) {
            $oauthService->revokeUserAccess($user);

            $user->update([
                'google_connected' => false,
                'google_access_token' => null,
                'google_refresh_token' => null,
                'google_token_expires_at' => null,
                'google_scopes' => null,
            ]);
        }

        return back()->with('success', 'Google Calendar disconnected successfully.');
    }
}
