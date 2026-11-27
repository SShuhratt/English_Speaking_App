<?php

namespace App\Actions\Fortify;

use App\Concerns\PasswordValidationRules;
use App\Concerns\ProfileValidationRules;
use App\Models\PartnerInviteCode;
use App\Models\PartnerOrganizationTeacher;
use App\Models\ReferralRecord;
use App\Models\User;
use App\Notifications\WelcomeNotification;
use App\Services\CertificateValidationService;
use App\Services\GamificationService;
use App\Services\PartnerAttributionService;
use App\Services\TenantContext;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\CreatesNewUsers;
use Throwable;

class CreateNewUser implements CreatesNewUsers
{
    use PasswordValidationRules, ProfileValidationRules;

    /**
     * Validate and create a newly registered user.
     *
     * @param  array<string, string>  $input
     */
    public function create(array $input): User
    {
        if (session()->has('google_register')) {
            // Generate a secure random password that satisfies all password rules:
            // min length of 6, mixed case, letters, and numbers.
            $randomPassword = Str::random(24).'aA1!@#$';
            $input['password'] = $input['password'] ?? $randomPassword;
            $input['password_confirmation'] = $input['password_confirmation'] ?? $randomPassword;
            $input['name'] = $input['name'] ?? session('google_register.name');
            $input['email'] = $input['email'] ?? session('google_register.email');
        }

        if (session()->has('telegram_register')) {
            $input['name'] = $input['name'] ?? session('telegram_register.name');
        }

        if (isset($input['email']) && is_string($input['email'])) {
            $input['email'] = mb_strtolower(trim($input['email']));
        }

        if (isset($input['name']) && is_string($input['name'])) {
            $input['name'] = trim(preg_replace('/\s+/', ' ', $input['name']));
        }

        if (isset($input['phone_number']) && is_string($input['phone_number'])) {
            $cleanedPhone = trim($input['phone_number']);
            $digitsOnly = preg_replace('/\D/', '', $cleanedPhone);

            if (str_starts_with($cleanedPhone, '+')) {
                $input['phone_number'] = '+'.$digitsOnly;
            } elseif (strlen($digitsOnly) === 9) {
                $input['phone_number'] = '+998'.$digitsOnly;
            } elseif (str_starts_with($digitsOnly, '998') && strlen($digitsOnly) === 12) {
                $input['phone_number'] = '+'.$digitsOnly;
            } else {
                $input['phone_number'] = preg_replace('/[^\d+]/', '', $cleanedPhone);
            }
        }

        $phoneRule = [
            'required',
            'string',
            'regex:/^(\+998\d{9}|\+(?!998)[1-9]\d{6,14})$/',
        ];

        $rules = array_merge(
            $this->profileRules(),
            [
                'password' => $this->passwordRules(),
                'phone_number' => $phoneRule,
            ]
        );

        // Add role-specific validation rules
        $role = $input['role'] ?? null;
        if ($role === 'teacher') {
            if (isset($input['price']) && is_string($input['price'])) {
                $sanitizedPrice = preg_replace('/\D/', '', $input['price']);
                $input['price'] = $sanitizedPrice !== '' ? (int) $sanitizedPrice : null;
            }

            $rules['age'] = ['required', 'integer', 'min:1', 'max:100'];
            $rules['phone_number'] = $phoneRule;
            $rules['overall_level'] = ['nullable', 'string', 'max:255'];
            $rules['speaking_band'] = ['nullable', 'numeric', 'min:0', 'max:9'];
            $rules['price'] = ['nullable', 'integer', 'min:0'];
            $rules['labels'] = ['nullable', 'array'];
            $rules['labels.*'] = ['string', 'in:mock,freestyle,lessons,business english,practice q&a,job interview prep'];
            $rules['certificates'] = ['nullable', 'array'];
            $rules['certificates.*.file'] = ['nullable', 'file', 'mimes:pdf,png,jpg,jpeg,webp,gif', 'max:10240'];
            $rules['certificate_files'] = ['nullable', 'array'];
            $rules['certificate_files.*'] = ['file', 'mimes:pdf,png,jpg,jpeg,webp,gif', 'max:10240'];
            $rules['ielts_certificates'] = ['nullable', 'array'];
            $rules['ielts_certificates.*'] = ['file', 'mimes:pdf,png,jpg,jpeg,webp,gif', 'max:10240'];
        } elseif ($role === 'pupil') {
            $rules['age'] = ['required', 'integer', 'min:1', 'max:100'];
            $rules['phone_number'] = $phoneRule;
            $rules['level'] = ['required', 'string', 'in:beginner,pre-intermediate,upper-intermediate,advanced,ielts_band,cefr_band'];
            $rules['ielts_certificates'] = ['nullable', 'array'];
            $rules['ielts_certificates.*'] = ['file', 'mimes:pdf,png,jpg,jpeg,webp,gif', 'max:10240'];
        }

        $messages = [
            'name.regex' => 'Name should only contain letters, spaces, and hyphens.',
            'name.min' => 'Name must be at least 2 characters.',
            'phone_number.regex' => 'Please enter a valid phone number (e.g. +998 90 123 45 67).',
            'email.email' => 'Please enter a valid email address.',
            'age.max' => 'Age cannot exceed 100 years.',
            'certificates.required' => 'Please upload your certificate file (PDF or image up to 10MB).',
            'certificates.min' => 'Please provide at least one certificate with an uploaded file.',
            'certificates.*.file.required' => 'Certificate file upload is required (PDF or image up to 10MB).',
            'certificates.*.file.mimes' => 'Certificate file must be a PDF or image (PNG, JPG, JPEG, WEBP).',
            'certificates.*.file.max' => 'Certificate file size must not exceed 10MB.',
            'certificate_files.*.mimes' => 'Certificate file must be a PDF or image (PNG, JPG, JPEG, WEBP).',
            'certificate_files.*.max' => 'Certificate file size must not exceed 10MB.',
            'ielts_certificates.*.mimes' => 'Certificate file must be a PDF or image (PNG, JPG, JPEG, WEBP).',
            'ielts_certificates.*.max' => 'Certificate file size must not exceed 10MB.',
        ];

        $validator = Validator::make($input, $rules, $messages);

        if ($role === 'teacher') {
            $validator->after(function ($validator) use ($input) {
                $hasDirectFiles = ! empty($input['certificate_files'] ?? request()->file('certificate_files'))
                    || ! empty($input['ielts_certificates'] ?? request()->file('ielts_certificates'));

                if ($hasDirectFiles) {
                    return;
                }

                $certs = $input['certificates'] ?? request()->file('certificates') ?? request()->input('certificates');
                if (is_string($certs)) {
                    $certs = json_decode($certs, true) ?? [];
                }

                if (empty($certs) || ! is_array($certs)) {
                    $validator->errors()->add('certificates', 'Please provide at least one certificate with an uploaded file.');

                    return;
                }

                foreach ($certs as $index => $cert) {
                    $hasFile = request()->hasFile("certificates.{$index}.file")
                        || (isset($cert['file']) && $cert['file'] instanceof UploadedFile)
                        || ! empty($cert['file_url']);

                    if (! $hasFile) {
                        $validator->errors()->add("certificates.{$index}.file", 'Certificate file upload is required (PDF or image up to 10MB).');
                    }
                }
            });
        }

        $validator->validate();

        $tenantContext = app(TenantContext::class);
        $tenantOrg = $tenantContext->get();
        $redeemedInvite = null;

        if ($tenantOrg) {
            $rawInviteCode = strtoupper(trim((string) ($input['invite_code'] ?? request()->input('invite_code') ?? '')));

            if (! $tenantOrg->canSelfRegister()) {
                if ($rawInviteCode === '') {
                    throw ValidationException::withMessages([
                        'invite_code' => ['This learning center requires an invite code to register.'],
                    ]);
                }

                $redeemedInvite = PartnerInviteCode::where('partner_organization_id', $tenantOrg->id)
                    ->where('code', $rawInviteCode)
                    ->first();

                if (! $redeemedInvite || ! $redeemedInvite->isRedeemable()) {
                    throw ValidationException::withMessages([
                        'invite_code' => ['This invite code is invalid, expired, or has reached its usage limit.'],
                    ]);
                }

                if ($role !== null && $redeemedInvite->role !== $role) {
                    throw ValidationException::withMessages([
                        'invite_code' => ["This invite code is only valid for {$redeemedInvite->role} accounts."],
                    ]);
                }
            } elseif ($rawInviteCode !== '') {
                $candidateInvite = PartnerInviteCode::where('partner_organization_id', $tenantOrg->id)
                    ->where('code', $rawInviteCode)
                    ->first();

                if (! $candidateInvite || ! $candidateInvite->isRedeemable()) {
                    throw ValidationException::withMessages([
                        'invite_code' => ['This invite code is invalid, expired, or has reached its usage limit.'],
                    ]);
                }

                if ($role !== null && $candidateInvite->role !== $role) {
                    throw ValidationException::withMessages([
                        'invite_code' => ["This invite code is only valid for {$candidateInvite->role} accounts."],
                    ]);
                }

                $redeemedInvite = $candidateInvite;
            }
        }

        $certsInput = $input['certificates'] ?? request()->input('certificates');
        if (is_string($certsInput)) {
            $certsInput = json_decode($certsInput, true) ?? [];
        }
        if (is_array($certsInput) && ! empty($certsInput)) {
            CertificateValidationService::assertValidCertificates($certsInput);
        }

        $partnerService = app(PartnerAttributionService::class);
        $partnerCode = $input['partner_code']
            ?? request()->query('partner')
            ?? request()->input('partner_code')
            ?? session(PartnerAttributionService::SESSION_KEY)
            ?? $input['ref']
            ?? request()->query('ref')
            ?? request()->input('ref')
            ?? session('referral_code');

        $partnerOrg = $tenantOrg && $role === 'pupil'
            ? $tenantOrg
            : ($role === 'pupil' ? $partnerService->findActiveOrganizationByCode($partnerCode) : null);
        $refCode = $partnerOrg ? null : ($input['ref'] ?? request()->query('ref') ?? request()->input('ref') ?? session('referral_code'));
        $referrer = ! empty($refCode) ? User::where('referral_code', strtoupper(trim((string) $refCode)))->first() : null;

        $disk = config('filesystems.default', 'public');
        $storedPaths = [];

        try {
            $certificates = $this->storeRegistrationCertificates($role, $disk, $input, $storedPaths);

            $user = DB::transaction(function () use ($input, $role, $referrer, $partnerOrg, $partnerService, $certificates, $tenantOrg, $redeemedInvite) {
                if ($redeemedInvite) {
                    $lockedInvite = PartnerInviteCode::lockForUpdate()->find($redeemedInvite->id);
                    if (! $lockedInvite || ! $lockedInvite->isRedeemable()) {
                        throw ValidationException::withMessages([
                            'invite_code' => ['This invite code is invalid, expired, or has reached its usage limit.'],
                        ]);
                    }
                    $lockedInvite->increment('used_count');
                }

                $user = User::create([
                    'name' => $input['name'],
                    'full_name' => $input['name'],
                    'email' => $input['email'],
                    'password' => Hash::make($input['password']),
                    'role' => $role,
                    'gender' => $input['gender'] ?? 'prefer_not_to_say',
                    'referred_by_id' => $referrer?->id,
                ]);

                $user->referral_code = GamificationService::generateReferralCode($user);
                $user->save();

                if ($referrer && $referrer->id !== $user->id) {
                    ReferralRecord::firstOrCreate(
                        ['referred_user_id' => $user->id],
                        [
                            'referrer_id' => $referrer->id,
                            'reward_granted' => false,
                        ]
                    );
                }

                if ($partnerOrg && $role === 'pupil') {
                    $partnerService->attributeNewPupil(
                        pupil: $user,
                        code: $partnerOrg->partner_code,
                        source: $redeemedInvite ? 'invite_code' : ($tenantOrg ? 'tenant_portal' : 'referral_link'),
                    );
                }

                if ($tenantOrg && $role === 'teacher' && $redeemedInvite) {
                    PartnerOrganizationTeacher::firstOrCreate(
                        [
                            'partner_organization_id' => $tenantOrg->id,
                            'teacher_id' => $user->id,
                        ],
                        [
                            'status' => 'active',
                        ]
                    );
                }

                session()->forget('referral_code');
                session()->forget(PartnerAttributionService::SESSION_KEY);
                session()->forget(PartnerAttributionService::SESSION_CAPTURED_AT_KEY);

                if (session()->has('google_register')) {
                    $googleData = session()->get('google_register');
                    $user->has_password = false;
                    $user->google_connected = false; // Basic login scopes granted; calendar connection is managed from dashboard
                    $user->google_access_token = $googleData['google_token'] ?? $googleData['access_token'] ?? null;
                    $user->google_refresh_token = $googleData['google_refresh_token'] ?? $googleData['refresh_token'] ?? null;
                    $expiresIn = $googleData['google_expires_in'] ?? $googleData['expires_in'] ?? null;
                    $user->google_token_expires_at = $expiresIn ? now()->addSeconds((int) $expiresIn) : null;
                    $user->google_scopes = $googleData['scopes'] ?? null;
                    $user->email_verified_at = now();
                    $user->save();

                    session()->forget('google_register');
                }

                if (session()->has('telegram_register')) {
                    $telegramData = session()->get('telegram_register');
                    $user->telegram_chat_id = $telegramData['telegram_chat_id'] ?? null;
                    $user->telegram_username = $telegramData['telegram_username'] ?? null;
                    $user->save();

                    session()->forget('telegram_register');
                }

                if ($role === 'teacher') {
                    $overallLevel = $input['overall_level'] ?? null;
                    $speakingBand = $input['speaking_band'] ?? null;

                    if (! empty($certificates) && is_array($certificates)) {
                        $firstCert = $certificates[0];
                        if (empty($overallLevel) && ! empty($firstCert['overall'])) {
                            $overallLevel = $firstCert['overall'];
                        }
                        if (empty($speakingBand) && ! empty($firstCert['speaking'])) {
                            $speakingBand = $firstCert['speaking'];
                        }
                    }

                    $user->teacherProfile()->create([
                        'age' => $input['age'],
                        'phone_number' => $input['phone_number'],
                        'overall_level' => $overallLevel ?? 'CEFR C1',
                        'speaking_band' => $speakingBand ?? 7.5,
                        'price' => isset($input['price']) && $input['price'] !== '' ? (int) $input['price'] : 0,
                        'labels' => $input['labels'] ?? null,
                        'certificates' => $certificates,
                        'experience_years' => 0.0,
                        'rating_cache' => 0.0,
                    ]);
                } elseif ($role === 'pupil') {
                    $user->pupilProfile()->create([
                        'age' => $input['age'],
                        'phone_number' => $input['phone_number'],
                        'level' => $input['level'],
                        'certificates' => $certificates,
                    ]);
                }

                return $user;
            });
        } catch (Throwable $e) {
            $this->cleanupStoredFiles($disk, $storedPaths);

            throw $e;
        }

        $user->notify(new WelcomeNotification($role));

        return $user;
    }

