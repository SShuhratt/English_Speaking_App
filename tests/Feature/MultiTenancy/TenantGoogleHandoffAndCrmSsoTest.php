<?php

namespace Tests\Feature\MultiTenancy;

use App\Jobs\DispatchPartnerWebhookJob;
use App\Models\PartnerAttribution;
use App\Models\PartnerOrganization;
use App\Models\PartnerOrganizationTeacher;
use App\Models\PartnerOrganizationUser;
use App\Models\PupilProfile;
use App\Models\TeacherAvailability;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Services\BookingService;
use App\Services\GamificationService;
use App\Services\GroupSessionService;
use App\Services\PartnerCommissionService;
use App\Services\PartnerWebhookService;
use App\Support\PlatformTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Laravel\Socialite\Contracts\Provider as SocialiteProvider;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as SocialiteUser;
use Mockery;
use Tests\TestCase;

class TenantGoogleHandoffAndCrmSsoTest extends TestCase
{
    use RefreshDatabase;

    private function createPartnerOrg(array $overrides = []): PartnerOrganization
    {
        return PartnerOrganization::create(array_merge([
            'name' => 'Registon Learning Center',
            'legal_name' => 'Registon Education MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'REGI'.strtoupper(substr(md5((string) microtime(true)), 0, 4)),
            'slug' => 'registon',
            'portal_enabled' => true,
            'billing_mode' => 'b2b_saas',
            'matchmaking_scope' => 'center_only',
            'allow_self_registration' => false,
            'commission_rate_bps' => 500,
            'status' => 'active',
            'webhook_url' => 'https://crm.registon.uz/webhooks/convomate',
            'webhook_secret' => 'whsec_test_secret_12345',
        ], $overrides));
    }

    public function test_central_google_oauth_handoff_authenticates_once_and_blocks_replay_or_cross_tenant(): void
    {
        $centerA = $this->createPartnerOrg(['slug' => 'registon']);
        $centerB = $this->createPartnerOrg(['slug' => 'everest']);

        $pupil = User::factory()->create([
            'role' => 'pupil',
            'email' => 'dilnoza@example.com',
            'google_connected' => false,
        ]);
        PupilProfile::create([
            'user_id' => $pupil->id,
            'age' => 20,
            'phone_number' => '+998901112233',
            'level' => 'upper-intermediate',
        ]);
        PartnerAttribution::create([
            'pupil_id' => $pupil->id,
            'partner_organization_id' => $centerA->id,
            'partner_code_used' => $centerA->partner_code,
            'attribution_source' => 'invite_code',
            'attributed_at' => now(),
        ]);

        config()->set('services.google.central_redirect', 'https://convomate.uz/auth/google/callback');

        $redirectResponse = $this->get('http://registon.convomate.uz/auth/google');
        $redirectResponse->assertRedirect();
        $googleAuthUrl = $redirectResponse->headers->get('Location');
        $this->assertNotNull($googleAuthUrl);

        parse_str((string) parse_url($googleAuthUrl, PHP_URL_QUERY), $googleQuery);
        $this->assertSame('https://convomate.uz/auth/google/callback', $googleQuery['redirect_uri'] ?? null);
        $this->assertNotEmpty($googleQuery['state'] ?? null);

        $redirectResponse2 = $this->get('http://registon.convomate.uz/auth/google');
        $redirectResponse2->assertRedirect();
        parse_str((string) parse_url((string) $redirectResponse2->headers->get('Location'), PHP_URL_QUERY), $googleQuery2);

        $fakeGoogleUser = new SocialiteUser;
        $fakeGoogleUser->map([
            'id' => 'google-sub-123',
            'name' => 'Dilnoza Karimova',
            'email' => 'dilnoza@example.com',
        ]);
        $fakeGoogleUser->token = 'ya29.fake-access-token';
        $fakeGoogleUser->refreshToken = '1//fake-refresh-token';
        $fakeGoogleUser->expiresIn = 3600;
        $fakeGoogleUser->approvedScopes = ['openid', 'profile', 'email'];

        $providerMock = Mockery::mock(SocialiteProvider::class);
        $providerMock->shouldReceive('stateless')->andReturnSelf();
        $providerMock->shouldReceive('redirectUrl')->with('https://convomate.uz/auth/google/callback')->andReturnSelf();
        $providerMock->shouldReceive('user')->twice()->andReturn($fakeGoogleUser);
        Socialite::shouldReceive('driver')->with('google')->andReturn($providerMock);

        $callbackResponse = $this->get('https://convomate.uz/auth/google/callback?code=fake-code&state='.urlencode((string) $googleQuery['state']));
        $callbackResponse->assertRedirect();
        $handoffUrl = $callbackResponse->headers->get('Location');
        $this->assertStringStartsWith('http://registon.convomate.uz/auth/google/handoff?token=', (string) $handoffUrl);

        parse_str((string) parse_url((string) $handoffUrl, PHP_URL_QUERY), $handoffQuery);
        $token = (string) ($handoffQuery['token'] ?? '');
        $this->assertNotEmpty($token);

        // Wrong tenant cannot consume Center A's handoff token cleanly
        $crossTenantResponse = $this->get("http://everest.convomate.uz/auth/google/handoff?token={$token}");
        $crossTenantResponse->assertRedirect('http://everest.convomate.uz/login');
        $this->assertGuest();

        // Consume second valid handoff token on Center A host
        $callbackResponse2 = $this->get('https://convomate.uz/auth/google/callback?code=fake-code&state='.urlencode((string) $googleQuery2['state']));
        $handoffUrl2 = (string) $callbackResponse2->headers->get('Location');

        $consumeResponse = $this->get($handoffUrl2);
        $consumeResponse->assertRedirect('/dashboard');
        $this->assertAuthenticatedAs($pupil);

        // Replay of the exact same handoff token must fail
        $this->post('http://registon.convomate.uz/logout');
        $replayResponse = $this->get($handoffUrl2);
        $replayResponse->assertRedirect('http://registon.convomate.uz/login');
        $this->assertGuest();
    }

