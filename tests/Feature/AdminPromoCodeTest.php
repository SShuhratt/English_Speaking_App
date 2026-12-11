<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\PartnerAttribution;
use App\Models\PartnerCommissionEntry;
use App\Models\PartnerOrganization;
use App\Models\PromoCode;
use App\Models\PromoCodeRedemption;
use App\Models\TeacherAvailability;
use App\Models\TeacherPackage;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Models\UserDiscountVoucher;
use App\Notifications\PromoCodeSharedNotification;
use App\Services\BookingService;
use App\Services\PartnerCommissionService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class AdminPromoCodeTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $teacherA;

    private User $teacherB;

    private User $pupilA;

    private User $pupilB;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin']);
        $this->teacherA = User::factory()->create(['role' => 'teacher', 'full_name' => 'Teacher Alpha']);
        $this->teacherB = User::factory()->create(['role' => 'teacher', 'full_name' => 'Teacher Beta']);
        $this->pupilA = User::factory()->create(['role' => 'pupil', 'full_name' => 'Pupil One']);
        $this->pupilB = User::factory()->create(['role' => 'pupil', 'full_name' => 'Pupil Two']);

        foreach ([$this->teacherA, $this->teacherB] as $teacher) {
            TeacherProfile::factory()->create([
                'user_id' => $teacher->id,
                'is_verified' => true,
                'price' => 100000,
            ]);

            TeacherAvailability::create([
                'teacher_id' => $teacher->id,
                'type' => 'recurring',
                'day_of_week' => 'monday',
                'start_time' => '08:00:00',
                'end_time' => '22:00:00',
                'slot_duration' => 60,
            ]);
        }
    }

    public function test_non_admin_cannot_access_or_create_promo_codes(): void
    {
        $this->actingAs($this->pupilA)
            ->get(route('admin.promo-codes.index'))
            ->assertStatus(403);

        $this->actingAs($this->teacherA)
            ->post(route('admin.promo-codes.store'), [
                'code' => 'HACK20',
                'discount_type' => 'percent',
                'discount_value' => 20,
                'funding_mode' => 'platform_funded',
                'teacher_scope' => 'all',
                'pupil_scope' => 'all',
                'max_uses_per_pupil' => 1,
            ])
            ->assertStatus(403);
    }

    public function test_admin_can_create_teacher_targeted_promo_code_and_dispatch_notifications(): void
    {
        Notification::fake();

        $response = $this->actingAs($this->admin)->post(route('admin.promo-codes.store'), [
            'code' => 'alpha25',
            'title' => 'Alpha Student Offer',
            'discount_type' => 'percent',
            'discount_value' => 25,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'specific',
            'teacher_ids' => [$this->teacherA->id],
            'pupil_scope' => 'specific',
            'pupil_ids' => [$this->pupilA->id],
            'max_uses' => 10,
            'max_uses_per_pupil' => 1,
            'send_notification' => true,
        ]);

        $response->assertRedirect();

        $this->actingAs($this->admin)
            ->get(route('admin.promo-codes.index'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('admin/promo-codes')
                ->has('promoCodes', 1)
                ->where('promoCodes.0.code', 'ALPHA25')
            );

        $promo = PromoCode::where('code', 'ALPHA25')->first();
        $this->assertNotNull($promo);
        $this->assertTrue($promo->exclude_trials);
        $this->assertTrue($promo->teachers()->where('users.id', $this->teacherA->id)->exists());
        $this->assertTrue($promo->pupils()->where('users.id', $this->pupilA->id)->exists());
        $this->assertNotNull($promo->last_shared_at);

        Notification::assertSentTo($this->teacherA, PromoCodeSharedNotification::class);
        Notification::assertSentTo($this->pupilA, PromoCodeSharedNotification::class);
        Notification::assertNotSentTo($this->teacherB, PromoCodeSharedNotification::class);
        Notification::assertNotSentTo($this->pupilB, PromoCodeSharedNotification::class);
    }

    public function test_admin_cannot_create_promo_code_conflicting_with_xp_voucher(): void
    {
        UserDiscountVoucher::create([
            'user_id' => $this->pupilA->id,
            'voucher_code' => 'TAKEN15',
            'discount_percent' => 15,
            'xp_spent' => 150,
            'is_redeemed' => false,
        ]);

        $response = $this->actingAs($this->admin)->post(route('admin.promo-codes.store'), [
            'code' => 'taken15',
            'discount_type' => 'percent',
            'discount_value' => 20,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'max_uses_per_pupil' => 1,
        ]);

        $response->assertSessionHasErrors('code');
    }

    public function test_assigned_teacher_and_targeted_pupil_see_shared_promos(): void
    {
        $promo = PromoCode::create([
            'code' => 'ALPHAVIP',
            'title' => 'VIP Discount',
            'discount_type' => 'fixed_uzs',
            'discount_value' => 30000,
            'funding_mode' => 'shared_split',
            'teacher_scope' => 'specific',
            'pupil_scope' => 'all',
            'exclude_trials' => true,
            'max_uses_per_pupil' => 1,
            'is_active' => true,
        ]);
        $promo->teachers()->sync([$this->teacherA->id]);

        $this->actingAs($this->teacherA)
            ->get('/teacher/appointments')
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('teacher/appointments')
                ->has('assignedPromoCodes', 1)
                ->where('assignedPromoCodes.0.code', 'ALPHAVIP')
            );

        $this->actingAs($this->teacherB)
            ->get('/teacher/appointments')
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('assignedPromoCodes', 0)
            );
    }

    public function test_teacher_scoped_promo_validates_only_for_assigned_teacher_and_blocks_trials_and_packs(): void
    {
        $promo = PromoCode::create([
            'code' => 'ONLYALPHA20',
            'discount_type' => 'percent',
            'discount_value' => 20,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'specific',
            'pupil_scope' => 'all',
            'exclude_trials' => true,
            'max_uses_per_pupil' => 1,
            'is_active' => true,
        ]);
        $promo->teachers()->sync([$this->teacherA->id]);

        // Valid for assigned teacher A on 60 min lesson
        $this->actingAs($this->pupilA)
            ->postJson(route('voucher.validate'), [
                'voucher_code' => 'onlyalpha20',
                'context' => 'booking',
                'teacher_id' => $this->teacherA->id,
                'duration_minutes' => 60,
                'is_trial' => false,
            ])
            ->assertOk()
            ->assertJson([
                'valid' => true,
                'voucher_type' => 'custom_promo',
                'voucher_code' => 'ONLYALPHA20',
                'discount_amount' => 20000,
                'final_price' => 80000,
            ]);

        // Blocked for unassigned teacher B
        $this->actingAs($this->pupilA)
            ->postJson(route('voucher.validate'), [
                'voucher_code' => 'ONLYALPHA20',
                'context' => 'booking',
                'teacher_id' => $this->teacherB->id,
                'duration_minutes' => 60,
                'is_trial' => false,
            ])
            ->assertStatus(422);

        // Blocked on trial lesson
        $this->actingAs($this->pupilA)
            ->postJson(route('voucher.validate'), [
                'voucher_code' => 'ONLYALPHA20',
                'context' => 'booking',
                'teacher_id' => $this->teacherA->id,
                'duration_minutes' => 20,
                'is_trial' => true,
            ])
            ->assertStatus(422);

        // Blocked on multi-lesson packs
        $pack = TeacherPackage::create([
            'teacher_id' => $this->teacherA->id,
            'title' => '5-Hour Fluency Pack',
            'total_hours' => 5,
            'total_minutes' => 300,
            'price' => 450000,
            'is_active' => true,
        ]);

        $this->actingAs($this->pupilA)
            ->postJson(route('voucher.validate'), [
                'voucher_code' => 'ONLYALPHA20',
                'context' => 'package',
                'package_id' => $pack->id,
            ])
            ->assertStatus(422);
    }

    public function test_teacher_and_pupil_scoped_promo_rules_enforced_at_booking(): void
    {
        $promo = PromoCode::create([
            'code' => 'TEACHER35K',
            'discount_type' => 'fixed_uzs',
            'discount_value' => 35000,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'specific',
            'pupil_scope' => 'specific',
            'exclude_trials' => true,
            'max_uses' => 5,
            'max_uses_per_pupil' => 1,
            'is_active' => true,
        ]);
        $promo->teachers()->sync([$this->teacherA->id]);
        $promo->pupils()->sync([$this->pupilA->id]);

        $startAt = Carbon::parse('next monday 10:00:00', 'Asia/Tashkent');
        $endAt = $startAt->copy()->addMinutes(60);

        // Pupil B (not selected) rejected
        $this->actingAs($this->pupilB)
            ->postJson(route('bookings.store'), [
                'teacher_id' => $this->teacherA->id,
                'pupil_id' => $this->pupilB->id,
                'start_at' => $startAt->toIso8601String(),
                'end_at' => $endAt->toIso8601String(),
                'topics' => ['speaking'],
                'duration_minutes' => 60,
                'promo_code' => 'TEACHER35K',
            ])
            ->assertStatus(422);

        // Pupil A booking Teacher B (not assigned) rejected
        $this->actingAs($this->pupilA)
            ->postJson(route('bookings.store'), [
                'teacher_id' => $this->teacherB->id,
                'pupil_id' => $this->pupilA->id,
                'start_at' => $startAt->toIso8601String(),
                'end_at' => $endAt->toIso8601String(),
                'topics' => ['speaking'],
                'duration_minutes' => 60,
                'promo_code' => 'TEACHER35K',
            ])
            ->assertStatus(422);

        // Pupil A booking trial rejected
        $this->actingAs($this->pupilA)
            ->postJson(route('bookings.store'), [
                'teacher_id' => $this->teacherA->id,
                'pupil_id' => $this->pupilA->id,
                'start_at' => $startAt->toIso8601String(),
                'end_at' => $startAt->copy()->addMinutes(20)->toIso8601String(),
                'topics' => ['speaking'],
                'is_trial' => true,
                'duration_minutes' => 20,
                'promo_code' => 'TEACHER35K',
            ])
            ->assertStatus(422);

        // Pupil A booking Teacher A paid single lesson succeeds
        $res = $this->actingAs($this->pupilA)
            ->postJson(route('bookings.store'), [
                'teacher_id' => $this->teacherA->id,
                'pupil_id' => $this->pupilA->id,
                'start_at' => $startAt->toIso8601String(),
                'end_at' => $endAt->toIso8601String(),
                'topics' => ['speaking'],
                'duration_minutes' => 60,
                'promo_code' => 'teacher35k',
            ]);

        $res->assertStatus(201);
        $appointmentData = $res->json('data');

        $this->assertEquals(35000, $appointmentData['discount_amount']);
        $this->assertEquals(65000, $appointmentData['price']);
        $this->assertEquals($promo->id, $appointmentData['promo_code_id']);
        $this->assertEquals('platform_funded', $appointmentData['promo_funding_mode']);
        $this->assertEquals(35000, $appointmentData['platform_subsidy_amount']);

        $promo->refresh();
        $this->assertEquals(1, $promo->used_count);

        $redemption = PromoCodeRedemption::where('promo_code_id', $promo->id)
            ->where('appointment_id', $appointmentData['id'])
            ->first();
        $this->assertNotNull($redemption);
        $this->assertEquals('redeemed', $redemption->status);

        // Second booking by same pupil exceeds max_uses_per_pupil = 1
        $secondStart = Carbon::parse('next monday 14:00:00', 'Asia/Tashkent');
        $this->actingAs($this->pupilA)
            ->postJson(route('bookings.store'), [
                'teacher_id' => $this->teacherA->id,
                'pupil_id' => $this->pupilA->id,
                'start_at' => $secondStart->toIso8601String(),
                'end_at' => $secondStart->copy()->addMinutes(60)->toIso8601String(),
                'topics' => ['speaking'],
                'duration_minutes' => 60,
                'promo_code' => 'TEACHER35K',
            ])
            ->assertStatus(422);

        // Rejection refunds promo redemption so pupil can reuse it
        app(BookingService::class)->reject($appointmentData['id'], 'Schedule conflict', $this->teacherA->id);

        $promo->refresh();
        $redemption->refresh();
        $this->assertEquals(0, $promo->used_count);
        $this->assertEquals('refunded', $redemption->status);
    }

    public function test_100_percent_promo_auto_confirms_on_approval(): void
    {
        $promo = PromoCode::create([
            'code' => 'FREE100',
            'discount_type' => 'percent',
            'discount_value' => 100,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'exclude_trials' => true,
            'max_uses_per_pupil' => 1,
            'is_active' => true,
        ]);

        // 100% single 1-on-1 lesson auto-confirms when approved
        $startAt = Carbon::parse('next monday 12:00:00', 'Asia/Tashkent');
        $res = $this->actingAs($this->pupilA)
            ->postJson(route('bookings.store'), [
                'teacher_id' => $this->teacherA->id,
                'pupil_id' => $this->pupilA->id,
                'start_at' => $startAt->toIso8601String(),
                'end_at' => $startAt->copy()->addMinutes(60)->toIso8601String(),
                'topics' => ['speaking'],
                'duration_minutes' => 60,
                'promo_code' => 'FREE100',
            ]);

        $res->assertStatus(201);
        $appointmentId = $res->json('data.id');
        $appointment = Appointment::findOrFail($appointmentId);
        $this->assertEquals(0, (int) $appointment->price);

        $approved = app(BookingService::class)->approve($appointment->id, $this->teacherA->id);
        $this->assertEquals('confirmed', $approved->status);
    }

    public function test_partner_commission_respects_platform_funded_vs_shared_split_modes(): void
    {
        $partner = PartnerOrganization::create([
            'name' => 'IELTS Hub',
            'legal_name' => 'IELTS Hub MChJ',
            'legal_type' => 'mchj',
            'inn_stir' => '305556677',
            'bank_account' => '20208000100000000007',
            'bank_mfo' => '00424',
            'bank_name' => 'Kapitalbank',
            'partner_code' => 'IELTSHUB',
            'commission_rate_bps' => 500,
            'status' => 'active',
        ]);

        PartnerAttribution::create([
            'partner_organization_id' => $partner->id,
            'pupil_id' => $this->pupilA->id,
            'attribution_source' => 'referral_link',
            'partner_code_used' => 'IELTSHUB',
            'attributed_at' => now()->subDay(),
        ]);

        PartnerAttribution::create([
            'partner_organization_id' => $partner->id,
            'pupil_id' => $this->pupilB->id,
            'attribution_source' => 'referral_link',
            'partner_code_used' => 'IELTSHUB',
            'attributed_at' => now()->subDay(),
        ]);

        $platformPromo = PromoCode::create([
            'code' => 'PLAT10',
            'discount_type' => 'percent',
            'discount_value' => 10,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'exclude_trials' => true,
            'max_uses_per_pupil' => 2,
            'is_active' => true,
        ]);

        $sharedPromo = PromoCode::create([
            'code' => 'SHARE10',
            'discount_type' => 'percent',
            'discount_value' => 10,
            'funding_mode' => 'shared_split',
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'exclude_trials' => true,
            'max_uses_per_pupil' => 2,
            'is_active' => true,
        ]);

        $commissionService = app(PartnerCommissionService::class);

        // 1) platform_funded (10% off): original 100,000 -> paid 90,000 -> net cash 88,200
        // Teacher protected at 80% of undiscounted net cash (98,000 * 0.80 = 78,400); ConvoMate takes 5,390; Partner 4,410
        $slot1 = Carbon::parse('next monday 15:00:00', 'Asia/Tashkent');
        $aptPlatform = Appointment::create([
            'teacher_id' => $this->teacherA->id,
            'pupil_id' => $this->pupilA->id,
            'start_at' => $slot1->copy()->utc(),
            'end_at' => $slot1->copy()->addMinutes(60)->utc(),
            'status' => 'completed',
            'completed_at' => now()->subMinutes(5),
            'price' => 90000,
            'original_price' => 100000,
            'discount_amount' => 10000,
            'platform_subsidy_amount' => 10000,
            'promo_code_id' => $platformPromo->id,
            'promo_funding_mode' => 'platform_funded',
            'payment_status' => 'paid',
            'is_promotional_zero_cash' => false,
            'meeting_started' => true,
        ]);

        $entryPlatform = $commissionService->accrueForCompletedAppointment($aptPlatform);
        $this->assertInstanceOf(PartnerCommissionEntry::class, $entryPlatform);
        $this->assertEquals(78400, $entryPlatform->teacher_amount);
        $this->assertEquals(5390, $entryPlatform->platform_amount);
        $this->assertEquals(4410, $entryPlatform->partner_amount);

        // 2) shared_split (10% off): original 100,000 -> paid 90,000 -> net cash 88,200 -> teacher 80% = 70,560
        $slot2 = Carbon::parse('next monday 17:00:00', 'Asia/Tashkent');
        $aptShared = Appointment::create([
            'teacher_id' => $this->teacherA->id,
            'pupil_id' => $this->pupilB->id,
            'start_at' => $slot2->copy()->utc(),
            'end_at' => $slot2->copy()->addMinutes(60)->utc(),
            'status' => 'completed',
            'completed_at' => now()->subMinutes(5),
            'price' => 90000,
            'original_price' => 100000,
            'discount_amount' => 10000,
            'platform_subsidy_amount' => 0,
            'promo_code_id' => $sharedPromo->id,
            'promo_funding_mode' => 'shared_split',
            'payment_status' => 'paid',
            'is_promotional_zero_cash' => false,
            'meeting_started' => true,
        ]);

        $entryShared = $commissionService->accrueForCompletedAppointment($aptShared);
        $this->assertInstanceOf(PartnerCommissionEntry::class, $entryShared);
        $this->assertEquals(70560, $entryShared->teacher_amount);
        $this->assertEquals(13230, $entryShared->platform_amount);
        $this->assertEquals(4410, $entryShared->partner_amount);
    }

    public function test_admin_can_create_tracking_only_no_discount_partner_promo_code_with_unlimited_student_uses(): void
    {
        $partner = PartnerOrganization::create([
            'name' => 'Registon Center',
            'legal_name' => 'Registon LLC',
            'legal_type' => 'mchj',
            'inn_stir' => '301999111',
            'bank_account' => '20208000100000000009',
            'bank_mfo' => '00424',
            'bank_name' => 'Kapitalbank',
            'partner_code' => 'REGISTON_TRK',
            'commission_rate_bps' => 500,
            'status' => 'active',
        ]);

        // Create tracking-only promo code (apply_discount = false, unlimited per student, linked to partner + teacherA)
        $this->actingAs($this->admin)->post(route('admin.promo-codes.store'), [
            'code' => 'REGISTON_ID',
            'title' => 'Registon Center',
            'apply_discount' => false,
            'teacher_scope' => 'specific',
            'teacher_ids' => [$this->teacherA->id],
            'partner_organization_ids' => [$partner->id],
            'pupil_scope' => 'all',
            'max_uses_per_pupil' => null,
            'send_notification' => false,
        ])->assertRedirect();

        $promo = PromoCode::where('code', 'REGISTON_ID')->firstOrFail();
        $this->assertSame(0, $promo->discount_value);
        $this->assertFalse($promo->hasDiscount());
        $this->assertSame('Tracking only', $promo->formatDiscountLabel());
        $this->assertNull($promo->max_uses_per_pupil);
        $this->assertTrue($promo->partnerOrganizations()->where('partner_organizations.id', $partner->id)->exists());
        $this->assertTrue($promo->teachers()->where('users.id', $this->teacherA->id)->exists());

        // Student validates code -> discount_amount = 0, exact final_price = 100000, has_discount = false
        $this->actingAs($this->pupilA)->postJson(route('voucher.validate'), [
            'voucher_code' => 'REGISTON_ID',
            'context' => 'booking',
            'teacher_id' => $this->teacherA->id,
            'duration_minutes' => 60,
            'is_trial' => false,
        ])->assertOk()->assertJson([
            'valid' => true,
            'voucher_type' => 'custom_promo',
            'voucher_code' => 'REGISTON_ID',
            'has_discount' => false,
            'discount_amount' => 0,
            'final_price' => 100000,
            'discount_label' => 'Registon Center',
        ]);

        // Student can book multiple sessions with the same unlimited tracking code
        $slot1 = Carbon::parse('next monday 10:00:00', 'Asia/Tashkent');
        $res1 = $this->actingAs($this->pupilA)->postJson(route('bookings.store'), [
            'teacher_id' => $this->teacherA->id,
            'pupil_id' => $this->pupilA->id,
            'start_at' => $slot1->toIso8601String(),
            'end_at' => $slot1->copy()->addMinutes(60)->toIso8601String(),
            'topics' => ['speaking'],
            'duration_minutes' => 60,
            'promo_code' => 'REGISTON_ID',
        ])->assertCreated();

        $slot2 = Carbon::parse('next monday 14:00:00', 'Asia/Tashkent');
        $res2 = $this->actingAs($this->pupilA)->postJson(route('bookings.store'), [
            'teacher_id' => $this->teacherA->id,
            'pupil_id' => $this->pupilA->id,
            'start_at' => $slot2->toIso8601String(),
            'end_at' => $slot2->copy()->addMinutes(60)->toIso8601String(),
            'topics' => ['speaking'],
            'duration_minutes' => 60,
            'promo_code' => 'REGISTON_ID',
        ])->assertCreated();

        $apt1 = Appointment::findOrFail($res1->json('data.id'));
        $apt2 = Appointment::findOrFail($res2->json('data.id'));

        $this->assertSame($promo->id, $apt1->promo_code_id);
        $this->assertSame(100000, (int) $apt1->price);
        $this->assertSame(100000, (int) $apt1->original_price);
        $this->assertSame(0, (int) $apt1->discount_amount);
        $this->assertSame($promo->id, $apt2->promo_code_id);
        $this->assertSame(2, $promo->fresh()->used_count);
    }

    public function test_admin_teachers_page_displays_private_teacher_earnings_breakdown(): void
    {
        $promo = PromoCode::create([
            'code' => 'CENTER_TRACK',
            'title' => 'Center Track',
            'discount_type' => 'percent',
            'discount_value' => 0,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'max_uses_per_pupil' => null,
            'is_active' => true,
        ]);

        // 1 promo-tracked completed paid session (100,000 gross -> 98,000 net -> 78,400 teacher)
        Appointment::create([
            'teacher_id' => $this->teacherA->id,
            'pupil_id' => $this->pupilA->id,
            'start_at' => now()->subDays(2),
            'end_at' => now()->subDays(2)->addHour(),
            'duration_minutes' => 60,
            'status' => 'completed',
            'payment_status' => 'paid',
            'price' => 100000,
            'gross_amount' => 100000,
            'gateway_provider' => 'humo_p2p',
            'gateway_fee_bps' => 200,
            'promo_code_id' => $promo->id,
            'promo_funding_mode' => 'platform_funded',
            'meeting_started' => true,
        ]);

        // 1 regular completed paid session (50,000 gross -> 49,000 net -> 39,200 teacher)
        Appointment::create([
            'teacher_id' => $this->teacherA->id,
            'pupil_id' => $this->pupilB->id,
            'start_at' => now()->subDay(),
            'end_at' => now()->subDay()->addHour(),
            'duration_minutes' => 60,
            'status' => 'completed',
            'payment_status' => 'paid',
            'price' => 50000,
            'gross_amount' => 50000,
            'gateway_provider' => 'humo_p2p',
            'gateway_fee_bps' => 200,
            'meeting_started' => true,
        ]);

        $response = $this->actingAs($this->admin)->get(route('admin.teachers'));
        $response->assertOk();

        $teachersProp = $response->original->getData()['page']['props']['teachers']['data'];
        $teacherRow = collect($teachersProp)->firstWhere('id', $this->teacherA->id);

        $this->assertNotNull($teacherRow);
        $this->assertSame(150000, $teacherRow['earnings']['total_gross_uzs']);
        $this->assertSame(117600, $teacherRow['earnings']['total_earnings_uzs']);
        $this->assertSame(2, $teacherRow['earnings']['completed_paid_sessions_count']);
        $this->assertSame(1, $teacherRow['earnings']['promo_sessions_count']);
        $this->assertSame(78400, $teacherRow['earnings']['promo_earnings_uzs']);
        $this->assertSame(39200, $teacherRow['earnings']['regular_earnings_uzs']);
    }

    public function test_promo_code_parses_tashkent_start_end_times_and_tracks_scheduled_state(): void
    {
        $nowTashkent = now('Asia/Tashkent');

        // Active now in Tashkent time (would have falsely shifted +5h if parsed as UTC)
        $this->actingAs($this->admin)->post(route('admin.promo-codes.store'), [
            'code' => 'ISCHOOL.LIVE+1',
            'title' => 'Active Tashkent Code',
            'apply_discount' => false,
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'starts_at' => $nowTashkent->copy()->subMinutes(10)->format('Y-m-d\TH:i'),
            'expires_at' => $nowTashkent->copy()->addMonths(6)->format('Y-m-d\TH:i'),
            'send_notification' => false,
        ])->assertRedirect();

        $activePromo = PromoCode::where('code', 'ISCHOOL.LIVE+1')->firstOrFail();
        $this->assertTrue($activePromo->isCurrentlyAvailable());
        $this->assertFalse($activePromo->isScheduled());

        // Future scheduled start in Tashkent
        $this->actingAs($this->admin)->post(route('admin.promo-codes.store'), [
            'code' => 'FUTURE#2027',
            'title' => 'Future Scheduled Code',
            'apply_discount' => false,
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'starts_at' => $nowTashkent->copy()->addHours(2)->format('Y-m-d\TH:i'),
            'expires_at' => $nowTashkent->copy()->addDays(10)->format('Y-m-d\TH:i'),
            'send_notification' => false,
        ])->assertRedirect();

        $scheduledPromo = PromoCode::where('code', 'FUTURE#2027')->firstOrFail();
        $this->assertFalse($scheduledPromo->isCurrentlyAvailable());
        $this->assertTrue($scheduledPromo->isScheduled());
    }

    public function test_admin_can_create_edit_partner_with_symbols_multiple_promos_and_view_teacher_student_breakdown(): void
    {
        // Create Partner with symbol-containing code
        $this->actingAs($this->admin)->post(route('admin.partners.store'), [
            'name' => 'ISchool Center',
            'legal_name' => 'ISchool MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'ischool-promo.1',
            'commission_rate_bps' => 500,
        ])->assertRedirect();

        $partner = PartnerOrganization::where('partner_code', 'ISCHOOL-PROMO.1')->firstOrFail();

        // Create two promo codes with symbols for the same partner
        $this->actingAs($this->admin)->post(route('admin.promo-codes.store'), [
            'code' => 'ISCHOOL-A#1',
            'title' => 'Batch A',
            'apply_discount' => false,
            'teacher_scope' => 'specific',
            'teacher_ids' => [$this->teacherA->id, $this->teacherB->id],
            'partner_organization_ids' => [$partner->id],
            'pupil_scope' => 'all',
            'send_notification' => false,
        ])->assertRedirect();

        $this->actingAs($this->admin)->post(route('admin.promo-codes.store'), [
            'code' => 'ISCHOOL+B*2',
            'title' => 'Batch B',
            'apply_discount' => false,
            'teacher_scope' => 'specific',
            'teacher_ids' => [$this->teacherA->id],
            'pupil_scope' => 'all',
            'send_notification' => false,
        ])->assertRedirect();

        $promoA = PromoCode::where('code', 'ISCHOOL-A#1')->firstOrFail();
        $promoB = PromoCode::where('code', 'ISCHOOL+B*2')->firstOrFail();

        // Edit partner details + link BOTH promo codes directly from partner update
        $this->actingAs($this->admin)->put(route('admin.partners.update', $partner), [
            'name' => 'ISchool Academy Updated',
            'legal_name' => 'ISchool Education MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'ISCHOOL-PRO+2',
            'commission_rate_bps' => 1000, // 10%
            'status' => 'active',
            'promo_code_ids' => [$promoA->id, $promoB->id],
        ])->assertRedirect();

        $partner->refresh();
        $this->assertSame('ISchool Academy Updated', $partner->name);
        $this->assertSame('ISCHOOL-PRO+2', $partner->partner_code);
        $this->assertSame(1000, $partner->commission_rate_bps);
        $this->assertSame(2, $partner->promoCodes()->count());

        // Create 2 completed paid sessions under promoA & promoB:
        // Teacher A + Pupil A (60m, 100,000 gross -> 98,000 net -> teacher 80% = 78,400, partner 10% = 9,800)
        Appointment::create([
            'teacher_id' => $this->teacherA->id,
            'pupil_id' => $this->pupilA->id,
            'start_at' => now()->subDays(2),
            'end_at' => now()->subDays(2)->addMinutes(60),
            'duration_minutes' => 60,
            'status' => 'completed',
            'payment_status' => 'paid',
            'price' => 100000,
            'gross_amount' => 100000,
            'gateway_provider' => 'humo_p2p',
            'gateway_fee_bps' => 200,
            'promo_code_id' => $promoA->id,
            'promo_funding_mode' => 'platform_funded',
            'meeting_started' => true,
        ]);

        // Teacher A + Pupil B (30m, 50,000 gross -> 49,000 net -> teacher 80% = 39,200, partner 10% = 4,900)
        Appointment::create([
            'teacher_id' => $this->teacherA->id,
            'pupil_id' => $this->pupilB->id,
            'start_at' => now()->subDay(),
            'end_at' => now()->subDay()->addMinutes(30),
            'duration_minutes' => 30,
            'status' => 'completed',
            'payment_status' => 'paid',
            'price' => 50000,
            'gross_amount' => 50000,
            'gateway_provider' => 'humo_p2p',
            'gateway_fee_bps' => 200,
            'promo_code_id' => $promoB->id,
            'promo_funding_mode' => 'platform_funded',
            'meeting_started' => true,
        ]);

        $response = $this->actingAs($this->admin)->get(route('admin.partners.index'));
        $response->assertOk();

        $partnersProp = $response->original->getData()['page']['props']['partners'];
        $row = collect($partnersProp)->firstWhere('id', $partner->id);

        $this->assertNotNull($row);
        $this->assertCount(2, $row['linked_promo_codes']);
        $this->assertSame(2, $row['total_teachers']); // Teacher A + Teacher B (assigned on promoA)
        $this->assertSame(2, $row['total_students']); // Pupil A + Pupil B
        $this->assertSame(2, $row['related_sessions_count']);
        $this->assertSame(90, $row['related_duration_minutes']);
        $this->assertSame(14700, $row['calculated_income_uzs']); // 9,800 + 4,900

        $teacherARow = collect($row['promo_teachers_breakdown'])->firstWhere('id', $this->teacherA->id);
        $this->assertSame(2, $teacherARow['sessions_count']);
        $this->assertSame(90, $teacherARow['total_duration_minutes']);
        $this->assertSame(117600, $teacherARow['teacher_earnings_uzs']); // 78,400 + 39,200
        $this->assertSame(14700, $teacherARow['partner_income_uzs']);

        $pupilARow = collect($row['promo_students_breakdown'])->firstWhere('id', $this->pupilA->id);
        $this->assertSame(1, $pupilARow['sessions_count']);
        $this->assertSame(60, $pupilARow['total_duration_minutes']);
        $this->assertSame(9800, $pupilARow['partner_income_uzs']);
    }
}
