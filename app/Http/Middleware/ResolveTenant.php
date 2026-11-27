<?php

namespace App\Http\Middleware;

use App\Models\PartnerOrganization;
use App\Services\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class ResolveTenant
{
    /**
     * Reserved subdomains that belong to ConvoMate's own platform infrastructure.
     *
     * @var array<int, string>
     */
    private const RESERVED_SUBDOMAINS = [
        'www',
        'beta',
        'api',
        'admin',
        'mail',
        'webmail',
        'ftp',
        'rvs',
        'staging',
    ];

    public function __construct(
        protected TenantContext $tenantContext,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $host = strtolower($request->getHost());
        $this->tenantContext->set(null);

        if ($this->isCentralHost($host)) {
            return $next($request);
        }

        $organization = $this->resolveByHost($host);

        if (! $organization || ! $organization->isPortalActive()) {
            abort(404, 'Learning center portal not found or currently inactive.');
        }

        $this->tenantContext->set($organization);

        return $next($request);
    }

    protected function isCentralHost(string $host): bool
    {
        if (in_array($host, ['localhost', '127.0.0.1', '::1', 'convomate.uz', 'www.convomate.uz', 'beta.convomate.uz'], true)) {
            return true;
        }

        $appHost = strtolower((string) parse_url((string) config('app.url'), PHP_URL_HOST));
        if ($appHost !== '' && $host === $appHost) {
            return true;
        }

        if (str_ends_with($host, '.convomate.uz')) {
            $slug = substr($host, 0, -strlen('.convomate.uz'));
            if (in_array($slug, self::RESERVED_SUBDOMAINS, true)) {
                return true;
            }
        }

        return false;
    }

    protected function resolveByHost(string $host): ?PartnerOrganization
    {
        $cacheKey = "tenant_host:{$host}";

        $resolver = function () use ($host): ?PartnerOrganization {
            if (str_ends_with($host, '.convomate.uz')) {
                $slug = substr($host, 0, -strlen('.convomate.uz'));
                if ($slug !== '' && ! str_contains($slug, '.')) {
                    $bySlug = PartnerOrganization::where('slug', $slug)->first();
                    if ($bySlug) {
                        return $bySlug;
                    }
                }
            }

            if (str_ends_with($host, '.localhost')) {
                $slug = substr($host, 0, -strlen('.localhost'));
                if ($slug !== '' && ! str_contains($slug, '.')) {
                    $bySlug = PartnerOrganization::where('slug', $slug)->first();
                    if ($bySlug) {
                        return $bySlug;
                    }
                }
            }

            return PartnerOrganization::where('custom_domain', $host)->first();
        };

        if (app()->environment('testing')) {
            return $resolver();
        }

        return Cache::remember($cacheKey, now()->addMinutes(5), $resolver);
    }
}
