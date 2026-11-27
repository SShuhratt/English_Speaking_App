<?php

namespace Tests\Feature\MultiTenancy;

use App\Models\PartnerAttribution;
use App\Models\PartnerCommissionEntry;
use App\Models\PartnerOrganization;
use App\Models\PartnerOrganizationTeacher;
use App\Models\PupilProfile;
use App\Models\TeacherAvailability;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Services\BookingService;
use App\Services\GroupSessionService;
use App\Services\P2pQuotaService;
use App\Services\PartnerCommissionService;
use App\Support\PlatformTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TenantDualBillingTest extends TestCase
{
    use RefreshDatabase;

    private function createPartnerOrg(string $billingMode, string $slug): PartnerOrganization
    {
        return PartnerOrganization::create([
            'name' => strtoupper($slug).' Center',
            'legal_name' => strtoupper($slug).' Education MChJ',
            'legal_type' => 'mchj',
            'partner_code' => strtoupper($slug).substr(md5((string) microtime(true)), 0, 4),
            'slug' => $slug,
            'portal_enabled' => true,
            'billing_mode' => $billingMode,
            'matchmaking_scope' => 'center_only',
            'allow_self_registration' => $billingMode !== 'b2b_saas',
            'commission_rate_bps' => 500,
            'status' => 'active',
        ]);
    }

    private function createTeacherWithAvailability(int $price = 100000): array
    {
        $teacher = User::factory()->create(['role' => 'teacher']);
        TeacherProfile::create([
            'user_id' => $teacher->id,
            'age' => 30,
            'phone_number' => '+998901234567',
            'overall_level' => 'CEFR C2',
            'speaking_band' => 8.5,
            'price' => $price,
            'is_verified' => true,
            'visibility_scope' => 'public',
        ]);

        $start = PlatformTime::localNow()->addDays(2)->setTime(14, 0, 0);
        $end = $start->copy()->addHours(2);

        TeacherAvailability::create([
            'teacher_id' => $teacher->id,
            'type' => 'recurring',
            'day_of_week' => strtolower($start->format('l')),
            'start_time' => '13:00:00',
            'end_time' => '18:00:00',
            'is_active' => true,
        ]);

        return [$teacher, $start];
    }

    private function createPupil(?PartnerOrganization $org = null): User
    {
        $pupil = User::factory()->create(['role' => 'pupil']);
        PupilProfile::create([
            'user_id' => $pupil->id,
            'age' => 20,
            'phone_number' => '+998901112233',
            'level' => 'upper-intermediate',
        ]);

        if ($org) {
            PartnerAttribution::create([
                'pupil_id' => $pupil->id,
                'partner_organization_id' => $org->id,
                'partner_code_used' => $org->partner_code,
                'attribution_source' => 'invite_code',
                'attributed_at' => now(),
            ]);
        }

        return $pupil;
    }

    public function test_b2b_saas_student_books_own_center_teacher_at_zero_uzs_and_skips_commission(): void
    {
        $saasOrg = $this->createPartnerOrg('b2b_saas', 'saas1');
        [$teacher, $start] = $this->createTeacherWithAvailability(100000);
        $centerPupil = $this->createPupil($saasOrg);

        PartnerOrganizationTeacher::create([
            'partner_organization_id' => $saasOrg->id,
            'teacher_id' => $teacher->id,
            'status' => 'active',
        ]);

        $bookingService = app(BookingService::class);
        $appointment = $bookingService->book(
            pupil: $centerPupil,
            teacher: $teacher,
            startAt: $start->format('Y-m-d H:i:s'),
            endAt: $start->copy()->addHour()->format('Y-m-d H:i:s'),
            meta: ['duration_minutes' => 60],
        );

        $this->assertSame('b2b_saas', $appointment->billing_mode);
        $this->assertSame($saasOrg->id, $appointment->partner_organization_id);
        $this->assertSame(0, (int) $appointment->price);
        $this->assertSame(0, (int) $appointment->gross_amount);
        $this->assertSame(0, (int) $appointment->net_cash_amount);
        $this->assertSame('paid', $appointment->payment_status);

        // Teacher approval directly confirms without Humo receipt verification
        $approved = $bookingService->approve($appointment->id, $teacher->id);
        $this->assertSame('confirmed', $approved->status);
        $this->assertSame('paid', $approved->payment_status);

        // Completing the session accrues 0 Track A commission
        $commissionService = app(PartnerCommissionService::class);
        $commissionService->completeAppointment($approved);
        $this->assertSame(0, PartnerCommissionEntry::where('appointment_id', $approved->id)->count());

        // B2B SaaS student also gets unlimited P2P speaking quota
        $quota = app(P2pQuotaService::class)->checkAllowance($centerPupil);
        $this->assertTrue($quota['allowed']);
        $this->assertTrue($quota['unlimited']);
        $this->assertSame('b2b_saas', $quota['tier']);
    }

    public function test_public_student_booking_public_teacher_in_b2b_saas_center_still_pays_normal_uzs_rate(): void
    {
        $saasOrg = $this->createPartnerOrg('b2b_saas', 'saas2');
        [$teacher, $start] = $this->createTeacherWithAvailability(100000);
        $publicPupil = $this->createPupil(null);

        PartnerOrganizationTeacher::create([
            'partner_organization_id' => $saasOrg->id,
            'teacher_id' => $teacher->id,
            'status' => 'active',
        ]);

        $bookingService = app(BookingService::class);
        $appointment = $bookingService->book(
            pupil: $publicPupil,
            teacher: $teacher,
            startAt: $start->format('Y-m-d H:i:s'),
            endAt: $start->copy()->addHour()->format('Y-m-d H:i:s'),
            meta: ['duration_minutes' => 60],
        );

        $this->assertSame('student_pay', $appointment->billing_mode);
        $this->assertNull($appointment->partner_organization_id);
        $this->assertSame(100000, (int) $appointment->price);
        $this->assertSame(100000, (int) $appointment->gross_amount);
        $this->assertSame('pending', $appointment->payment_status);

        // Teacher approval moves to 'accepted' + 'verifying' (Humo wall active)
        $approved = $bookingService->approve($appointment->id, $teacher->id);
        $this->assertSame('accepted', $approved->status);
        $this->assertSame('verifying', $approved->payment_status);
    }

    public function test_b2b_saas_group_session_enrolls_immediately_at_zero_uzs_with_no_commission(): void
    {
        $saasOrg = $this->createPartnerOrg('b2b_saas', 'saasgroup');
        [$teacher, $start] = $this->createTeacherWithAvailability(80000);
        $centerPupil = $this->createPupil($saasOrg);

        PartnerOrganizationTeacher::create([
            'partner_organization_id' => $saasOrg->id,
            'teacher_id' => $teacher->id,
            'status' => 'active',
        ]);

        $groupService = app(GroupSessionService::class);
        $session = $groupService->createSession($teacher, [
            'title' => 'IELTS Speaking Club',
            'target_level' => 'B2',
            'start_at' => $start->format('Y-m-d H:i:s'),
            'duration_minutes' => 60,
            'max_seats' => 6,
            'price_per_seat' => 50000,
        ]);

        $enrollment = $groupService->enroll($centerPupil, $session);

        $this->assertSame('b2b_saas', $enrollment->billing_mode);
        $this->assertSame($saasOrg->id, $enrollment->partner_organization_id);
        $this->assertSame('enrolled', $enrollment->status);
        $this->assertSame('paid', $enrollment->payment_status);
        $this->assertSame(0, (int) $enrollment->price_paid);
        $this->assertNull($enrollment->reserved_until);

        $enrollment->update(['status' => 'completed', 'completed_at' => now()]);
        $entry = app(PartnerCommissionService::class)->accrueForCompletedGroupEnrollment($enrollment);
        $this->assertNull($entry);
    }

    public function test_student_pay_center_keeps_standard_pricing_and_5_percent_net_cash_commission(): void
    {
        $payOrg = $this->createPartnerOrg('student_pay', 'paycenter1');
        [$teacher, $start] = $this->createTeacherWithAvailability(100000);
        $centerPupil = $this->createPupil($payOrg);

        PartnerOrganizationTeacher::create([
            'partner_organization_id' => $payOrg->id,
            'teacher_id' => $teacher->id,
            'status' => 'active',
        ]);

        $bookingService = app(BookingService::class);
        $appointment = $bookingService->book(
            pupil: $centerPupil,
            teacher: $teacher,
            startAt: $start->format('Y-m-d H:i:s'),
            endAt: $start->copy()->addHour()->format('Y-m-d H:i:s'),
            meta: ['duration_minutes' => 60],
        );

        $this->assertSame('student_pay', $appointment->billing_mode);
        $this->assertSame(100000, (int) $appointment->price);
        $this->assertSame('pending', $appointment->payment_status);

        $approved = $bookingService->approve($appointment->id, $teacher->id);
        $confirmed = $bookingService->adminConfirmPayment($approved->id);
        $completed = app(PartnerCommissionService::class)->completeAppointment($confirmed);

        $entry = PartnerCommissionEntry::where('appointment_id', $completed->id)->first();
        $this->assertNotNull($entry);
        $this->assertSame($payOrg->id, $entry->partner_organization_id);
        // 100,000 gross -> 2% gateway fee (2,000) -> 98,000 net cash -> 5% partner share (4,900)
        $this->assertSame(98000, (int) $entry->net_cash_basis);
        $this->assertSame(4900, (int) $entry->partner_amount);
    }
}
