<?php

namespace Tests\Feature\MultiTenancy;

use App\Models\PartnerAttribution;
use App\Models\PartnerInviteCode;
use App\Models\PartnerOrganization;
use App\Models\PartnerOrganizationTeacher;
use App\Models\PartnerOrganizationUser;
use App\Models\PupilProfile;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Services\MatchmakingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Redis;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class TenantResolutionAndIsolationTest extends TestCase
{
    use RefreshDatabase;

    private function createPartnerOrg(array $overrides = []): PartnerOrganization
    {
        return PartnerOrganization::create(array_merge([
            'name' => 'Cambridge Learning Center',
            'legal_name' => 'Cambridge Education MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'CAMB'.strtoupper(substr(md5((string) microtime(true)), 0, 4)),
            'slug' => 'cambridge',
            'portal_enabled' => true,
            'billing_mode' => 'student_pay',
            'matchmaking_scope' => 'center_only',
            'allow_self_registration' => true,
            'commission_rate_bps' => 500,
            'status' => 'active',
        ], $overrides));
    }

    private function createVerifiedTeacher(string $visibilityScope = 'public', int $price = 60000): User
    {
        $teacher = User::factory()->create(['role' => 'teacher']);
        TeacherProfile::create([
            'user_id' => $teacher->id,
            'age' => 28,
            'phone_number' => '+998901234567',
            'overall_level' => 'CEFR C1',
            'speaking_band' => 8.0,
            'price' => $price,
            'is_verified' => true,
            'visibility_scope' => $visibilityScope,
        ]);

        return $teacher;
    }

    public function test_subdomain_and_custom_domain_resolve_tenant_while_central_hosts_stay_null(): void
    {
        $org = $this->createPartnerOrg([
            'slug' => 'cambridge',
            'custom_domain' => 'speaking.cambridge.uz',
            'branding' => ['display_name' => 'Cambridge Speaking Hub'],
        ]);

        $this->get('http://convomate.uz/login')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('tenant', null));

        $this->get('http://beta.convomate.uz/login')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('tenant', null));

        $this->get('http://cambridge.convomate.uz/login')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('tenant.id', $org->id)
                ->where('tenant.slug', 'cambridge')
                ->where('tenant.branding.display_name', 'Cambridge Speaking Hub')
            );

        $this->get('http://speaking.cambridge.uz/login')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('tenant.id', $org->id)
                ->where('tenant.slug', 'cambridge')
            );
    }

    public function test_disabled_or_paused_tenant_portal_returns_404(): void
    {
        $this->createPartnerOrg([
            'slug' => 'disabledcenter',
            'portal_enabled' => false,
            'status' => 'active',
        ]);

        $this->createPartnerOrg([
            'slug' => 'pausedcenter',
            'portal_enabled' => true,
            'status' => 'paused',
        ]);

        $this->get('http://disabledcenter.convomate.uz/login')->assertNotFound();
        $this->get('http://pausedcenter.convomate.uz/login')->assertNotFound();
        $this->get('http://nonexistent.convomate.uz/login')->assertNotFound();
    }

    public function test_teacher_visibility_and_tenant_roster_isolation(): void
    {
        $centerA = $this->createPartnerOrg(['slug' => 'centera']);
        $centerB = $this->createPartnerOrg(['slug' => 'centerb']);

        $publicCenterATeacher = $this->createVerifiedTeacher('public');
        $privateCenterATeacher = $this->createVerifiedTeacher('center_only');
        $outsidePublicTeacher = $this->createVerifiedTeacher('public');

        PartnerOrganizationTeacher::create([
            'partner_organization_id' => $centerA->id,
            'teacher_id' => $publicCenterATeacher->id,
            'status' => 'active',
        ]);
        PartnerOrganizationTeacher::create([
            'partner_organization_id' => $centerA->id,
            'teacher_id' => $privateCenterATeacher->id,
            'status' => 'active',
        ]);

        $pupil = User::factory()->create(['role' => 'pupil']);
        PupilProfile::create(['user_id' => $pupil->id, 'age' => 20, 'phone_number' => '+998901112233', 'level' => 'upper-intermediate']);

        // Central host: sees publicCenterATeacher + outsidePublicTeacher, NEVER privateCenterATeacher
        $this->actingAs($pupil)
            ->get('http://convomate.uz/pupil/teachers')
            ->assertOk()
            ->assertInertia(function (Assert $page) use ($publicCenterATeacher, $privateCenterATeacher, $outsidePublicTeacher) {
                $ids = collect($page->toArray()['props']['teachers']['data'])->pluck('id')->all();
                $this->assertContains($publicCenterATeacher->id, $ids);
                $this->assertContains($outsidePublicTeacher->id, $ids);
                $this->assertNotContains($privateCenterATeacher->id, $ids);
            });

        $this->actingAs($pupil)
            ->get("http://convomate.uz/pupil/teachers/{$privateCenterATeacher->id}")
            ->assertNotFound();

        // Center A portal: sees ONLY publicCenterATeacher + privateCenterATeacher, NEVER outsidePublicTeacher
        $this->actingAs($pupil)
            ->get('http://centera.convomate.uz/pupil/teachers')
            ->assertOk()
            ->assertInertia(function (Assert $page) use ($publicCenterATeacher, $privateCenterATeacher, $outsidePublicTeacher) {
                $ids = collect($page->toArray()['props']['teachers']['data'])->pluck('id')->all();
                $this->assertContains($publicCenterATeacher->id, $ids);
                $this->assertContains($privateCenterATeacher->id, $ids);
                $this->assertNotContains($outsidePublicTeacher->id, $ids);
            });

        $this->actingAs($pupil)
            ->get("http://centera.convomate.uz/pupil/teachers/{$privateCenterATeacher->id}")
            ->assertOk();

        $this->actingAs($pupil)
            ->get("http://centera.convomate.uz/pupil/teachers/{$outsidePublicTeacher->id}")
            ->assertNotFound();

        // Center B portal: sees neither Center A teacher
        $this->actingAs($pupil)
            ->get("http://centerb.convomate.uz/pupil/teachers/{$publicCenterATeacher->id}")
            ->assertNotFound();

        // Teacher can toggle visibility_scope via endpoint
        $this->actingAs($publicCenterATeacher)
            ->postJson('http://convomate.uz/teacher/visibility-scope', [
                'visibility_scope' => 'center_only',
            ])
            ->assertOk()
            ->assertJsonPath('visibility_scope', 'center_only');

        $this->assertSame('center_only', $publicCenterATeacher->teacherProfile->fresh()->visibility_scope);
    }

    public function test_center_only_matchmaking_isolates_redis_queue_from_global_pool(): void
    {
        $centerA = $this->createPartnerOrg([
            'slug' => 'poolcenter',
            'matchmaking_scope' => 'center_only',
        ]);

        $pupilA1 = User::factory()->create(['role' => 'pupil']);
        $pupilA2 = User::factory()->create(['role' => 'pupil']);
        $publicPupil = User::factory()->create(['role' => 'pupil']);

        foreach ([$pupilA1, $pupilA2, $publicPupil] as $p) {
            PupilProfile::create(['user_id' => $p->id, 'age' => 20, 'phone_number' => '+998901112233', 'level' => 'advanced']);
        }

        // Clean any leftover test keys
        $service = app(MatchmakingService::class);
        $service->leaveQueue($pupilA1->id, $centerA->id);
        $service->leaveQueue($pupilA2->id, $centerA->id);
        $service->leaveQueue($publicPupil->id);

        try {
            $resPublic = $service->enterQueue($publicPupil->id, 'free_talk', null);
            $this->assertSame('waiting', $resPublic['status']);

            // Center A pupil enters center-scoped queue -> must NOT match publicPupil
            $resA1 = $service->enterQueue($pupilA1->id, 'free_talk', $centerA->id);
            $this->assertSame('waiting', $resA1['status']);

            // Second Center A pupil enters center-scoped queue -> MUST match pupilA1
            $resA2 = $service->enterQueue($pupilA2->id, 'free_talk', $centerA->id);
            $this->assertSame('matched', $resA2['status']);
            $this->assertSame($pupilA1->id, $resA2['partner_id']);
        } finally {
            $service->leaveQueue($pupilA1->id, $centerA->id);
            $service->leaveQueue($pupilA2->id, $centerA->id);
            $service->leaveQueue($publicPupil->id);
            Redis::del("active_speaking_session:{$pupilA1->id}");
            Redis::del("active_speaking_session:{$pupilA2->id}");
            Redis::del("active_speaking_session:{$publicPupil->id}");
        }
    }

    public function test_b2b_saas_portal_requires_invite_code_while_student_pay_allows_open_registration(): void
    {
        $saasCenter = $this->createPartnerOrg([
            'slug' => 'saascenter',
            'billing_mode' => 'b2b_saas',
            'allow_self_registration' => false,
        ]);

        $invite = PartnerInviteCode::create([
            'partner_organization_id' => $saasCenter->id,
            'code' => 'SAAS-JOIN26',
            'role' => 'pupil',
            'max_uses' => 5,
            'is_active' => true,
        ]);

        // Without invite code -> blocked
        $this->post('http://saascenter.convomate.uz/register', [
            'name' => 'Aziza Karimova',
            'email' => 'aziza.blocked@example.com',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'role' => 'pupil',
            'age' => 19,
            'phone_number' => '+998901234567',
            'level' => 'upper-intermediate',
        ])->assertSessionHasErrors('invite_code');

        $this->assertDatabaseMissing('users', ['email' => 'aziza.blocked@example.com']);

        // With valid invite code -> succeeds, increments used_count, creates PartnerAttribution
        $this->post('http://saascenter.convomate.uz/register', [
            'name' => 'Aziza Karimova',
            'email' => 'aziza.invited@example.com',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'role' => 'pupil',
            'age' => 19,
            'phone_number' => '+998901234567',
            'level' => 'upper-intermediate',
            'invite_code' => 'SAAS-JOIN26',
        ])->assertSessionHasNoErrors();

        $createdPupil = User::where('email', 'aziza.invited@example.com')->firstOrFail();
        $this->assertSame(1, $invite->fresh()->used_count);
        $this->assertDatabaseHas('partner_attributions', [
            'pupil_id' => $createdPupil->id,
            'partner_organization_id' => $saasCenter->id,
            'attribution_source' => 'invite_code',
        ]);

        // Logout before next registration test
        $this->post('http://saascenter.convomate.uz/logout');

        // Student-pay portal allows open self-registration and auto-attributes pupil
        $payCenter = $this->createPartnerOrg([
            'slug' => 'paycenter',
            'billing_mode' => 'student_pay',
            'allow_self_registration' => true,
        ]);

        $this->post('http://paycenter.convomate.uz/register', [
            'name' => 'Sardor Alimov',
            'email' => 'sardor.open@example.com',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'role' => 'pupil',
            'age' => 21,
            'phone_number' => '+998907654321',
            'level' => 'advanced',
        ])->assertSessionHasNoErrors();

        $openPupil = User::where('email', 'sardor.open@example.com')->firstOrFail();
        $this->assertDatabaseHas('partner_attributions', [
            'pupil_id' => $openPupil->id,
            'partner_organization_id' => $payCenter->id,
            'attribution_source' => 'tenant_portal',
        ]);
    }

    public function test_partner_portal_teacher_and_invite_management_is_strictly_scoped(): void
    {
        $centerA = $this->createPartnerOrg(['slug' => 'scopea']);
        $centerB = $this->createPartnerOrg(['slug' => 'scopeb']);

        $staffA = User::factory()->create(['role' => 'partner']);
        PartnerOrganizationUser::create([
            'partner_organization_id' => $centerA->id,
            'user_id' => $staffA->id,
            'staff_role' => 'director',
            'is_active' => true,
        ]);

        $teacher = $this->createVerifiedTeacher('public');

        $this->actingAs($staffA)
            ->post('/partner/teachers', ['email' => $teacher->email])
            ->assertRedirect();

        $this->assertDatabaseHas('partner_organization_teachers', [
            'partner_organization_id' => $centerA->id,
            'teacher_id' => $teacher->id,
            'status' => 'active',
        ]);

        $inviteB = PartnerInviteCode::create([
            'partner_organization_id' => $centerB->id,
            'code' => 'CENTERB-001',
            'role' => 'pupil',
            'is_active' => true,
        ]);

        // Staff A cannot toggle Center B's invite code
        $this->actingAs($staffA)
            ->patch("/partner/invite-codes/{$inviteB->id}/toggle")
            ->assertForbidden();

        // Staff A can update their own center settings
        $this->actingAs($staffA)
            ->put('/partner/settings', [
                'matchmaking_scope' => 'global',
                'branding' => [
                    'display_name' => 'Scope A Academy',
                    'primary_color' => '#2563EB',
                ],
            ])
            ->assertRedirect();

        $centerA->refresh();
        $this->assertSame('global', $centerA->matchmaking_scope);
        $this->assertSame('Scope A Academy', $centerA->branding['display_name']);
    }
}
