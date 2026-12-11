<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureMonetizationFeatureEnabled
{
    /**
     * Abort with 403 when a gated monetization track is disabled by configuration.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, string $feature): Response
    {
        $enabled = match ($feature) {
            'partner_pass' => (bool) config('monetization.partner_pass_enabled', false),
            'prepaid_vouchers' => (bool) config('monetization.prepaid_vouchers_enabled', false),
            default => false,
        };

        if (! $enabled) {
            abort(403, 'This feature is currently disabled.');
        }

        return $next($request);
    }
}
