<?php

namespace App\Http\Middleware;

use App\Models\PartnerOrganization;
use App\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthenticatePartnerApiKey
{
    public function __construct(
        protected TenantContext $tenantContext,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $plainKey = trim((string) ($request->header('X-Partner-Api-Key') ?: $request->bearerToken() ?: ''));

        if ($plainKey === '') {
            return response()->json([
                'message' => 'Missing partner API key.',
            ], 401);
        }

        $hash = hash('sha256', $plainKey);
        $organization = PartnerOrganization::where('api_key_hash', $hash)->first();

        if (! $organization) {
            return response()->json([
                'message' => 'Invalid partner API key.',
            ], 401);
        }

        if (! $organization->isActive()) {
            return response()->json([
                'message' => 'Learning center organization is not active.',
            ], 403);
        }

        $request->attributes->set('partner_organization', $organization);
        $this->tenantContext->set($organization);

        return $next($request);
    }
}