    public function test_crm_api_sso_launch_user_sync_and_revoke_lifecycle(): void
    {
        $center = $this->createPartnerOrg(['slug' => 'modmeacademy']);
        $otherCenter = $this->createPartnerOrg(['slug' => 'otheracademy']);

        $plainKey = app(PartnerWebhookService::class)->rotateApiKey($center)['plain_key'];

        // Missing or wrong key -> 401
        $this->postJson('/api/v1/partner/sso-launch', [])->assertStatus(401);
        $this->withHeader('X-Partner-Api-Key', 'wrong-key')
            ->postJson('/api/v1/partner/sso-launch', [])
            ->assertStatus(401);

        // Valid SSO launch creates user, attribution, external mapping, and returns portal launch URL
        $ssoResponse = $this->withHeader('X-Partner-Api-Key', $plainKey)
            ->postJson('https://convomate.uz/api/v1/partner/sso-launch', [
                'external_id' => 'modme_stu_1001',
                'email' => 'kamron.crm@example.com',
                'full_name' => 'Kamron CRM Student',
                'phone_number' => '+998901234567',
                'role' => 'pupil',
                'level' => 'advanced',
                'redirect_to' => '/pupil/teachers',
            ]);

        $ssoResponse->assertOk()
            ->assertJsonPath('expires_in', 300)
            ->assertJsonPath('external_id', 'modme_stu_1001')
            ->assertJsonPath('role', 'pupil');

        $launchUrl = (string) $ssoResponse->json('launch_url');
        $this->assertStringStartsWith('https://modmeacademy.convomate.uz/sso/', $launchUrl);

        $pupil = User::where('email', 'kamron.crm@example.com')->firstOrFail();
        $this->assertDatabaseHas('partner_external_users', [
            'partner_organization_id' => $center->id,
            'user_id' => $pupil->id,
            'external_id' => 'modme_stu_1001',
            'is_active' => true,
        ]);
        $this->assertDatabaseHas('partner_attributions', [
            'partner_organization_id' => $center->id,
            'pupil_id' => $pupil->id,
            'attribution_source' => 'crm_sso',
        ]);

        $token = basename((string) parse_url($launchUrl, PHP_URL_PATH));

        // Consuming SSO on wrong tenant portal fails 403 without logging in
        $this->get("https://otheracademy.convomate.uz/sso/{$token}")->assertForbidden();
        $this->assertGuest();

        // Issue fresh token and consume on matching tenant portal
        $launchUrl2 = (string) $this->withHeader('X-Partner-Api-Key', $plainKey)
            ->postJson('https://convomate.uz/api/v1/partner/sso-launch', [
                'external_id' => 'modme_stu_1001',
                'email' => 'kamron.crm@example.com',
                'full_name' => 'Kamron CRM Student',
                'redirect_to' => '/pupil/teachers',
            ])->json('launch_url');

        $this->get($launchUrl2)->assertRedirect('/pupil/teachers');
        $this->assertAuthenticatedAs($pupil);

        // Batch sync student + center-only teacher
        $syncResponse = $this->withHeader('X-Partner-Api-Key', $plainKey)
            ->postJson('/api/v1/partner/users/sync', [
                'users' => [
                    [
                        'external_id' => 'modme_tch_2001',
                        'email' => 'crm.teacher@example.com',
                        'full_name' => 'CRM IELTS Coach',
                        'role' => 'teacher',
                    ],
                ],
            ]);

        $syncResponse->assertOk()
            ->assertJsonPath('synced', 1)
            ->assertJsonPath('deactivated', 0);

        $teacher = User::where('email', 'crm.teacher@example.com')->firstOrFail();
        $this->assertSame('center_only', $teacher->teacherProfile->visibility_scope);
        $this->assertDatabaseHas('partner_organization_teachers', [
            'partner_organization_id' => $center->id,
            'teacher_id' => $teacher->id,
            'status' => 'active',
        ]);

        // Revoking teacher & pupil removes center membership while preserving User row
        $this->withHeader('X-Partner-Api-Key', $plainKey)
            ->deleteJson('/api/v1/partner/users/modme_tch_2001')
            ->assertOk()
            ->assertJsonPath('status', 'revoked');

        $this->assertDatabaseHas('partner_organization_teachers', [
            'partner_organization_id' => $center->id,
            'teacher_id' => $teacher->id,
            'status' => 'inactive',
        ]);
        $this->assertDatabaseHas('users', ['id' => $teacher->id]);

        $this->withHeader('X-Partner-Api-Key', $plainKey)
            ->deleteJson('/api/v1/partner/users/modme_stu_1001')
            ->assertOk();

        $this->assertDatabaseMissing('partner_attributions', [
            'partner_organization_id' => $center->id,
            'pupil_id' => $pupil->id,
        ]);
    }

