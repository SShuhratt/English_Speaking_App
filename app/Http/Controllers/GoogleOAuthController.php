<?php

namespace App\Http\Controllers;

use App\Models\PartnerOrganization;
use App\Models\PartnerOrganizationTeacher;
use App\Models\User;
use App\Services\GoogleOAuthService;
use App\Services\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Throwable;

class GoogleOAuthController extends Controller
{
    /**
     * Redirect the user to the Google authentication page.
     */
    public function redirect(Request $request)
    {
        $isCalendar = $request->boolean('calendar') || $request->has('connect_calendar');
        $scopes = $isCalendar
            ? ['openid', 'profile', 'email', 'https://www.googleapis.com/auth/calendar.events']
            : ['openid', 'profile', 'email'];

        $params = [
            'access_type' => 'offline',
            'prompt' => $isCalendar ? 'consent select_account' : 'select_account',
            'include_granted_scopes' => 'true',
        ];

        $tenantContext = app(TenantContext::class);
        if ($tenantContext->isTenantPortal()) {
            $org = $tenantContext->get();
            $nonce = Str::random(32);
            $returnOrigin = $request->getSchemeAndHttpHost();

            Cache::put("oauth_tenant_nonce:{$nonce}", [
                'org_id' => $org->id,
                'return_origin' => $returnOrigin,
                'calendar' => $isCalendar,
                'user_id' => Auth::id(),
            ], now()->addMinutes(10));

            $encryptedState = Crypt::encryptString(json_encode([
                'mode' => 'tenant_handoff',
                'nonce' => $nonce,
                'org_id' => $org->id,
                'return_origin' => $returnOrigin,
                'calendar' => $isCalendar,
                'user_id' => Auth::id(),
            ], JSON_THROW_ON_ERROR));

            $redirectResponse = Socialite::driver('google')
                ->stateless()
                ->redirectUrl($this->resolveCentralCallbackUrl($request))
                ->scopes($scopes)
                ->with($params)
                ->redirect();

            $targetUrl = $redirectResponse->getTargetUrl();
            $separator = str_contains($targetUrl, '?') ? '&' : '?';

            return redirect()->away($targetUrl.$separator.'state='.urlencode($encryptedState));
        }

        return Socialite::driver('google')
            ->scopes($scopes)
            ->with($params)
            ->redirect();
    }

    /**
     * Obtain the user information from Google.
     */
    public function callback(Request $request)
    {
        $tenantState = $this->extractTenantState($request);
        if ($tenantState !== null) {
            return $this->handleTenantCallback($request, $tenantState);
        }

        try {
            $googleUser = Socialite::driver('google')->user();
            $user = Auth::user();

            $approvedScopes = $googleUser->approvedScopes ?? [];
            $hasCalendarScope = $this->hasCalendarScope($approvedScopes);

            if (! $user) {
                $existingUser = User::where('email', $googleUser->getEmail())->first();
                if ($existingUser) {
                    $this->syncGoogleUserTokens($existingUser, $googleUser, $approvedScopes, $hasCalendarScope);
                    Auth::login($existingUser);

                    return redirect()->intended(route('dashboard'))->with('success', 'Logged in with Google successfully.');
                }

                session([
                    'google_register' => $this->buildGoogleRegisterSession($googleUser, $approvedScopes),
                ]);

                return redirect()->route('register')->with('info', 'Google authenticated successfully. Please complete your registration details.');
            }

            $this->syncGoogleUserTokens($user, $googleUser, $approvedScopes, $hasCalendarScope);

            return redirect()->route('dashboard')->with('success', 'Google Calendar connected successfully.');
        } catch (\Exception $e) {
            $redirectRoute = Auth::check() ? 'dashboard' : 'login';

            return redirect()->route($redirectRoute)->with('error', 'Google authentication failed: '.$e->getMessage());
        }
    }

