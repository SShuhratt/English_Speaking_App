<?php

namespace App\Jobs;

use App\Models\PartnerOrganization;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class DispatchPartnerWebhookJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    public int $timeout = 15;

    /**
     * @param  array<string, mixed>  $payload
     */
    public function __construct(
        public string $partnerOrganizationId,
        public string $event,
        public array $payload,
    ) {}

    /**
     * @return array<int, int>
     */
    public function backoff(): array
    {
        return [10, 30, 120, 600, 1800];
    }

    public function handle(): void
    {
        $organization = PartnerOrganization::find($this->partnerOrganizationId);
        if (! $organization || ! $organization->isActive() || empty($organization->webhook_url)) {
            return;
        }

        $body = json_encode($this->payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        $secret = (string) ($organization->webhook_secret ?? '');
        $signature = $secret !== '' ? 'sha256='.hash_hmac('sha256', $body, $secret) : '';

        $headers = [
            'Content-Type' => 'application/json',
            'X-ConvoMate-Event' => $this->event,
            'X-ConvoMate-Event-Id' => (string) ($this->payload['event_id'] ?? ''),
            'User-Agent' => 'ConvoMate-Webhooks/1.0',
        ];

        if ($signature !== '') {
            $headers['X-ConvoMate-Signature'] = $signature;
        }

        $response = Http::timeout(10)
            ->withHeaders($headers)
            ->withBody($body, 'application/json')
            ->post($organization->webhook_url);

        if ($response->failed()) {
            Log::warning('Partner webhook delivery failed', [
                'partner_organization_id' => $organization->id,
                'event' => $this->event,
                'status' => $response->status(),
            ]);

            $response->throw();
        }
    }
}