    public function test_outbound_webhooks_are_queued_and_signed_with_hmac_sha256_on_session_lifecycle(): void
    {
        Queue::fake();

        $center = $this->createPartnerOrg([
            'slug' => 'webhookcenter',
            'billing_mode' => 'b2b_saas',
            'webhook_url' => 'https://crm.webhookcenter.uz/events',
            'webhook_secret' => 'whsec_super_secret_key',
        ]);

        $teacher = User::factory()->create(['role' => 'teacher']);
        TeacherProfile::create([
            'user_id' => $teacher->id,
            'age' => 29,
            'phone_number' => '+998901234567',
            'overall_level' => 'CEFR C2',
            'speaking_band' => 8.5,
            'price' => 90000,
            'is_verified' => true,
            'visibility_scope' => 'public',
        ]);

        $start = PlatformTime::localNow()->addDays(2)->setTime(15, 0, 0);
        TeacherAvailability::create([
            'teacher_id' => $teacher->id,
            'type' => 'recurring',
            'day_of_week' => strtolower($start->format('l')),
            'start_time' => '13:00:00',
            'end_time' => '18:00:00',
            'is_active' => true,
        ]);

        PartnerOrganizationTeacher::create([
            'partner_organization_id' => $center->id,
            'teacher_id' => $teacher->id,
            'status' => 'active',
        ]);

        $pupil = User::factory()->create(['role' => 'pupil']);
        PupilProfile::create([
            'user_id' => $pupil->id,
            'age' => 21,
            'phone_number' => '+998901112233',
            'level' => 'upper-intermediate',
        ]);
        PartnerAttribution::create([
            'pupil_id' => $pupil->id,
            'partner_organization_id' => $center->id,
            'partner_code_used' => $center->partner_code,
            'attribution_source' => 'crm_sso',
            'attributed_at' => now(),
        ]);

        // 1. session.booked
        $bookingService = app(BookingService::class);
        $appointment = $bookingService->book(
            pupil: $pupil,
            teacher: $teacher,
            startAt: $start->format('Y-m-d H:i:s'),
            endAt: $start->copy()->addHour()->format('Y-m-d H:i:s'),
            meta: ['duration_minutes' => 60],
        );

        Queue::assertPushed(DispatchPartnerWebhookJob::class, function (DispatchPartnerWebhookJob $job) use ($center) {
            return $job->partnerOrganizationId === $center->id && $job->event === 'session.booked';
        });

        // 2. session.completed
        $approved = $bookingService->approve($appointment->id, $teacher->id);
        app(PartnerCommissionService::class)->completeAppointment($approved);

        Queue::assertPushed(DispatchPartnerWebhookJob::class, function (DispatchPartnerWebhookJob $job) use ($center) {
            return $job->partnerOrganizationId === $center->id && $job->event === 'session.completed';
        });

        // 3. assessment.submitted
        GamificationService::submitAppointmentAssessment($teacher, $approved->id, [
            'fluency_score' => 7.5,
            'lexical_score' => 8.0,
            'grammar_score' => 7.0,
            'pronunciation_score' => 7.5,
            'teacher_notes' => 'Great lexical resource.',
        ]);

        Queue::assertPushed(DispatchPartnerWebhookJob::class, function (DispatchPartnerWebhookJob $job) use ($center) {
            return $job->partnerOrganizationId === $center->id && $job->event === 'assessment.submitted';
        });

        // 4. group_session.enrolled & group_session.completed
        $groupService = app(GroupSessionService::class);
        $groupSession = $groupService->createSession($teacher, [
            'title' => 'CRM IELTS Club',
            'target_level' => 'B2',
            'start_at' => $start->copy()->addDays(1)->format('Y-m-d H:i:s'),
            'duration_minutes' => 60,
            'max_seats' => 5,
            'price_per_seat' => 50000,
        ]);

        $groupService->enroll($pupil, $groupSession);
        Queue::assertPushed(DispatchPartnerWebhookJob::class, function (DispatchPartnerWebhookJob $job) use ($center) {
            return $job->partnerOrganizationId === $center->id && $job->event === 'group_session.enrolled';
        });

        $groupSession->update(['status' => 'in_progress', 'meeting_started' => true, 'started_at' => now()]);
        $groupService->completeSession($groupSession);
        Queue::assertPushed(DispatchPartnerWebhookJob::class, function (DispatchPartnerWebhookJob $job) use ($center) {
            return $job->partnerOrganizationId === $center->id && $job->event === 'group_session.completed';
        });

        // Verify actual HTTP execution computes valid HMAC-SHA256 signature
        Http::fake(['https://crm.webhookcenter.uz/*' => Http::response(['ok' => true], 200)]);

        $samplePayload = [
            'event' => 'session.completed',
            'event_id' => 'evt-123',
            'organization_id' => $center->id,
            'timestamp' => now()->toIso8601String(),
            'data' => ['appointment_id' => $appointment->id],
        ];
        (new DispatchPartnerWebhookJob($center->id, 'session.completed', $samplePayload))->handle();

        Http::assertSent(function (HttpClientRequest $request) {
            $rawBody = $request->body();
            $expectedSig = 'sha256='.hash_hmac('sha256', $rawBody, 'whsec_super_secret_key');

            return $request->url() === 'https://crm.webhookcenter.uz/events'
                && $request->header('X-ConvoMate-Event')[0] === 'session.completed'
                && $request->header('X-ConvoMate-Signature')[0] === $expectedSig;
        });
    }

