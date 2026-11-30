<?php

namespace App\Http\Controllers;

use App\Models\PartnerExternalUser;
use App\Models\PartnerOrganization;
use App\Models\User;
use App\Services\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;

class PartnerSsoController extends Controller
{
    /**
     * Consume a one-time CRM SSO token and start an authenticated session on the center portal.
     */
    public function consume(Request $request, string $token): RedirectResponse
    {
        $payload = Cache::pull("crm_sso:{$token}");

        if (! is_array($payload) || empty($payload['user_id']) || empty($payload['org_id'])) {
            return redirect()->route('login')->with('error', 'Your CRM launch link has expired or already been used.');
        }

        $tenantContext = app(TenantContext::class);
        if ($tenantContext->isTenantPortal() && (string) $payload['org_id'] !== (string) $tenantContext->id()) {
            abort(403, 'SSO token does not belong to this learning center portal.');
        }

        $organization = PartnerOrganization::find($payload['org_id']);
        if (! $organization || ! $organization->isActive()) {
            return redirect()->route('login')->with('error', 'This learning center is currently unavailable.');
        }

        if (! empty($payload['external_user_id'])) {
            $externalUser = PartnerExternalUser::find($payload['external_user_id']);
            if (! $externalUser || ! $externalUser->is_active) {
                return redirect()->route('login')->with('error', 'Your access for this learning center has been revoked.');
            }
        }

        $user = User::find($payload['user_id']);
        if (! $user) {
            return redirect()->route('login')->with('error', 'User account could not be found.');
        }

        Auth::login($user);
        $request->session()->regenerate();

        $redirectTo = trim((string) ($payload['redirect_to'] ?? '/dashboard'));
        if ($redirectTo === '' || ! str_starts_with($redirectTo, '/') || str_starts_with($redirectTo, '//')) {
            $redirectTo = '/dashboard';
        }

        return redirect($redirectTo);
    }
}
