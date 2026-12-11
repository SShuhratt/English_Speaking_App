<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\PartnerOrganization;
use App\Models\PartnerOrganizationUser;
use App\Models\PartnerPass;
use App\Models\PartnerPassBatch;
use App\Models\PartnerVoucher;
use App\Models\PartnerVoucherBatch;
use App\Models\PromoCode;
use App\Models\TeacherAvailability;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Services\P2pQuotaService;
use App\Services\PartnerPassService;
use App\Services\PartnerVoucherService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class MonetizationFeatureFlagsTest extends TestCase
{
    use RefreshDatabase;

    public function test_p2p_speaking_is_unlimited_and_partner_pass_actions_are_disabled_by_default(): void
    {
        $this->assertFalse(config('monetization.partner_pass_enabled'));
        $this->assertFalse(config('monetization.prepaid_vouchers_enabled'));

        $pupil = User::factory()->create(['role' => 'pupil']);

        /** @var P2pQuotaService $quotaService */
        $quotaService = app(P2pQuotaService::class);
        $quotaService->recordUsageSeconds($pupil, 10000);
        $allowance = $quotaService->checkAllowance($pupil);

        $this->assertTrue($allowance['allowed']);
        $this->assertTrue($allowance['unlimited']);
        $this->assertSame('unlimited_free', $allowance['tier']);
        $this->assertNull($allowance['daily_limit_minutes']);

        $this->actingAs($pupil)
            ->postJson(route('pupil.partner-pass.redeem'), ['pass_code' => 'PASS-ANY123'])
            ->assertStatus(403);

        $this->actingAs($pupil)
            ->postJson(route('pupil.partner-pass.purchase'))
            ->assertStatus(403);
    }

    public function test_prepaid_partner_vouchers_are_rejected_when_disabled_while_promo_codes_keep_working(): void
    {
        $partner = PartnerOrganization::create([
            'name' => 'Disabled Voucher Center',
            'legal_name' => 'Disabled Voucher MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'DVC26',
            'commission_rate_bps' => 500,
            'status' => 'active',
        ]);

        $batch = PartnerVoucherBatch::create([
            'partner_organization_id' => $partner->id,
            'title' => 'Mock Batch',
            'bundle_type' => 'mock_speaking',
            'lesson_duration_minutes' => 60,
            'max_lesson_price_uzs' => 100000,
            'unit_face_value_uzs' => 100000,
            'wholesale_discount_percent' => 15,
            'unit_wholesale_price_uzs' => 85000,
            'quantity' => 1,
            'total_paid_upfront_uzs' => 85000,
            'payment_status' => 'paid',
            'paid_at' => now(),
            'validity_days' => 60,
            'valid_until' => now()->addDays(60),
        ]);

        $voucher = PartnerVoucher::create([
            'batch_id' => $batch->id,
            'partner_organization_id' => $partner->id,
            'code' => 'DVC-VOUCHER-1',
            'status' => 'available',
            'expires_at' => now()->addDays(60),
        ]);

        $teacher = User::factory()->create(['role' => 'teacher']);
        TeacherProfile::create([
            'user_id' => $teacher->id,
            'price' => 100000,
            'is_verified' => true,
            'accepts_institutional_vouchers' => true,
        ]);

        $startAt = Carbon::parse('next monday 10:00:00', 'Asia/Tashkent');
        TeacherAvailability::create([
            'teacher_id' => $teacher->id,
            'start_at' => $startAt->copy()->utc(),
            'end_at' => $startAt->copy()->addHours(4)->utc(),
        ]);

        $pupil = User::factory()->create(['role' => 'pupil']);

        // PartnerVoucher validation rejected with 422
        $this->actingAs($pupil)
            ->postJson(route('voucher.validate'), [
                'voucher_code' => 'DVC-VOUCHER-1',
                'context' => 'booking',
                'teacher_id' => $teacher->id,
                'duration_minutes' => 60,
            ])
            ->assertStatus(422)
            ->assertJson([
                'valid' => false,
                'message' => 'Prepaid partner vouchers are currently disabled.',
            ]);

        // Booking with PartnerVoucher rejected with 422
        $this->actingAs($pupil)
            ->postJson(route('bookings.store'), [
                'teacher_id' => $teacher->id,
                'pupil_id' => $pupil->id,
                'start_at' => $startAt->toIso8601String(),
                'end_at' => $startAt->copy()->addMinutes(60)->toIso8601String(),
                'topics' => ['speaking'],
                'duration_minutes' => 60,
                'partner_voucher_code' => 'DVC-VOUCHER-1',
            ])
            ->assertStatus(422);

        // Custom PromoCode continues working normally
        PromoCode::create([
            'code' => 'TRACK-STILL-OK',
            'title' => 'Active Tracking',
            'discount_type' => 'percent',
            'discount_value' => 0,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'max_uses_per_pupil' => null,
            'is_active' => true,
        ]);

        $this->actingAs($pupil)
            ->postJson(route('voucher.validate'), [
                'voucher_code' => 'TRACK-STILL-OK',
                'context' => 'booking',
                'teacher_id' => $teacher->id,
                'duration_minutes' => 60,
            ])
            ->assertOk()
            ->assertJson(['valid' => true]);
    }

    public function test_admin_partners_unstarted_check_excludes_organic_sessions_and_passes_disabled_flags(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $teacher = User::factory()->create(['role' => 'teacher']);
        $pupil = User::factory()->create(['role' => 'pupil']);

        $partner = PartnerOrganization::create([
            'name' => 'Scoped Partner',
            'legal_name' => 'Scoped MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'SCOPED26',
            'commission_rate_bps' => 500,
            'status' => 'active',
        ]);

        $promo = PromoCode::create([
            'code' => 'SCOPED-PROMO',
            'title' => 'Scoped Partner Code',
            'discount_type' => 'percent',
            'discount_value' => 0,
            'funding_mode' => 'platform_funded',
            'teacher_scope' => 'all',
            'pupil_scope' => 'all',
            'max_uses_per_pupil' => null,
            'is_active' => true,
        ]);
        $partner->promoCodes()->attach($promo->id);

        // Organic non-partner unstarted completed session (should be excluded)
        $organic = Appointment::create([
            'teacher_id' => $teacher->id,
            'pupil_id' => $pupil->id,
            'start_at' => now()->subHours(4),
            'end_at' => now()->subHours(3),
            'duration_minutes' => 60,
            'status' => 'completed',
            'payment_status' => 'paid',
            'price' => 100000,
            'meeting_started' => false,
        ]);

        // Partner-promo unstarted completed session (should be included)
        $partnerAppt = Appointment::create([
            'teacher_id' => $teacher->id,
            'pupil_id' => $pupil->id,
            'start_at' => now()->subHours(2),
            'end_at' => now()->subHour(),
            'duration_minutes' => 60,
            'status' => 'completed',
            'payment_status' => 'paid',
            'price' => 100000,
            'promo_code_id' => $promo->id,
            'meeting_started' => false,
        ]);

        $response = $this->actingAs($admin)->get(route('admin.partners.index'));
        $response->assertOk();

        $props = $response->original->getData()['page']['props'];
        $this->assertFalse($props['partnerPassEnabled']);
        $this->assertFalse($props['prepaidVouchersEnabled']);

        $unstartedIds = collect($props['unstartedReviewAppointments'])->pluck('id')->all();
        $this->assertNotContains($organic->id, $unstartedIds);
        $this->assertContains($partnerAppt->id, $unstartedIds);
        $this->assertSame(1, $props['summary']['unstarted_completed_count']);
    }

    public function test_disabled_monetization_routes_and_services_block_direct_requests_and_do_not_leak_data(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $pupil = User::factory()->create(['role' => 'pupil']);
        $teacher = User::factory()->create(['role' => 'teacher']);
        $partnerUser = User::factory()->create(['role' => 'partner']);

        TeacherProfile::create([
            'user_id' => $teacher->id,
            'price' => 100000,
            'is_verified' => true,
            'accepts_institutional_vouchers' => false,
        ]);

        $partner = PartnerOrganization::create([
            'name' => 'Hardened Center',
            'legal_name' => 'Hardened MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'HARD26',
            'commission_rate_bps' => 500,
            'status' => 'active',
        ]);

        PartnerOrganizationUser::create([
            'partner_organization_id' => $partner->id,
            'user_id' => $partnerUser->id,
            'staff_role' => 'director',
            'is_active' => true,
        ]);

        $voucherBatch = PartnerVoucherBatch::create([
            'partner_organization_id' => $partner->id,
            'title' => 'Legacy Voucher Batch',
            'bundle_type' => 'mock_speaking',
            'lesson_duration_minutes' => 30,
            'max_lesson_price_uzs' => 60000,
            'unit_face_value_uzs' => 60000,
            'wholesale_discount_percent' => 15,
            'unit_wholesale_price_uzs' => 51000,
            'quantity' => 5,
            'total_paid_upfront_uzs' => 255000,
            'payment_status' => 'pending',
            'valid_until' => now()->addDays(30),
        ]);

        $passBatch = PartnerPassBatch::create([
            'partner_organization_id' => $partner->id,
            'title' => 'Legacy Pass Batch',
            'duration_days' => 30,
            'unit_retail_price_uzs' => 30000,
            'unit_wholesale_price_uzs' => 25000,
            'quantity' => 5,
            'total_paid_upfront_uzs' => 125000,
            'payment_status' => 'pending',
        ]);

        $retailPass = PartnerPass::create([
            'partner_organization_id' => $partner->id,
            'user_id' => $pupil->id,
            'source' => 'b2c_retail',
            'duration_days' => 30,
            'gross_amount' => 30000,
            'gateway_provider' => 'humo_p2p',
            'gateway_fee_bps' => 200,
            'gateway_fee_amount' => 600,
            'net_cash_amount' => 29400,
            'payment_status' => 'verifying',
            'status' => 'pending_payment',
        ]);

        // Admin Track B2 & B1 endpoints all return 403 at middleware level
        $this->actingAs($admin)->post(route('admin.partners.batches.store', $partner))->assertStatus(403);
        $this->actingAs($admin)->post(route('admin.partners.batches.activate', $voucherBatch))->assertStatus(403);
        $this->actingAs($admin)->post(route('admin.partners.pass-batches.store', $partner))->assertStatus(403);
        $this->actingAs($admin)->post(route('admin.partners.pass-batches.activate', $passBatch))->assertStatus(403);
        $this->actingAs($admin)->post(route('admin.partners.passes.confirm', $retailPass))->assertStatus(403);
        $this->actingAs($admin)->post(route('admin.partners.passes.reject', $retailPass))->assertStatus(403);
        $this->actingAs($admin)->post(route('admin.partners.settings.update'), [])->assertStatus(403);

        // Pupil Partner Pass upload receipt also returns 403
        $this->actingAs($pupil)->post(route('pupil.partner-pass.receipt', $retailPass))->assertStatus(403);

        // Forged teacher profile field accepts_institutional_vouchers cannot be flipped when disabled
        $this->actingAs($teacher)
            ->patch(route('profile.update'), [
                'full_name' => $teacher->full_name ?: 'Teacher Name',
                'accepts_institutional_vouchers' => true,
            ])
            ->assertRedirect();

        $this->assertFalse((bool) $teacher->teacherProfile->fresh()->accepts_institutional_vouchers);

        // Inertia responses zero out disabled batch/pass collections (zero data leak)
        $adminProps = $this->actingAs($admin)->get(route('admin.partners.index'))->original->getData()['page']['props'];
        $this->assertSame([], $adminProps['batches']);
        $this->assertSame([], $adminProps['passBatches']);
        $this->assertSame([], $adminProps['pendingRetailPasses']);
        $this->assertNull($adminProps['pricingConfig']);
        $this->assertSame(0, $adminProps['summary']['track_b2_upfront_uzs']);
        $this->assertSame(0, $adminProps['summary']['track_b1_upfront_uzs']);

        $partnerCodesProps = $this->actingAs($partnerUser)->get(route('partner.codes'))->original->getData()['page']['props'];
        $this->assertSame([], $partnerCodesProps['voucherBatches']);
        $this->assertSame([], $partnerCodesProps['passBatches']);

        $partnerDashProps = $this->actingAs($partnerUser)->get(route('partner.dashboard'))->original->getData()['page']['props'];
        $this->assertFalse($partnerDashProps['partnerPassEnabled']);
        $this->assertFalse($partnerDashProps['prepaidVouchersEnabled']);
        $this->assertSame(0, $partnerDashProps['vouchers_summary']['total']);
        $this->assertSame(0, $partnerDashProps['passes_summary']['total_b2b']);

        $profileProps = $this->actingAs($pupil)->get(route('profile.edit'))->original->getData()['page']['props'];
        $this->assertNull($profileProps['activePartnerPass']);
        $this->assertNull($profileProps['pendingPartnerPass']);
        $this->assertNull($profileProps['partnerPassPricing']);

        // Direct service calls are also guarded
        try {
            app(PartnerVoucherService::class)->createBatch($partner, ['title' => 'x', 'max_lesson_price_uzs' => 50000, 'unit_face_value_uzs' => 50000, 'quantity' => 5]);
            $this->fail('Expected PartnerVoucherService::createBatch to throw ValidationException when disabled.');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('voucher_code', $e->errors());
        }

        try {
            app(PartnerPassService::class)->createRetailPurchase($pupil);
            $this->fail('Expected PartnerPassService::createRetailPurchase to throw ValidationException when disabled.');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('partner_pass', $e->errors());
        }
    }
}
