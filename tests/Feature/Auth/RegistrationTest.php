<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Fortify\Features;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->skipUnlessFortifyHas(Features::registration());
    }

    public function test_registration_screen_can_be_rendered()
    {
        $response = $this->get(route('register'));

        $response->assertOk();
    }

    public function test_new_users_can_register_as_pupil()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Test Pupil',
            'email' => 'pupil@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'pupil',
            'learning_center_choice' => 'none',
            'age' => 16,
            'phone_number' => '+123456789',
            'level' => 'pre-intermediate',
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
        $this->assertDatabaseHas('users', [
            'email' => 'pupil@example.com',
            'role' => 'pupil',
        ]);
        $this->assertDatabaseHas('pupil_profiles', [
            'age' => 16,
            'phone_number' => '+123456789',
            'level' => 'pre-intermediate',
        ]);
    }

    private function defaultTeacherCertificate(): array
    {
        return [
            [
                'type' => 'ielts',
                'language' => 'english',
                'overall' => '8.5',
                'speaking' => '8.5',
                'file' => UploadedFile::fake()->create('cert.pdf', 100, 'application/pdf'),
            ],
        ];
    }

    public function test_new_users_can_register_as_teacher()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Test Teacher',
            'email' => 'teacher@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 28,
            'phone_number' => '+987654321',
            'overall_level' => 'IELTS 8.5',
            'speaking_band' => 8.5,
            'certificates' => $this->defaultTeacherCertificate(),
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
        $this->assertDatabaseHas('users', [
            'email' => 'teacher@example.com',
            'role' => 'teacher',
        ]);
        $this->assertDatabaseHas('teacher_profiles', [
            'age' => 28,
            'phone_number' => '+987654321',
            'overall_level' => 'IELTS 8.5',
            'speaking_band' => 8.5,
        ]);
    }

    public function test_registration_requires_valid_role()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'invalid_role',
        ]);

        $response->assertSessionHasErrors(['role']);
        $this->assertGuest();
    }

    public function test_new_users_can_register_as_teacher_with_labels()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Test Teacher Labels',
            'email' => 'teacher_labels@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 30,
            'phone_number' => '+987654321',
            'overall_level' => 'IELTS 8.5',
            'speaking_band' => 8.5,
            'labels' => ['mock', 'freestyle'],
            'certificates' => $this->defaultTeacherCertificate(),
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
        $this->assertDatabaseHas('users', [
            'email' => 'teacher_labels@example.com',
            'role' => 'teacher',
        ]);

        $teacher = User::where('email', 'teacher_labels@example.com')->first();
        $this->assertEquals(['mock', 'freestyle'], $teacher->teacherProfile->labels);
    }

    public function test_new_users_can_register_as_teacher_under_18()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Young Teacher',
            'email' => 'young_teacher@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 16,
            'phone_number' => '+987654321',
            'overall_level' => 'IELTS 8.5',
            'speaking_band' => 8.5,
            'certificates' => $this->defaultTeacherCertificate(),
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
        $this->assertDatabaseHas('teacher_profiles', [
            'age' => 16,
            'overall_level' => 'IELTS 8.5',
        ]);
    }

    public function test_new_users_can_register_as_teacher_with_practice_qa_label()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'QA Teacher',
            'email' => 'qa_teacher@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 25,
            'phone_number' => '+987654321',
            'overall_level' => 'IELTS 8.0',
            'speaking_band' => 8.0,
            'labels' => ['practice q&a', 'lessons'],
            'certificates' => $this->defaultTeacherCertificate(),
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
        $teacher = User::where('email', 'qa_teacher@example.com')->first();
        $this->assertEquals(['practice q&a', 'lessons'], $teacher->teacherProfile->labels);
    }

    public function test_registration_can_upload_multiple_certificates()
    {
        Storage::fake(env('FILESYSTEM_DISK', 'public'));
        Storage::fake('gcs');

        $response = $this->post(route('register.store'), [
            'name' => 'Certificate Teacher',
            'email' => 'cert_teacher@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 28,
            'phone_number' => '+987654321',
            'overall_level' => 'IELTS 8.0',
            'speaking_band' => 8.0,
            'ielts_certificates' => [
                UploadedFile::fake()->create('cert1.jpg', 100, 'image/jpeg'),
                UploadedFile::fake()->create('doc2.pdf', 100, 'application/pdf'),
            ],
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));

        $teacher = User::where('email', 'cert_teacher@example.com')->first();
        $certs = $teacher->teacherProfile->certificates;

        $this->assertCount(2, $certs);
        $this->assertEquals('cert1.jpg', $certs[0]['title']);
        $this->assertTrue(str_starts_with($certs[0]['file_url'], '/storage/') || str_contains($certs[0]['file_url'], 'storage.googleapis.com') || str_contains($certs[0]['file_url'], 'cert1.jpg'));
        $this->assertEquals('doc2.pdf', $certs[1]['title']);
        $this->assertTrue(str_starts_with($certs[1]['file_url'], '/storage/') || str_contains($certs[1]['file_url'], 'storage.googleapis.com') || str_contains($certs[1]['file_url'], 'doc2.pdf'));
    }

    public function test_new_teacher_can_register_with_structured_multilingual_certificates()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Structured Teacher',
            'email' => 'structured_teacher@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 29,
            'phone_number' => '+998909876543',
            'certificates' => [
                [
                    'type' => 'topik2',
                    'language' => 'korean',
                    'overall' => 'Level 5 (210)',
                    'reading' => '70',
                    'listening' => '75',
                    'writing' => '65',
                    'file' => UploadedFile::fake()->create('topik.pdf', 100, 'application/pdf'),
                ],
                [
                    'type' => 'cefr',
                    'language' => 'german',
                    'overall' => 'B2',
                    'listening' => 'B2',
                    'reading' => 'B2',
                    'writing' => 'B1',
                    'speaking' => 'B2',
                    'file' => UploadedFile::fake()->create('cefr.png', 100, 'image/png'),
                ],
            ],
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));

        $teacher = User::where('email', 'structured_teacher@example.com')->first();
        $certs = $teacher->teacherProfile->certificates;

        $this->assertCount(2, $certs);
        $this->assertEquals('topik2', $certs[0]['type']);
        $this->assertEquals('korean', $certs[0]['language']);
        $this->assertEquals('Level 5 (210)', $certs[0]['overall']);
        $this->assertEquals('70', $certs[0]['reading']);

        $this->assertEquals('cefr', $certs[1]['type']);
        $this->assertEquals('german', $certs[1]['language']);
        $this->assertEquals('B2', $certs[1]['overall']);
        $this->assertEquals('B2', $certs[1]['listening']);
        $this->assertEquals('B2', $certs[1]['speaking']);
    }

    public function test_new_teacher_can_register_with_formatted_price_string()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Price Teacher',
            'email' => 'price_teacher@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 30,
            'phone_number' => '+998901234567',
            'price' => '65 000',
            'certificates' => $this->defaultTeacherCertificate(),
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));

        $teacher = User::where('email', 'price_teacher@example.com')->first();
        $this->assertSame(65000, $teacher->teacherProfile->price);
    }

    public function test_new_teacher_can_register_with_empty_or_zero_price()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Free Teacher',
            'email' => 'free_teacher@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 25,
            'phone_number' => '+998907654321',
            'price' => '',
            'certificates' => $this->defaultTeacherCertificate(),
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));

        $teacher = User::where('email', 'free_teacher@example.com')->first();
        $this->assertSame(0, $teacher->teacherProfile->price);
    }

    public function test_teacher_registration_fails_without_certificates(): void
    {
        $response = $this->post(route('register.store'), [
            'name' => 'No Cert Teacher',
            'email' => 'nocert@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 28,
            'phone_number' => '+998901234567',
            'overall_level' => 'IELTS 8.0',
            'speaking_band' => 8.0,
        ]);

        $response->assertSessionHasErrors(['certificates']);
        $this->assertGuest();
    }

    public function test_teacher_registration_fails_when_certificate_has_no_file(): void
    {
        $response = $this->post(route('register.store'), [
            'name' => 'No File Teacher',
            'email' => 'nofile@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 28,
            'phone_number' => '+998901234567',
            'certificates' => [
                [
                    'type' => 'ielts',
                    'language' => 'english',
                    'overall' => '8.0',
                    'speaking' => '8.0',
                    'file' => null,
                ],
            ],
        ]);

        $response->assertSessionHasErrors(['certificates.0.file']);
        $this->assertGuest();
    }

    public function test_teacher_registration_fails_with_invalid_file_extension(): void
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Bad File Teacher',
            'email' => 'badfile@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 28,
            'phone_number' => '+998901234567',
            'certificates' => [
                [
                    'type' => 'ielts',
                    'language' => 'english',
                    'overall' => '8.0',
                    'speaking' => '8.0',
                    'file' => UploadedFile::fake()->create('malicious.exe', 100, 'application/octet-stream'),
                ],
            ],
        ]);

        $response->assertSessionHasErrors(['certificates.0.file']);
        $this->assertGuest();
    }

    public function test_teacher_registration_fails_when_file_exceeds_max_size(): void
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Oversized Teacher',
            'email' => 'oversized@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 28,
            'phone_number' => '+998901234567',
            'certificates' => [
                [
                    'type' => 'ielts',
                    'language' => 'english',
                    'overall' => '8.0',
                    'speaking' => '8.0',
                    'file' => UploadedFile::fake()->create('huge.pdf', 15000, 'application/pdf'),
                ],
            ],
        ]);

        $response->assertSessionHasErrors(['certificates.0.file']);
        $this->assertGuest();
    }

    public function test_registration_rejects_invalid_phone_numbers()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Valid Name',
            'email' => 'invalid_phone@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'pupil',
            'learning_center_choice' => 'none',
            'age' => 20,
            'phone_number' => '12345',
            'level' => 'beginner',
        ]);

        $response->assertSessionHasErrors(['phone_number']);
        $this->assertGuest();
    }

    public function test_registration_normalizes_and_accepts_valid_uzbek_phone_number()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Valid Uzbek User',
            'email' => 'uzbek_user@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'pupil',
            'learning_center_choice' => 'none',
            'age' => 20,
            'phone_number' => '+998 90 123 45 67',
            'level' => 'beginner',
        ]);

        $this->assertAuthenticated();
        $this->assertDatabaseHas('pupil_profiles', [
            'phone_number' => '+998901234567',
        ]);
    }

    public function test_registration_rejects_names_with_digits_or_symbols()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'John123',
            'email' => 'john123@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'pupil',
            'age' => 20,
            'phone_number' => '+998901234567',
            'level' => 'beginner',
        ]);

        $response->assertSessionHasErrors(['name']);
        $this->assertGuest();
    }

    public function test_registration_normalizes_email_to_lowercase()
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Case Sensitive Email',
            'email' => 'LOWERCASE_TEST@EXAMPLE.COM',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'pupil',
            'learning_center_choice' => 'none',
            'age' => 20,
            'phone_number' => '+998901234567',
            'level' => 'beginner',
        ]);

        $this->assertAuthenticated();
        $this->assertDatabaseHas('users', [
            'email' => 'lowercase_test@example.com',
        ]);
    }

    public function test_teacher_registration_stores_uploaded_certificate_file()
    {
        $disk = config('filesystems.default', 'public');
        Storage::fake($disk);

        $fakePdf = UploadedFile::fake()->create('my_ielts_cert.pdf', 500, 'application/pdf');

        $response = $this->post(route('register.store'), [
            'name' => 'Certified Teacher',
            'email' => 'certified_teacher@example.com',
            'password' => 'Password1',
            'password_confirmation' => 'Password1',
            'role' => 'teacher',
            'learning_center_choice' => 'none',
            'age' => 26,
            'phone_number' => '+998901234567',
            'certificates' => [
                [
                    'type' => 'ielts',
                    'language' => 'english',
                    'overall' => '8.0',
                    'listening' => '8.5',
                    'reading' => '8.0',
                    'writing' => '7.5',
                    'speaking' => '8.0',
                    'file' => $fakePdf,
                ],
            ],
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));

        $user = User::where('email', 'certified_teacher@example.com')->first();
        $this->assertNotNull($user);
        $this->assertNotNull($user->teacherProfile);

        $certs = $user->teacherProfile->certificates;
        $this->assertIsArray($certs);
        $this->assertCount(1, $certs);
        $this->assertEquals('my_ielts_cert.pdf', $certs[0]['file_name']);
        $this->assertNotEmpty($certs[0]['file_url']);
        $this->assertEquals('pending', $certs[0]['status']);
    }
}