    /**
     * Consume a short-lived single-use OAuth handoff token on a tenant portal domain.
     */
    public function handoff(Request $request): RedirectResponse
    {
        $tenantContext = app(TenantContext::class);
        if (! $tenantContext->isTenantPortal()) {
            abort(404);
        }

        $token = (string) $request->query('token', '');
        if ($token === '') {
            return redirect()->route('login')->with('error', 'Google authentication handoff token is missing.');
        }

        $payload = Cache::pull("oauth_handoff:{$token}");
        if (! is_array($payload) || (string) ($payload['org_id'] ?? '') !== (string) $tenantContext->id()) {
            return redirect()->route('login')->with('error', 'Your Google sign-in link has expired or does not belong to this portal.');
        }

        if (! empty($payload['google_register']) && is_array($payload['google_register'])) {
            $request->session()->put('google_register', $payload['google_register']);

            return redirect()->route('register')->with(
                'info',
                (string) ($payload['flash_message'] ?? 'Google authenticated successfully. Please complete your registration details.')
            );
        }

        $user = ! empty($payload['user_id']) ? User::find($payload['user_id']) : null;
        if (! $user) {
            return redirect()->route('login')->with('error', 'Unable to locate user account for Google sign-in.');
        }

        Auth::login($user);
        $request->session()->regenerate();

        $redirectTo = $this->sanitizeRelativeRedirect((string) ($payload['redirect_to'] ?? '/dashboard'));

        return redirect($redirectTo)->with(
            'success',
            (string) ($payload['flash_message'] ?? 'Logged in with Google successfully.')
        );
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

    /**
     * Resolve central callback URI used across all tenant subdomains and custom domains.
     */
    protected function resolveCentralCallbackUrl(Request $request): string
    {
        $centralRedirect = config('services.google.central_redirect');
        if (is_string($centralRedirect) && $centralRedirect !== '') {
            return $centralRedirect;
        }

        $configured = (string) config('services.google.redirect', '/auth/google/callback');
        if (str_starts_with($configured, 'http://') || str_starts_with($configured, 'https://')) {
            return $configured;
        }

        $appUrl = rtrim((string) config('app.url'), '/');
        if ($appUrl !== '') {
            return $appUrl.'/'.ltrim($configured, '/');
        }

        return $request->getSchemeAndHttpHost().'/auth/google/callback';
    }

    /**
     * @return array<string, mixed>|null
     */
    protected function extractTenantState(Request $request): ?array
    {
        $rawState = $request->query('state');
        if (! is_string($rawState) || $rawState === '') {
            return null;
        }

        try {
            $decrypted = Crypt::decryptString($rawState);
            $decoded = json_decode($decrypted, true);

            if (is_array($decoded) && ($decoded['mode'] ?? null) === 'tenant_handoff') {
                return $decoded;
            }
        } catch (Throwable) {
            return null;
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $state
     */
    protected function handleTenantCallback(Request $request, array $state): RedirectResponse
    {
        $returnOrigin = rtrim((string) ($state['return_origin'] ?? ''), '/');
        $nonce = (string) ($state['nonce'] ?? '');
        $storedNonce = $nonce !== '' ? Cache::pull("oauth_tenant_nonce:{$nonce}") : null;

        if (
            ! is_array($storedNonce)
            || (string) ($storedNonce['org_id'] ?? '') !== (string) ($state['org_id'] ?? '')
            || $returnOrigin === ''
        ) {
            $fallback = $returnOrigin !== '' ? $returnOrigin.'/login' : route('login');

            return redirect()->away($fallback)->with('error', 'Google authentication state expired or was invalid. Please try again.');
        }

        $org = PartnerOrganization::find($state['org_id'] ?? null);
        if (! $org || ! $org->isPortalActive()) {
            return redirect()->away($returnOrigin.'/login')->with('error', 'Learning center portal is currently unavailable.');
        }

        try {
            $centralCallback = $this->resolveCentralCallbackUrl($request);
            $googleUser = Socialite::driver('google')
                ->stateless()
                ->redirectUrl($centralCallback)
                ->user();

            $approvedScopes = $googleUser->approvedScopes ?? [];
            $hasCalendarScope = $this->hasCalendarScope($approvedScopes);

            $handoffToken = Str::random(48);

            // Logged-in calendar connection initiated from tenant host
            if (! empty($storedNonce['user_id'])) {
                $user = User::find($storedNonce['user_id']);
                if (! $user) {
                    return redirect()->away($returnOrigin.'/login')->with('error', 'User account not found.');
                }

                $this->syncGoogleUserTokens($user, $googleUser, $approvedScopes, $hasCalendarScope);

                Cache::put("oauth_handoff:{$handoffToken}", [
                    'org_id' => $org->id,
                    'user_id' => $user->id,
                    'redirect_to' => '/dashboard',
                    'flash_message' => 'Google Calendar connected successfully.',
                ], now()->addSeconds(30));

                return redirect()->away("{$returnOrigin}/auth/google/handoff?token={$handoffToken}");
            }

            // Existing user sign-in on tenant portal
            $existingUser = User::where('email', mb_strtolower((string) $googleUser->getEmail()))->first();
            if ($existingUser) {
                if (! $this->isUserAllowedOnTenant($existingUser, $org)) {
                    return redirect()->away($returnOrigin.'/login')->with(
                        'error',
                        'This Google account does not belong to this learning center portal.'
                    );
                }

                $this->syncGoogleUserTokens($existingUser, $googleUser, $approvedScopes, $hasCalendarScope);

                Cache::put("oauth_handoff:{$handoffToken}", [
                    'org_id' => $org->id,
                    'user_id' => $existingUser->id,
                    'redirect_to' => '/dashboard',
                    'flash_message' => 'Logged in with Google successfully.',
                ], now()->addSeconds(30));

                return redirect()->away("{$returnOrigin}/auth/google/handoff?token={$handoffToken}");
            }

            // New user registration handoff back to tenant /register (where B2B SaaS still requires invite_code)
            Cache::put("oauth_handoff:{$handoffToken}", [
                'org_id' => $org->id,
                'google_register' => $this->buildGoogleRegisterSession($googleUser, $approvedScopes),
                'redirect_to' => '/register',
                'flash_message' => $org->canSelfRegister()
                    ? 'Google authenticated successfully. Please complete your registration details.'
                    : 'Google authenticated. Please enter your center invite code to finish registration.',
            ], now()->addSeconds(30));

            return redirect()->away("{$returnOrigin}/auth/google/handoff?token={$handoffToken}");
        } catch (Throwable $e) {
            return redirect()->away($returnOrigin.'/login')->with('error', 'Google authentication failed: '.$e->getMessage());
        }
    }

    protected function isUserAllowedOnTenant(User $user, PartnerOrganization $org): bool
    {
        if ($user->role === 'admin') {
            return true;
        }

        if ($user->role === 'partner') {
            return $org->staffMemberships()
                ->where('user_id', $user->id)
                ->where('is_active', true)
                ->exists() || $org->director_user_id === $user->id;
        }

        if ($user->role === 'teacher') {
            return PartnerOrganizationTeacher::where('partner_organization_id', $org->id)
                ->where('teacher_id', $user->id)
                ->where('status', 'active')
                ->exists();
        }

        if ($org->isB2bSaas()) {
            return $user->partnerAttribution()
                ->where('partner_organization_id', $org->id)
                ->exists();
        }

        return true;
    }

    /**
     * @param  array<int, string>  $approvedScopes
     */
    protected function hasCalendarScope(array $approvedScopes): bool
    {
        foreach ($approvedScopes as $scope) {
            if (is_string($scope) && str_contains($scope, 'calendar')) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<int, string>  $approvedScopes
     */
    protected function syncGoogleUserTokens(User $user, mixed $googleUser, array $approvedScopes, bool $hasCalendarScope): void
    {
        $refreshToken = $googleUser->refreshToken ?? $user->google_refresh_token;
        $isConnected = (bool) ($refreshToken && ($hasCalendarScope || $user->google_connected));

        $mergedScopes = array_values(array_unique(array_merge(
            $user->google_scopes ?? [],
            $approvedScopes
        )));

        $updatePayload = [
            'google_connected' => $isConnected,
            'google_scopes' => $mergedScopes,
        ];

        if ($refreshToken) {
            $updatePayload['google_refresh_token'] = $refreshToken;
        }

        if ($hasCalendarScope || ! $user->google_connected) {
            $updatePayload['google_access_token'] = $googleUser->token;
            $updatePayload['google_token_expires_at'] = now()->addSeconds((int) ($googleUser->expiresIn ?? 3600));
        }

        $user->update($updatePayload);
    }

    /**
     * @param  array<int, string>  $approvedScopes
     * @return array<string, mixed>
     */
    protected function buildGoogleRegisterSession(mixed $googleUser, array $approvedScopes): array
    {
        return [
            'email' => $googleUser->getEmail(),
            'name' => $googleUser->getName(),
            'google_id' => $googleUser->getId(),
            'google_token' => $googleUser->token,
            'google_refresh_token' => $googleUser->refreshToken,
            'google_expires_in' => $googleUser->expiresIn,
            'scopes' => $approvedScopes,
        ];
    }

    protected function sanitizeRelativeRedirect(string $path): string
    {
        $trimmed = trim($path);
        if ($trimmed === '' || ! str_starts_with($trimmed, '/') || str_starts_with($trimmed, '//')) {
            return '/dashboard';
        }

        return $trimmed;
    }
}