    public function test_partner_staff_can_rotate_crm_credentials_and_queue_test_webhook(): void
    {
        Queue::fake();

        $center = $this->createPartnerOrg([
            'slug' => 'crmsettings',
            'webhook_url' => null,
            'webhook_secret' => null,
        ]);

        $staff = User::factory()->create(['role' => 'partner']);
        PartnerOrganizationUser::create([
            'partner_organization_id' => $center->id,
            'user_id' => $staff->id,
            'staff_role' => 'director',
            'is_active' => true,
        ]);

        $this->actingAs($staff)
            ->post('/partner/crm-credentials/rotate-api-key')
            ->assertRedirect()
            ->assertSessionHas('generated_crm_credentials');

        $center->refresh();
        $this->assertNotNull($center->api_key_hash);
        $this->assertNotNull($center->api_key_prefix);

        $this->actingAs($staff)
            ->post('/partner/crm-credentials/rotate-webhook-secret')
            ->assertRedirect()
            ->assertSessionHas('generated_crm_credentials');

        $this->actingAs($staff)
            ->put('/partner/settings', [
                'matchmaking_scope' => 'center_only',
                'webhook_url' => 'https://example.uz/webhooks/convomate',
                'branding' => ['display_name' => 'CRM Academy'],
            ])
            ->assertRedirect();

        $this->actingAs($staff)
            ->post('/partner/crm-credentials/test-webhook')
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        Queue::assertPushed(DispatchPartnerWebhookJob::class, function (DispatchPartnerWebhookJob $job) use ($center) {
            return $job->partnerOrganizationId === $center->id && $job->event === 'webhook.test';
        });
    }
}
