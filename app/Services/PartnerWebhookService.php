<?php

namespace App\Services;

use App\Jobs\DispatchPartnerWebhookJob;
use App\Models\PartnerOrganization;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PartnerWebhookService
{
    /**
     * Queue a signed outbound webhook event to an active learning center CRM endpoint.
     *
     * @param  array<string, mixed>  $data
     */
    public function dispatchEvent(PartnerOrganization|string|null $organizationOrId, string $event, array $data): bool
    {
        $organization = $organizationOrId instanceof PartnerOrganization
            ? $organizationOrId
            : ($organizationOrId ? PartnerOrganization::find($organizationOrId) : null);

        if (! $organization || ! $organization->isActive() || empty($organization->webhook_url)) {
            return false;
        }

        if (! $this->isDeliverableWebhookUrl($organization->webhook_url)) {
            return false;
        }

        $payload = [
            'event' => $event,
            'event_id' => (string) Str::uuid(),
            'organization_id' => $organization->id,
            'timestamp' => now()->toIso8601String(),
            'data' => $data,
        ];

        $dispatch = function () use ($organization, $event, $payload): void {
            DispatchPartnerWebhookJob::dispatch($organization->id, $event, $payload);
        };

        if (DB::transactionLevel() > 0) {
            DB::afterCommit($dispatch);
        } else {
            $dispatch();
        }

        return true;
    }

    /**
     * Generate and persist a new CRM API key (returning plain secret once).
     *
     * @return array{plain_key: string, prefix: string}
     */
    public function rotateApiKey(PartnerOrganization $organization): array
    {
        $plainKey = 'cm_live_'.Str::random(40);
        $prefix = substr($plainKey, 0, 14).'...';

        $organization->update([
            'api_key_hash' => hash('sha256', $plainKey),
            'api_key_prefix' => $prefix,
        ]);

        return [
            'plain_key' => $plainKey,
            'prefix' => $prefix,
        ];
    }

    /**
     * Generate and persist a new HMAC-SHA256 webhook signing secret.
     */
    public function rotateWebhookSecret(PartnerOrganization $organization): string
    {
        $secret = 'whsec_'.Str::random(40);

        $organization->update([
            'webhook_secret' => $secret,
        ]);

        return $secret;
    }

    public function isDeliverableWebhookUrl(string $url): bool
    {
        $parsed = parse_url(trim($url));
        if (! is_array($parsed) || empty($parsed['scheme']) || empty($parsed['host'])) {
            return false;
        }

        $scheme = strtolower($parsed['scheme']);
        if (! in_array($scheme, ['http', 'https'], true)) {
            return false;
        }

        $host = strtolower($parsed['host']);
        if ($host === '169.254.169.254' || $host === 'metadata.google.internal') {
            return false;
        }

        if (app()->isProduction() && $scheme !== 'https') {
            return false;
        }

        return true;
    }
}
