<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SuperAdminManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_designated_super_admin_can_view_create_and_remove_admins(): void
    {
        $superAdmin = User::factory()->create([
            'role' => 'admin',
            'email' => 'shuhratodilbekov513@gmail.com',
            'full_name' => 'Shuhrat Super Admin',
        ]);
        $regularAdmin = User::factory()->create([
            'role' => 'admin',
            'email' => 'regular.admin@example.com',
        ]);
        $teacher = User::factory()->create(['role' => 'teacher']);
        $pupil = User::factory()->create(['role' => 'pupil']);

        // Non-super-admins receive 403 on all Super-Admin routes
        foreach ([$regularAdmin, $teacher, $pupil] as $user) {
            $this->actingAs($user)->get(route('admin.admins.index'))->assertStatus(403);
            $this->actingAs($user)->post(route('admin.admins.store'), [
                'email' => 'injected@example.com',
                'password' => 'StrongPass123!',
            ])->assertStatus(403);
            $this->actingAs($user)->delete(route('admin.admins.destroy', $regularAdmin))->assertStatus(403);
        }

        $this->assertDatabaseMissing('users', ['email' => 'injected@example.com']);

        // Regular admin receives is_super_admin = false in Inertia shared props
        $regularProps = $this->actingAs($regularAdmin)
            ->get(route('admin.partners.index'))
            ->original->getData()['page']['props'];
        $this->assertFalse($regularProps['auth']['is_super_admin']);

        // Super-Admin receives is_super_admin = true and can access /admin/admins
        $superResponse = $this->actingAs($superAdmin)->get(route('admin.admins.index'));
        $superResponse->assertOk();
        $superProps = $superResponse->original->getData()['page']['props'];
        $this->assertTrue($superProps['auth']['is_super_admin']);

        // Super-Admin creates a new admin with email + password
        $this->actingAs($superAdmin)
            ->post(route('admin.admins.store'), [
                'full_name' => 'Operations Admin',
                'email' => '  Ops.Admin@ConvoMate.uz ',
                'password' => 'OpsSecret123!',
            ])
            ->assertRedirect();

        $createdAdmin = User::where('email', 'ops.admin@convomate.uz')->firstOrFail();
        $this->assertSame('admin', $createdAdmin->role);
        $this->assertSame('Operations Admin', $createdAdmin->full_name);
        $this->assertTrue($createdAdmin->has_password);
        $this->assertNotNull($createdAdmin->email_verified_at);
        $this->assertTrue(Hash::check('OpsSecret123!', $createdAdmin->password));
        $this->assertFalse($createdAdmin->isSuperAdmin());

        // Super-Admin cannot delete themselves
        $this->actingAs($superAdmin)
            ->delete(route('admin.admins.destroy', $superAdmin))
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertDatabaseHas('users', ['id' => $superAdmin->id]);

        // Super-Admin can delete another admin
        $this->actingAs($superAdmin)
            ->delete(route('admin.admins.destroy', $createdAdmin))
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertDatabaseMissing('users', ['id' => $createdAdmin->id]);
    }
}
