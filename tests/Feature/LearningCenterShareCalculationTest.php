<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\PartnerCommissionEntry;
use App\Models\PartnerOrganization;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Services\PartnerCommissionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LearningCenterShareCalculationTest extends TestCase
{
    use RefreshDatabase;

    private function createPartner(
        string $name,
        string $code,
        string $scope = PartnerOrganization::SCOPE_ALL_CENTER_PUPILS,
        string $status = 'active',
        int $rateBps = 500
    ): PartnerOrganization {
        return PartnerOrganization::create([
            'name' => $name,
            'legal_name' => $name.' MChJ',
            'legal_type' => 'mchj',
            'inn_stir' => '301'.random_int(100000, 999999),
            'bank_account' => '20208000100000000001',
            'bank_mfo' => '00424',
            'bank_name' => 'Kapitalbank',
            'partner_code' => $code,
            'commission_rate_bps' => $rateBps,
            'commission_scope' => $scope,
            'status' => $status,
        ]);
    }

    private function createCompletedPaidAppointment(
        User $teacher,
        User $pupil,
        int $price = 100000,
        ?string $teacherCenterId = null,
        ?string $pupilCenterId = null,
        ?bool $isSameCenter = null
    ): Appointment {
        $resolvedTeacherCenter = $teacherCenterId ?? ($teacher->hasVerifiedLearningCenter() ? $teacher->learning_center_id : null);
        $resolvedPupilCenter = $pupilCenterId ?? ($pupil->hasVerifiedLearningCenter() ? $pupil->learning_center_id : null);
        $resolvedSameCenter = $isSameCenter ?? ($resolvedTeacherCenter !== null && $resolvedTeacherCenter === $resolvedPupilCenter);

        return Appointment::create([
            'teacher_id' => $teacher->id,
            'pupil_id' => $pupil->id,
            'start_at' => now()->subHours(3),
            'end_at' => now()->subHours(2),
            'duration_minutes' => 60,
            'status' => 'completed',
            'payment_status' => 'paid',
            'price' => $price,
            'gross_amount' => $price,
            'gateway_provider' => 'humo_p2p',
            'gateway_fee_bps' => 200,
            'gateway_fee_amount' => (int) round($price * 0.02),
            'net_cash_amount' => $price - (int) round($price * 0.02),
            'meeting_started' => true,
            'topics' => ['ielts'],
            'teacher_learning_center_id' => $resolvedTeacherCenter,
            'pupil_learning_center_id' => $resolvedPupilCenter,
            'is_same_center_session' => $resolvedSameCenter,
        ]);
    }

    public function test_registration_requires_learning_center_choice_and_persists_all_options(): void
    {
        $partner = $this->createPartner('Everest Center', 'EVEREST26');

        // Missing learning_center_choice fails validation
        $this->post(route('register.store'), [
            'role' => 'pupil',
            'name' => 'Missing Choice',
            'email' => 'missing-lc@example.com',
            'phone_number' => '+998901234501',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'age' => 18,
            'level' => 'pre-intermediate',
        ])->assertSessionHasErrors('learning_center_choice');

        // Choice: partner -> self_reported (not verified yet)
        $this->post(route('register.store'), [
            'role' => 'pupil',
            'name' => 'Self Reported Pupil',
            'email' => 'self-lc@example.com',
            'phone_number' => '+998901234502',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'age' => 18,
            'level' => 'pre-intermediate',
            'learning_center_choice' => 'partner',
            'learning_center_id' => $partner->id,
        ])->assertRedirect();

        $selfReported = User::where('email', 'self-lc@example.com')->firstOrFail();
        $this->assertSame($partner->id, $selfReported->learning_center_id);
        $this->assertSame('self_reported', $selfReported->learning_center_status);
        $this->assertFalse($selfReported->hasVerifiedLearningCenter());
        auth()->logout();

        // Choice: other
        $this->post(route('register.store'), [
            'role' => 'pupil',
            'name' => 'Other Center Pupil',
            'email' => 'other-lc@example.com',
            'phone_number' => '+998901234503',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'age' => 18,
            'level' => 'pre-intermediate',
            'learning_center_choice' => 'other',
            'other_learning_center_name' => 'Local Unpartnered Academy',
        ])->assertRedirect();

        $otherUser = User::where('email', 'other-lc@example.com')->firstOrFail();
        $this->assertNull($otherUser->learning_center_id);
        $this->assertSame('other', $otherUser->learning_center_status);
        $this->assertSame('Local Unpartnered Academy', $otherUser->other_learning_center_name);
        auth()->logout();

        // Choice: none
        $this->post(route('register.store'), [
            'role' => 'pupil',
            'name' => 'No Center Pupil',
            'email' => 'none-lc@example.com',
            'phone_number' => '+998901234504',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'age' => 18,
            'level' => 'pre-intermediate',
            'learning_center_choice' => 'none',
        ])->assertRedirect();

        $noneUser = User::where('email', 'none-lc@example.com')->firstOrFail();
        $this->assertNull($noneUser->learning_center_id);
        $this->assertSame('none', $noneUser->learning_center_status);
        auth()->logout();

        // Referral code auto-verifies learning center without needing explicit choice
        $this->post(route('register.store'), [
            'role' => 'pupil',
            'name' => 'Referral Pupil',
            'email' => 'ref-lc@example.com',
            'phone_number' => '+998901234505',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'age' => 18,
            'level' => 'pre-intermediate',
            'partner_code' => $partner->partner_code,
        ])->assertRedirect();

        $refUser = User::where('email', 'ref-lc@example.com')->firstOrFail();
        $this->assertSame($partner->id, $refUser->learning_center_id);
        $this->assertSame('verified', $refUser->learning_center_status);
        $this->assertTrue($refUser->hasVerifiedLearningCenter());
    }

    public function test_existing_pending_user_can_complete_onboarding_and_verified_center_is_locked(): void
    {
        $partnerA = $this->createPartner('Center A', 'CENTER_A');
        $partnerB = $this->createPartner('Center B', 'CENTER_B');

        $pupil = User::factory()->create([
            'role' => 'pupil',
            'learning_center_status' => 'pending',
        ]);

        $this->assertTrue($pupil->needsLearningCenterSelection());

        // User submits post-login learning center choice
        $this->actingAs($pupil)
            ->post(route('settings.learning-center.update'), [
                'learning_center_choice' => 'partner',
                'learning_center_id' => $partnerA->id,
            ])
            ->assertRedirect();

        $pupil->refresh();
        $this->assertSame($partnerA->id, $pupil->learning_center_id);
        $this->assertSame('self_reported', $pupil->learning_center_status);
        $this->assertFalse($pupil->needsLearningCenterSelection());

        // Admin verifies the member -> now locked
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin)
            ->patch(route('admin.partners.members.verify', ['partner' => $partnerA->id, 'user' => $pupil->id]))
            ->assertRedirect();

        $pupil->refresh();
        $this->assertSame('verified', $pupil->learning_center_status);
        $this->assertTrue($pupil->isLearningCenterLocked());

        // Pupil can no longer modify their learning center
        $this->actingAs($pupil)
            ->post(route('settings.learning-center.update'), [
                'learning_center_choice' => 'partner',
                'learning_center_id' => $partnerB->id,
            ])
            ->assertRedirect()
            ->assertSessionHasErrors('learning_center_choice');

        $pupil->refresh();
        $this->assertSame($partnerA->id, $pupil->learning_center_id);
    }

    public function test_unverified_self_reported_and_other_centers_accrue_zero_commission(): void
    {
        $partner = $this->createPartner('Unverified Test Center', 'UNVERIFIED26', PartnerOrganization::SCOPE_ALL_CENTER_PUPILS);

        $teacher = User::factory()->create([
            'role' => 'teacher',
            'learning_center_id' => $partner->id,
            'learning_center_status' => 'self_reported',
        ]);
        $pupil = User::factory()->create([
            'role' => 'pupil',
            'learning_center_id' => $partner->id,
            'learning_center_status' => 'self_reported',
        ]);

        $appointment = $this->createCompletedPaidAppointment($teacher, $pupil);

        /** @var PartnerCommissionService $service */
        $service = app(PartnerCommissionService::class);
        $entries = $service->accrueAllForCompletedAppointment($appointment);

        $this->assertCount(0, $entries);
        $this->assertDatabaseCount('partner_commission_entries', 0);

        // Inactive partner also accrues 0% even if members are verified
        $inactivePartner = $this->createPartner('Inactive Center', 'INACTIVE26', PartnerOrganization::SCOPE_ALL_CENTER_PUPILS, 'suspended');
        $verifiedPupil = User::factory()->create([
            'role' => 'pupil',
            'learning_center_id' => $inactivePartner->id,
            'learning_center_status' => 'verified',
        ]);
        $inactiveAppt = $this->createCompletedPaidAppointment($teacher, $verifiedPupil);
        $this->assertCount(0, $service->accrueAllForCompletedAppointment($inactiveAppt));
    }

    public function test_commission_scopes_all_pupils_all_teachers_and_same_center_only(): void
    {
        /** @var PartnerCommissionService $service */
        $service = app(PartnerCommissionService::class);

        // 1. SCOPE_ALL_CENTER_PUPILS: pays when verified pupil studies with ANY independent teacher
        $pupilCenter = $this->createPartner('Pupil Scope Center', 'PSC26', PartnerOrganization::SCOPE_ALL_CENTER_PUPILS);
        $independentTeacher = User::factory()->create(['role' => 'teacher', 'learning_center_status' => 'none']);
        $verifiedPupil = User::factory()->create([
            'role' => 'pupil',
            'learning_center_id' => $pupilCenter->id,
            'learning_center_status' => 'verified',
        ]);

        $appt1 = $this->createCompletedPaidAppointment($independentTeacher, $verifiedPupil, 100000);
        $entries1 = $service->accrueAllForCompletedAppointment($appt1);
        $this->assertCount(1, $entries1);
        $this->assertSame($pupilCenter->id, $entries1->first()->partner_organization_id);
        $this->assertSame(PartnerOrganization::SCOPE_ALL_CENTER_PUPILS, $entries1->first()->commission_scope_applied);
        $this->assertSame(4900, $entries1->first()->partner_amount);

        // 2. SCOPE_ALL_CENTER_TEACHERS: pays when verified teacher teaches ANY independent pupil
        $teacherCenter = $this->createPartner('Teacher Scope Center', 'TSC26', PartnerOrganization::SCOPE_ALL_CENTER_TEACHERS);
        $verifiedTeacher = User::factory()->create([
            'role' => 'teacher',
            'learning_center_id' => $teacherCenter->id,
            'learning_center_status' => 'verified',
        ]);
        $independentPupil = User::factory()->create(['role' => 'pupil', 'learning_center_status' => 'none']);

        $appt2 = $this->createCompletedPaidAppointment($verifiedTeacher, $independentPupil, 100000);
        $entries2 = $service->accrueAllForCompletedAppointment($appt2);
        $this->assertCount(1, $entries2);
        $this->assertSame($teacherCenter->id, $entries2->first()->partner_organization_id);
        $this->assertSame(PartnerOrganization::SCOPE_ALL_CENTER_TEACHERS, $entries2->first()->commission_scope_applied);
        $this->assertSame(4900, $entries2->first()->partner_amount);

        // 3. SCOPE_SAME_CENTER_ONLY: pays ONLY when both teacher & pupil are verified in this center
        $sameCenter = $this->createPartner('Same Center Only', 'SCO26', PartnerOrganization::SCOPE_SAME_CENTER_ONLY);
        $sameTeacher = User::factory()->create([
            'role' => 'teacher',
            'learning_center_id' => $sameCenter->id,
            'learning_center_status' => 'verified',
        ]);
        $samePupil = User::factory()->create([
            'role' => 'pupil',
            'learning_center_id' => $sameCenter->id,
            'learning_center_status' => 'verified',
        ]);

        // Same teacher + independent pupil -> 0%
        $appt3a = $this->createCompletedPaidAppointment($sameTeacher, $independentPupil, 100000);
        $this->assertCount(0, $service->accrueAllForCompletedAppointment($appt3a));

        // Independent teacher + same pupil -> 0%
        $appt3b = $this->createCompletedPaidAppointment($independentTeacher, $samePupil, 100000);
        $this->assertCount(0, $service->accrueAllForCompletedAppointment($appt3b));

        // Same teacher + same pupil -> 5% (4,900 UZS)
        $appt3c = $this->createCompletedPaidAppointment($sameTeacher, $samePupil, 100000);
        $entries3c = $service->accrueAllForCompletedAppointment($appt3c);
        $this->assertCount(1, $entries3c);
        $this->assertSame($sameCenter->id, $entries3c->first()->partner_organization_id);
        $this->assertSame(PartnerOrganization::SCOPE_SAME_CENTER_ONLY, $entries3c->first()->commission_scope_applied);
        $this->assertSame(4900, $entries3c->first()->partner_amount);
    }

    public function test_dual_payout_when_pupil_from_center_a_books_teacher_from_center_b(): void
    {
        /** @var PartnerCommissionService $service */
        $service = app(PartnerCommissionService::class);

        $centerA = $this->createPartner('Center Alpha', 'ALPHA26', PartnerOrganization::SCOPE_ALL_CENTER_PUPILS, 'active', 500);
        $centerB = $this->createPartner('Center Beta', 'BETA26', PartnerOrganization::SCOPE_ALL_CENTER_TEACHERS, 'active', 500);

        $pupilA = User::factory()->create([
            'role' => 'pupil',
            'learning_center_id' => $centerA->id,
            'learning_center_status' => 'verified',
        ]);
        $teacherB = User::factory()->create([
            'role' => 'teacher',
            'learning_center_id' => $centerB->id,
            'learning_center_status' => 'verified',
        ]);

        $appointment = $this->createCompletedPaidAppointment($teacherB, $pupilA, 100000);
        $entries = $service->accrueAllForCompletedAppointment($appointment);

        $this->assertCount(2, $entries);
        $this->assertEqualsCanonicalizing(
            [$centerA->id, $centerB->id],
            $entries->pluck('partner_organization_id')->all()
        );
        $this->assertSame(9800, (int) $entries->sum('partner_amount'));

        // Idempotent re-run does not duplicate rows
        $secondRun = $service->accrueAllForCompletedAppointment($appointment);
        $this->assertCount(2, $secondRun);
        $this->assertDatabaseCount('partner_commission_entries', 2);

        // Voiding unstarted appointment voids BOTH entries
        $admin = User::factory()->create(['role' => 'admin']);
        $appointment->update(['meeting_started' => false]);
        $service->voidForTeacherNoShow($appointment, $admin, 'Teacher no-show');

        $this->assertSame(
            2,
            PartnerCommissionEntry::where('appointment_id', $appointment->id)->where('status', 'voided')->count()
        );
    }

    public function test_admin_can_bind_unbind_members_update_scope_and_view_private_teacher_earnings(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $partner = $this->createPartner('Bound Center', 'BOUND26', PartnerOrganization::SCOPE_SAME_CENTER_ONLY);

        $teacher = User::factory()->create(['role' => 'teacher', 'learning_center_status' => 'none']);
        TeacherProfile::create([
            'user_id' => $teacher->id,
            'price' => 100000,
            'is_verified' => true,
        ]);
        $pupil = User::factory()->create(['role' => 'pupil', 'learning_center_status' => 'none']);
        $independentPupil = User::factory()->create(['role' => 'pupil', 'learning_center_status' => 'none']);

        // Admin binds both teacher and pupil directly (verified)
        $this->actingAs($admin)
            ->post(route('admin.partners.members.bind', $partner), ['user_id' => $teacher->id])
            ->assertRedirect();
        $this->actingAs($admin)
            ->post(route('admin.partners.members.bind', $partner), ['user_id' => $pupil->id])
            ->assertRedirect();

        $teacher->refresh();
        $pupil->refresh();
        $this->assertTrue($teacher->hasVerifiedLearningCenter());
        $this->assertTrue($pupil->hasVerifiedLearningCenter());

        // Admin updates commission_scope
        $this->actingAs($admin)
            ->put(route('admin.partners.update', $partner), [
                'status' => 'active',
                'commission_rate_bps' => 500,
                'commission_scope' => PartnerOrganization::SCOPE_ALL_CENTER_TEACHERS,
            ])
            ->assertRedirect();
        $this->assertSame(PartnerOrganization::SCOPE_ALL_CENTER_TEACHERS, $partner->fresh()->commission_scope);

        // Create 1 same-center completed paid session and 1 independent completed paid session
        $sameAppt = $this->createCompletedPaidAppointment($teacher, $pupil, 100000);
        $indepAppt = $this->createCompletedPaidAppointment($teacher, $independentPupil, 50000);

        /** @var PartnerCommissionService $service */
        $service = app(PartnerCommissionService::class);
        $service->accrueAllForCompletedAppointment($sameAppt);
        $service->accrueAllForCompletedAppointment($indepAppt);

        // Admin teachers page includes private earnings breakdown
        $response = $this->actingAs($admin)->get(route('admin.teachers'));
        $response->assertOk();
        $teachersProp = $response->original->getData()['page']['props']['teachers']['data'];
        $teacherRow = collect($teachersProp)->firstWhere('id', $teacher->id);

        $this->assertNotNull($teacherRow);
        $this->assertSame(150000, $teacherRow['earnings']['total_gross_uzs']);
        // 80% of net cash (98,000 * 0.8 = 78,400) + (49,000 * 0.8 = 39,200) = 117,600
        $this->assertSame(117600, $teacherRow['earnings']['total_earnings_uzs']);
        $this->assertSame(78400, $teacherRow['earnings']['same_center_earnings_uzs']);
        $this->assertSame(39200, $teacherRow['earnings']['independent_earnings_uzs']);
        $this->assertSame(2, $teacherRow['earnings']['completed_paid_sessions_count']);
        $this->assertSame(1, $teacherRow['earnings']['same_center_sessions_count']);
        // 4,900 + 2,450 = 7,350 UZS partner share across both sessions under all_center_teachers
        $this->assertSame(7350, $teacherRow['earnings']['partner_share_total_uzs']);

        // Unbinding teacher does not erase historical appointment snapshot or commission entries
        $this->actingAs($admin)
            ->delete(route('admin.partners.members.unbind', ['partner' => $partner->id, 'user' => $teacher->id]))
            ->assertRedirect();

        $teacher->refresh();
        $this->assertNull($teacher->learning_center_id);
        $this->assertSame('none', $teacher->learning_center_status);
        $this->assertSame($partner->id, $sameAppt->fresh()->teacher_learning_center_id);
        $this->assertDatabaseCount('partner_commission_entries', 2);
    }
}
