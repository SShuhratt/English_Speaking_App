<?php

namespace Tests\Feature;

use App\Models\PartnerOrganization;
use App\Models\TeacherProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminPartnerTeachersTest extends TestCase
{
    use RefreshDatabase;

    private function createVerifiedTeacher(string $name, string $email): User
    {
        $teacher = User::factory()->create([
            'role' => 'teacher',
            'full_name' => $name,
            'email' => $email,
        ]);

        TeacherProfile::create([
            'user_id' => $teacher->id,
            'price' => 50000,
            'is_verified' => true,
            'accepts_institutional_vouchers' => false,
        ]);

        return $teacher;
    }

    private function createUnverifiedTeacher(string $name, string $email): User
    {
        $teacher = User::factory()->create([
            'role' => 'teacher',
            'full_name' => $name,
            'email' => $email,
        ]);

        TeacherProfile::create([
            'user_id' => $teacher->id,
            'price' => 45000,
            'is_verified' => false,
            'accepts_institutional_vouchers' => false,
        ]);

        return $teacher;
    }

    public function test_admin_can_create_partner_without_partner_code_and_bind_only_verified_teachers(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $verifiedA = $this->createVerifiedTeacher('Verified Alice', 'alice@example.com');
        $verifiedB = $this->createVerifiedTeacher('Verified Bob', 'bob@example.com');
        $unverified = $this->createUnverifiedTeacher('Pending Eve', 'eve@example.com');

        $response = $this->actingAs($admin)->post('/admin/partners', [
            'name' => 'Registon Center',
            'legal_name' => 'Registon Education MChJ',
            'legal_type' => 'mchj',
            'commission_rate_bps' => 500,
            'teacher_ids' => [$verifiedA->id, $verifiedB->id, $unverified->id],
        ]);

        $response->assertRedirect();
        $response->assertSessionHasNoErrors();

        $partner = PartnerOrganization::where('name', 'Registon Center')->firstOrFail();

        $this->assertNotEmpty($partner->partner_code);
        $this->assertEqualsCanonicalizing(
            [$verifiedA->id, $verifiedB->id],
            $partner->teachers()->pluck('users.id')->all(),
        );
        $this->assertDatabaseMissing('partner_organization_teachers', [
            'partner_organization_id' => $partner->id,
            'teacher_id' => $unverified->id,
        ]);

        $pivotRows = DB::table('partner_organization_teachers')
            ->where('partner_organization_id', $partner->id)
            ->get();

        $this->assertCount(2, $pivotRows);
        foreach ($pivotRows as $row) {
            $this->assertNotEmpty($row->id);
            $this->assertSame('active', $row->status);
            $this->assertSame($admin->id, $row->added_by_user_id);
        }
    }

    public function test_admin_partners_index_exposes_verified_teachers_and_bound_teacher_breakdown(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $verifiedBound = $this->createVerifiedTeacher('Bound Teacher', 'bound@example.com');
        $verifiedUnbound = $this->createVerifiedTeacher('Available Teacher', 'available@example.com');
        $unverified = $this->createUnverifiedTeacher('Unverified Teacher', 'unverified@example.com');

        $partner = PartnerOrganization::create([
            'name' => 'ISchool Center',
            'legal_name' => 'ISchool MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'ISCHOOLAUTO1',
            'commission_rate_bps' => 500,
            'status' => 'active',
        ]);

        $partner->teachers()->sync([
            $verifiedBound->id => [
                'status' => 'active',
                'added_by_user_id' => $admin->id,
            ],
        ]);

        $this->actingAs($admin)
            ->get('/admin/partners')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/partners')
                ->has('verifiedTeachers', 2)
                ->where('verifiedTeachers', function ($teachers) use ($verifiedBound, $verifiedUnbound, $unverified) {
                    $ids = collect($teachers)->pluck('id')->all();

                    return in_array($verifiedBound->id, $ids, true)
                        && in_array($verifiedUnbound->id, $ids, true)
                        && ! in_array($unverified->id, $ids, true);
                })
                ->where('partners.0.bound_teacher_ids', [$verifiedBound->id])
                ->where('partners.0.total_teachers', 1)
                ->where('partners.0.promo_teachers_breakdown.0.id', $verifiedBound->id)
            );
    }

    public function test_admin_can_update_partner_without_partner_code_and_resync_verified_teachers(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $teacherOne = $this->createVerifiedTeacher('Teacher One', 't1@example.com');
        $teacherTwo = $this->createVerifiedTeacher('Teacher Two', 't2@example.com');
        $unverified = $this->createUnverifiedTeacher('Unverified Three', 't3@example.com');

        $partner = PartnerOrganization::create([
            'name' => 'Target Academy',
            'legal_name' => 'Target Academy MChJ',
            'legal_type' => 'mchj',
            'partner_code' => 'TARGETKEEP99',
            'commission_rate_bps' => 500,
            'status' => 'active',
        ]);

        $partner->teachers()->sync([
            $teacherOne->id => [
                'status' => 'active',
                'added_by_user_id' => $admin->id,
            ],
        ]);

        $response = $this->actingAs($admin)->put("/admin/partners/{$partner->id}", [
            'name' => 'Target Academy Updated',
            'legal_name' => 'Target Academy MChJ',
            'legal_type' => 'mchj',
            'commission_rate_bps' => 700,
            'status' => 'active',
            'teacher_ids' => [$teacherTwo->id, $unverified->id],
        ]);

        $response->assertRedirect();
        $response->assertSessionHasNoErrors();

        $partner->refresh();

        $this->assertSame('Target Academy Updated', $partner->name);
        $this->assertSame('TARGETKEEP99', $partner->partner_code);
        $this->assertSame(700, $partner->commission_rate_bps);
        $this->assertSame([$teacherTwo->id], $partner->teachers()->pluck('users.id')->all());
        $this->assertDatabaseMissing('partner_organization_teachers', [
            'partner_organization_id' => $partner->id,
            'teacher_id' => $teacherOne->id,
        ]);
        $this->assertDatabaseMissing('partner_organization_teachers', [
            'partner_organization_id' => $partner->id,
            'teacher_id' => $unverified->id,
        ]);
    }
}