    /**
     * Store uploaded registration certificates outside the DB transaction so I/O does not hold row locks.
     *
     * @param  array<string, mixed>  $input
     * @param  array<int, string>  $storedPaths
     * @return array<int, mixed>|null
     */
    private function storeRegistrationCertificates(?string $role, string $disk, array $input, array &$storedPaths): ?array
    {
        if ($role === 'teacher') {
            $certsInput = $input['certificates'] ?? request()->input('certificates');
            if (is_string($certsInput)) {
                $certsInput = json_decode($certsInput, true) ?? [];
            }

            $uploadedFiles = $input['certificate_files']
                ?? $input['ielts_certificates']
                ?? request()->file('certificate_files')
                ?? request()->file('ielts_certificates')
                ?? [];

            $finalCertificates = [];
            if (is_array($certsInput) && ! empty($certsInput)) {
                foreach ($certsInput as $index => $certItem) {
                    $fileUrl = null;
                    $fileName = '';

                    $file = null;
                    if (request()->hasFile("certificates.{$index}.file")) {
                        $file = request()->file("certificates.{$index}.file");
                    } elseif (isset($certItem['file']) && $certItem['file'] instanceof UploadedFile) {
                        $file = $certItem['file'];
                    } elseif (isset($uploadedFiles[$index])) {
                        $file = $uploadedFiles[$index];
                    }

                    if ($file) {
                        $path = $file->store('certificates', $disk);
                        if ($path) {
                            $storedPaths[] = $path;
                            $fileUrl = Storage::disk($disk)->url($path);
                        }
                        $fileName = $file->getClientOriginalName();
                    }

                    $certType = $certItem['type'] ?? 'ielts';
                    $language = $certItem['language'] ?? 'english';
                    $customName = $certItem['custom_type_name'] ?? '';
                    $customLanguage = $certItem['custom_language'] ?? '';
                    $title = $certType === 'other' && ! empty($customName) ? $customName : strtoupper($certType);

                    $subScores = is_array($certItem['sub_scores'] ?? null) ? $certItem['sub_scores'] : [];
                    $standardKeys = ['type', 'language', 'custom_type_name', 'custom_language', 'title', 'overall', 'listening', 'reading', 'writing', 'speaking', 'file_url', 'file_name', 'status', 'sub_scores', 'id', 'isExisting', 'file'];
                    foreach ($certItem as $k => $v) {
                        if (! in_array($k, $standardKeys, true) && is_scalar($v) && $v !== '') {
                            $subScores[$k] = (string) $v;
                        }
                    }

                    $finalCertificates[] = [
                        'type' => $certType,
                        'language' => $language,
                        'custom_type_name' => $customName,
                        'custom_language' => $customLanguage,
                        'title' => $title,
                        'overall' => (string) ($certItem['overall'] ?? ''),
                        'listening' => (string) ($certItem['listening'] ?? ''),
                        'reading' => (string) ($certItem['reading'] ?? ''),
                        'writing' => (string) ($certItem['writing'] ?? ''),
                        'speaking' => (string) ($certItem['speaking'] ?? ''),
                        'sub_scores' => $subScores,
                        'file_url' => $fileUrl,
                        'file_name' => $fileName,
                        'status' => 'pending',
                    ];
                }
            } elseif (! empty($uploadedFiles)) {
                foreach ($uploadedFiles as $file) {
                    $path = $file->store('certificates', $disk);
                    if ($path) {
                        $storedPaths[] = $path;
                    }
                    $finalCertificates[] = [
                        'type' => 'ielts',
                        'language' => 'english',
                        'custom_type_name' => '',
                        'custom_language' => '',
                        'title' => $file->getClientOriginalName(),
                        'overall' => '',
                        'listening' => '',
                        'reading' => '',
                        'writing' => '',
                        'speaking' => '',
                        'file_url' => $path ? Storage::disk($disk)->url($path) : null,
                        'file_name' => $file->getClientOriginalName(),
                        'status' => 'pending',
                    ];
                }
            }

            return $finalCertificates;
        }

        if ($role === 'pupil') {
            $pupilFiles = $input['ielts_certificates'] ?? request()->file('ielts_certificates');
            if (! empty($pupilFiles) && is_array($pupilFiles)) {
                $certsArray = [];
                foreach ($pupilFiles as $file) {
                    $path = $file->store('certificates', $disk);
                    if ($path) {
                        $storedPaths[] = $path;
                        $certsArray[] = Storage::disk($disk)->url($path);
                    }
                }

                return $certsArray;
            }
        }

        return null;
    }

    /**
     * Delete uploaded files if user creation fails after storage I/O.
     *
     * @param  array<int, string>  $storedPaths
     */
    private function cleanupStoredFiles(string $disk, array $storedPaths): void
    {
        if (empty($storedPaths)) {
            return;
        }

        try {
            Storage::disk($disk)->delete($storedPaths);
        } catch (Throwable $cleanupException) {
            Log::warning('Failed to clean up registration certificate files after rollback.', [
                'disk' => $disk,
                'paths' => $storedPaths,
                'error' => $cleanupException->getMessage(),
            ]);
        }
    }
}
