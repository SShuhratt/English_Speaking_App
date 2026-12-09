<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\ProfileDeleteRequest;
use App\Http\Requests\Settings\ProfileUpdateRequest;
use App\Jobs\TranscodeIntroVideoJob;
use App\Models\PartnerOrganization;
use App\Models\PupilPackage;
use App\Services\CertificateValidationService;
use App\Services\FileStorageService;
use App\Services\GoogleOAuthService;
use App\Services\P2pQuotaService;
use App\Services\PartnerPassService;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Show the user's profile settings page.
     */
    public function edit(Request $request): Response
    {
        $user = $request->user();
        $activePackages = [];
        $activePartnerPass = null;
        $pendingPartnerPass = null;
        $p2pQuota = null;
        $partnerPassPricing = app(PartnerPassService::class)->getPricingConfig();

        $user->load('learningCenter:id,name,partner_code');

        if ($user->role === 'teacher') {
            $user->load('teacherProfile');
        } elseif ($user->role === 'pupil') {
            $user->load('pupilProfile');
            $activePackages = PupilPackage::where('pupil_id', $user->id)
                ->where('status', 'active')
                ->where('payment_status', 'paid')
                ->where('remaining_minutes', '>', 0)
                ->with(['teacher.teacherProfile'])
                ->orderBy('created_at', 'asc')
                ->get();
            $activePartnerPass = $user->activePartnerPass()?->load('partnerOrganization:id,name,partner_code');
            $pendingPartnerPass = $user->partnerPasses()
                ->where('source', 'b2c_retail')
                ->where('status', 'pending_payment')
                ->where('payment_status', 'verifying')
                ->latest()
                ->first();
            $p2pQuota = app(P2pQuotaService::class)->getQuotaSummary($user);
        }

        return Inertia::render('settings/profile', [
            'mustVerifyEmail' => $user instanceof MustVerifyEmail,
            'status' => $request->session()->get('status'),
            'activePackages' => $activePackages,
            'activePartnerPass' => $activePartnerPass,
            'pendingPartnerPass' => $pendingPartnerPass,
            'p2pQuota' => $p2pQuota,
            'partnerPassPricing' => $partnerPassPricing,
            'learningCenters' => PartnerOrganization::where('status', 'active')
                ->orderBy('name')
                ->get(['id', 'name', 'partner_code']),
        ]);
    }

    /**
     * Save or update a pupil/teacher's learning center selection (used by post-login onboarding gate & profile).
     */
    public function updateLearningCenter(Request $request): RedirectResponse
    {
        $user = $request->user();

        if (! in_array($user->role, ['pupil', 'teacher'], true)) {
            return back();
        }

        if ($user->isLearningCenterLocked()) {
            throw ValidationException::withMessages([
                'learning_center_choice' => ['Your learning center is verified and locked. Please contact admin to change it.'],
            ]);
        }

        $validated = $request->validate([
            'learning_center_choice' => ['required', 'string', 'in:partner,other,none'],
            'learning_center_id' => [
                'nullable',
                'required_if:learning_center_choice,partner',
                'uuid',
                Rule::exists('partner_organizations', 'id')->where(fn ($q) => $q->where('status', 'active')),
            ],
            'other_learning_center_name' => [
                'nullable',
                'required_if:learning_center_choice,other',
                'string',
                'min:2',
                'max:150',
            ],
        ], [
            'learning_center_choice.required' => 'Please select your learning center status.',
            'learning_center_id.required_if' => 'Please select your learning center from the list.',
            'other_learning_center_name.required_if' => 'Please enter your learning center name.',
        ]);

        $choice = $validated['learning_center_choice'];

        $user->update([
            'learning_center_id' => $choice === 'partner' ? $validated['learning_center_id'] : null,
            'learning_center_status' => match ($choice) {
                'partner' => 'self_reported',
                'other' => 'other',
                default => 'none',
            },
            'other_learning_center_name' => $choice === 'other'
                ? trim((string) $validated['other_learning_center_name'])
                : null,
        ]);

        return back()->with('success', 'Learning center information saved.');
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $user = $request->user();

        // Check for server-level payload drop when CONTENT_LENGTH is set but inputs are empty
        if ($request->server('CONTENT_LENGTH') > 0 && empty($request->all()) && empty($request->allFiles())) {
            throw ValidationException::withMessages([
                'intro_video' => ['The uploaded payload exceeds the maximum server limit. Please upload a smaller video (under 100 MB).'],
            ]);
        }

        // Validate avatar upload health
        $this->validateUploadSuccess($request, 'avatar', 'profile photo');

        // Update user basics
        $user->fill($request->only(['name', 'email', 'gender']));

        // Handle learning center update for pupils & teachers when submitted
        if (in_array($user->role, ['pupil', 'teacher'], true) && $request->has('learning_center_choice')) {
            if (! $user->isLearningCenterLocked()) {
                $lcValidated = $request->validate([
                    'learning_center_choice' => ['required', 'string', 'in:partner,other,none'],
                    'learning_center_id' => [
                        'nullable',
                        'required_if:learning_center_choice,partner',
                        'uuid',
                        Rule::exists('partner_organizations', 'id')->where(fn ($q) => $q->where('status', 'active')),
                    ],
                    'other_learning_center_name' => [
                        'nullable',
                        'required_if:learning_center_choice,other',
                        'string',
                        'min:2',
                        'max:150',
                    ],
                ]);

                $choice = $lcValidated['learning_center_choice'];
                $user->learning_center_id = $choice === 'partner' ? $lcValidated['learning_center_id'] : null;
                $user->learning_center_status = match ($choice) {
                    'partner' => 'self_reported',
                    'other' => 'other',
                    default => 'none',
                };
                $user->other_learning_center_name = $choice === 'other'
                    ? trim((string) $lcValidated['other_learning_center_name'])
                    : null;
            }
        }

        // Handle phone number formatting & update
        if ($request->has('phone_number')) {
            $rawPhone = $request->input('phone_number');
            if (is_string($rawPhone) && trim($rawPhone) !== '') {
                $cleanedPhone = trim($rawPhone);
                $digitsOnly = preg_replace('/\D/', '', $cleanedPhone);
                if (str_starts_with($cleanedPhone, '+')) {
                    $user->phone_number = '+'.$digitsOnly;
                } elseif (strlen($digitsOnly) === 9) {
                    $user->phone_number = '+998'.$digitsOnly;
                } else {
                    $user->phone_number = '+'.$digitsOnly;
                }
            } elseif ($rawPhone === null || trim($rawPhone) === '') {
                $user->phone_number = null;
            }
        }

        if ($user->isDirty('email')) {
            $user->email_verified_at = null;
        }

        // Handle avatar upload if present
        if ($request->hasFile('avatar')) {
            $request->validate([
                'avatar' => ['nullable', 'image', 'mimes:jpeg,png,jpg,gif,svg,webp', 'max:5120'], // 5MB max
            ]);
            if ($user->avatar) {
                FileStorageService::deleteFromUrl($user->avatar);
            }
            $disk = config('filesystems.default', env('FILESYSTEM_DISK', 'public'));
            $path = $request->file('avatar')->store('avatars', $disk);
            $user->avatar = Storage::disk($disk)->url($path);
        }

        $user->save();

        $user->load('learningCenter:id,name,partner_code');

        if ($user->role === 'teacher') {
            $teacherProfile = $user->teacherProfile ?? $user->teacherProfile()->first();
            $uploadedVideoPath = null;
            $uploadedVideoDisk = null;

            // Validate upload health for intro video and certificates
            $this->validateUploadSuccess($request, 'intro_video', 'intro video');
            $this->validateArrayUploadSuccess($request, 'certificate_files', 'certificate file');
            $this->validateArrayUploadSuccess($request, 'ielts_certificates', 'certificate file');

            if ($request->has('price') && $request->input('price') === '') {
                $request->merge(['price' => null]);
            }

            // Validate teacher profile details
            $profileData = $request->validate([
                'age' => ['nullable', 'integer', 'min:1', 'max:120'],
                'phone_number' => ['nullable', 'string', 'max:20'],
                'experience_years' => ['nullable', 'string', 'max:100'],
                'workplace' => ['nullable', 'string', 'max:255'],
                'overall_level' => ['nullable', 'string', 'max:255'],
                'speaking_band' => ['nullable', 'numeric', 'min:0', 'max:9'],
                'labels' => ['nullable', 'array'],
                'labels.*' => ['string', 'in:mock,freestyle,lessons,business english,practice q&a,job interview prep'],
                'headline' => ['nullable', 'string', 'max:90'],
                'bio' => ['nullable', 'string', 'max:600'],
                'country_code' => ['nullable', 'string', 'max:10'],
                'city' => ['nullable', 'string', 'max:100'],
                'price' => ['nullable', 'integer', 'min:0'],
                'accepts_institutional_vouchers' => ['nullable', 'boolean'],
                'intro_video_url' => ['nullable', 'string'],
                'delete_intro_video' => ['nullable', 'boolean'],
            ]);

            // Handle intro video deletion
            if ($request->boolean('delete_intro_video')) {
                if ($teacherProfile?->intro_video_url) {
                    FileStorageService::deleteFromUrl($teacherProfile->intro_video_url);
                }
                $profileData['intro_video_url'] = null;
            }

            // Handle intro video file upload via instant local buffering
            $localTmpVideoPath = null;
            $targetVideoDisk = null;
            $oldVideoUrl = null;

            if ($request->hasFile('intro_video')) {
                $request->validate([
                    'intro_video' => ['nullable', 'file', 'mimes:mp4,webm,quicktime,mov', 'max:102400'], // 100MB max
                ]);
                $oldVideoUrl = $teacherProfile?->intro_video_url;
                $localTmpVideoPath = $request->file('intro_video')->store('tmp_videos', 'local');
                $targetVideoDisk = config('filesystems.default', env('FILESYSTEM_DISK', 'public'));
                // Clear old video URL immediately from database while the new one is being transcoded
                $profileData['intro_video_url'] = null;
            }

            // Validate certificate uploads if present
            if ($request->hasFile('certificate_files') || $request->hasFile('ielts_certificates') || $request->hasFile('certificates')) {
                $request->validate([
                    'certificate_files' => ['nullable', 'array'],
                    'certificate_files.*' => ['file', 'mimes:pdf,png,jpg,jpeg,svg,webp,gif', 'max:10240'],
                    'ielts_certificates' => ['nullable', 'array'],
                    'ielts_certificates.*' => ['file', 'mimes:pdf,png,jpg,jpeg,svg,webp,gif', 'max:10240'],
                    'certificates.*.file' => ['nullable', 'file', 'mimes:pdf,png,jpg,jpeg,svg,webp,gif', 'max:10240'],
                ]);
            }

            $uploadedFiles = $request->file('certificate_files') ?? $request->file('ielts_certificates') ?? [];
            $certsInput = $request->input('certificates', []);
            if (is_string($certsInput)) {
                $decoded = json_decode($certsInput, true);
                if (is_array($decoded)) {
                    $certsInput = $decoded;
                }
            }
            if (is_array($certsInput) && ! empty($certsInput)) {
                CertificateValidationService::assertValidCertificates($certsInput);
            }
            $existingCerts = $teacherProfile->certificates ?? [];
            if (is_string($existingCerts)) {
                $existingCerts = json_decode($existingCerts, true) ?? [];
            }
            if (! is_array($existingCerts)) {
                $existingCerts = [];
            }

            $finalCertificates = [];
            $disk = config('filesystems.default', 'public');

            if (is_string($certsInput)) {
                $certsList = array_filter(array_map('trim', explode(',', $certsInput)));
                foreach ($certsList as $cName) {
                    $isUrl = str_starts_with($cName, 'http') || str_starts_with($cName, '/storage');
                    $speakingScore = isset($profileData['speaking_band']) ? (string) $profileData['speaking_band'] : '';
                    $overallScore = isset($profileData['overall_level']) ? (string) $profileData['overall_level'] : '';
                    $finalCertificates[] = [
                        'type' => 'ielts',
                        'language' => 'english',
                        'custom_type_name' => '',
                        'custom_language' => '',
                        'title' => $isUrl ? 'IELTS (Academic / General)' : $cName,
                        'overall' => $overallScore,
                        'listening' => '',
                        'reading' => '',
                        'writing' => '',
                        'speaking' => $speakingScore,
                        'file_url' => $isUrl ? $cName : null,
                        'file_name' => $isUrl ? basename(parse_url($cName, PHP_URL_PATH)) : '',
                        'status' => 'verified',
                    ];
                }
                if (! empty($uploadedFiles)) {
                    foreach ($uploadedFiles as $file) {
                        $path = $file->store('certificates', $disk);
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
                            'file_url' => Storage::disk($disk)->url($path),
                            'file_name' => $file->getClientOriginalName(),
                            'status' => 'pending',
                        ];
                    }
                }
            } elseif (is_array($certsInput)) {
                foreach ($certsInput as $index => $certData) {
                    if (is_string($certData)) {
                        $isUrl = str_starts_with($certData, 'http') || str_starts_with($certData, '/storage');
                        $finalCertificates[] = [
                            'type' => 'ielts',
                            'language' => 'english',
                            'custom_type_name' => '',
                            'custom_language' => '',
                            'title' => $isUrl ? 'IELTS (Academic / General)' : $certData,
                            'overall' => '',
                            'listening' => '',
                            'reading' => '',
                            'writing' => '',
                            'speaking' => '',
                            'file_url' => $isUrl ? $certData : null,
                            'file_name' => $isUrl ? basename(parse_url($certData, PHP_URL_PATH)) : '',
                            'status' => 'verified',
                        ];
                    } else {
                        // Find matching existing cert in DB by file_url, id, index or title/type if present
                        $matchedExisting = null;
                        foreach ($existingCerts as $exIdx => $ex) {
                            if (is_array($ex)) {
                                $idMatch = ! empty($certData['id']) && ! empty($ex['id']) && (string) $certData['id'] === (string) $ex['id'];
                                $urlMatch = ! empty($certData['file_url']) && ! empty($ex['file_url']) && $certData['file_url'] === $ex['file_url'];
                                $titleMatch = ! empty($certData['title']) && ! empty($ex['title']) && $certData['title'] === $ex['title'];
                                $typeMatch = ! empty($certData['type']) && ! empty($ex['type']) && $certData['type'] === $ex['type'];
                                $indexMatch = ($exIdx === $index && ! empty($certData['isExisting']));
                                if ($idMatch || $urlMatch || ($titleMatch && $typeMatch) || $indexMatch) {
                                    $matchedExisting = $ex;
                                    break;
                                }
                            }
                        }

                        // Determine any newly uploaded file for this certificate
                        $file = null;
                        if ($request->hasFile("certificates.{$index}.file")) {
                            $file = $request->file("certificates.{$index}.file");
                        } elseif (isset($request->file('certificates')[$index]['file'])) {
                            $file = $request->file('certificates')[$index]['file'];
                        } elseif ($request->hasFile("certificate_files.{$index}")) {
                            $file = $request->file("certificate_files.{$index}");
                        } elseif (isset($uploadedFiles[$index])) {
                            $file = $uploadedFiles[$index];
                        }

                        if ($matchedExisting) {
                            // Locked existing cert: preserve DB type, title, scores, and status
                            $type = $matchedExisting['type'] ?? 'ielts';
                            $language = $matchedExisting['language'] ?? ($certData['language'] ?? 'english');
                            $customName = $matchedExisting['custom_type_name'] ?? '';
                            $title = $matchedExisting['title'] ?? ($type === 'other' && ! empty($customName) ? $customName : strtoupper($type));
                            $fileUrl = $matchedExisting['file_url'] ?? null;
                            $fileName = $matchedExisting['file_name'] ?? null;
                            $status = $matchedExisting['status'] ?? 'pending';

                            if ($file) {
                                $path = $file->store('certificates', $disk);
                                $fileUrl = Storage::disk($disk)->url($path);
                                $fileName = $file->getClientOriginalName();
                            }

                            $customLanguage = $matchedExisting['custom_language'] ?? ($certData['custom_language'] ?? '');
                            $subScores = is_array($matchedExisting['sub_scores'] ?? null)
                                ? $matchedExisting['sub_scores']
                                : (is_array($certData['sub_scores'] ?? null) ? $certData['sub_scores'] : []);

                            $finalCertificates[] = [
                                'type' => $type,
                                'language' => $language,
                                'custom_type_name' => $customName,
                                'custom_language' => $customLanguage,
                                'title' => $title,
                                'overall' => (string) ($matchedExisting['overall'] ?? ''),
                                'listening' => (string) ($matchedExisting['listening'] ?? ''),
                                'reading' => (string) ($matchedExisting['reading'] ?? ''),
                                'writing' => (string) ($matchedExisting['writing'] ?? ''),
                                'speaking' => (string) ($matchedExisting['speaking'] ?? ''),
                                'sub_scores' => $subScores,
                                'file_url' => $fileUrl,
                                'file_name' => $fileName,
                                'status' => $status,
                            ];
                        } else {
                            // New certificate entry
                            $type = $certData['type'] ?? 'ielts';
                            $language = $certData['language'] ?? 'english';
                            $customName = $certData['custom_type_name'] ?? '';
                            $customLanguage = $certData['custom_language'] ?? '';
                            $title = $certData['title'] ?? ($type === 'other' && ! empty($customName) ? $customName : strtoupper($type));
                            $fileUrl = $certData['file_url'] ?? null;
                            $fileName = $certData['file_name'] ?? null;
                            $status = 'pending';

                            if ($file) {
                                $path = $file->store('certificates', $disk);
                                $fileUrl = Storage::disk($disk)->url($path);
                                $fileName = $file->getClientOriginalName();
                            }

                            $subScores = is_array($certData['sub_scores'] ?? null) ? $certData['sub_scores'] : [];
                            $standardKeys = ['type', 'language', 'custom_type_name', 'custom_language', 'title', 'overall', 'listening', 'reading', 'writing', 'speaking', 'file_url', 'file_name', 'status', 'sub_scores', 'id', 'isExisting', 'file'];
                            foreach ($certData as $k => $v) {
                                if (! in_array($k, $standardKeys, true) && is_scalar($v) && $v !== '') {
                                    $subScores[$k] = (string) $v;
                                }
                            }

                            $finalCertificates[] = [
                                'type' => $type,
                                'language' => $language,
                                'custom_type_name' => $customName,
                                'custom_language' => $customLanguage,
                                'title' => $title,
                                'overall' => (string) ($certData['overall'] ?? ''),
                                'listening' => (string) ($certData['listening'] ?? ''),
                                'reading' => (string) ($certData['reading'] ?? ''),
                                'writing' => (string) ($certData['writing'] ?? ''),
                                'speaking' => (string) ($certData['speaking'] ?? ''),
                                'sub_scores' => $subScores,
                                'file_url' => $fileUrl,
                                'file_name' => $fileName,
                                'status' => $status,
                            ];
                        }
                    }
                }
            }

            // Fallback if certificates input was empty but files uploaded
            if (empty($certsInput) && ! empty($uploadedFiles)) {
                foreach ($uploadedFiles as $file) {
                    $path = $file->store('certificates', $disk);
                    $finalCertificates[] = [
                        'type' => 'ielts',
                        'custom_type_name' => '',
                        'title' => $file->getClientOriginalName(),
                        'overall' => '',
                        'listening' => '',
                        'reading' => '',
                        'writing' => '',
                        'speaking' => '',
                        'file_url' => Storage::disk($disk)->url($path),
                        'file_name' => $file->getClientOriginalName(),
                        'status' => 'pending',
                    ];
                }
            }

            $profileData['certificates'] = $finalCertificates;

            // Clean up removed certificates from storage
            $newFileUrls = array_filter(array_column($finalCertificates, 'file_url'));
            foreach ($existingCerts as $oldCert) {
                if (is_array($oldCert) && ! empty($oldCert['file_url']) && ! in_array($oldCert['file_url'], $newFileUrls, true)) {
                    FileStorageService::deleteFromUrl($oldCert['file_url']);
                }
            }

            if (! empty($finalCertificates)) {
                $primaryCert = $finalCertificates[0];
                $primarySpeaking = ! empty($primaryCert['speaking']) ? (float) $primaryCert['speaking'] : (! empty($primaryCert['overall']) ? (float) $primaryCert['overall'] : null);
                $certTitle = ! empty($primaryCert['title']) ? $primaryCert['title'] : (! empty($primaryCert['custom_type_name']) ? $primaryCert['custom_type_name'] : strtoupper($primaryCert['type'] ?? 'IELTS'));
                $primaryOverall = ! empty($primaryCert['overall'])
                    ? (str_starts_with($primaryCert['overall'], $certTitle) || str_starts_with($primaryCert['overall'], 'IELTS') ? $primaryCert['overall'] : $certTitle.' '.$primaryCert['overall'])
                    : ($primarySpeaking ? $certTitle.' '.$primarySpeaking : null);

                $profileData['speaking_band'] = $primarySpeaking ?? ($profileData['speaking_band'] ?? null);
                $profileData['overall_level'] = $primaryOverall ?? ($profileData['overall_level'] ?? null);
            } elseif (! isset($certsInput)) {
                // Preserve speaking_band and overall_level if certificates field was omitted
            } else {
                $profileData['speaking_band'] = null;
                $profileData['overall_level'] = null;
            }

            $profileData['phone_number'] = $user->phone_number;

            $savedTeacherProfile = $user->teacherProfile()->updateOrCreate(
                ['user_id' => $user->id],
                $profileData
            );

            if ($localTmpVideoPath) {
                TranscodeIntroVideoJob::dispatch(
                    $savedTeacherProfile->id,
                    $localTmpVideoPath,
                    $targetVideoDisk,
                    $oldVideoUrl
                );
            }
        } elseif ($user->role === 'pupil') {
            $pupilProfile = $user->pupilProfile ?? $user->pupilProfile()->first();
            $existingCerts = $pupilProfile->certificates ?? [];
            if (is_string($existingCerts)) {
                $existingCerts = json_decode($existingCerts, true) ?? [];
            }
            if (! is_array($existingCerts)) {
                $existingCerts = [];
            }

            // Validate upload health for pupil certificates
            $this->validateArrayUploadSuccess($request, 'ielts_certificates', 'certificate file');

            $profileData = $request->validate([
                'age' => ['nullable', 'integer', 'min:8', 'max:100'],
                'phone_number' => ['nullable', 'string', 'max:20'],
                'headline' => ['nullable', 'string', 'max:90'],
                'bio' => ['nullable', 'string', 'max:600'],
                'target_overall_band' => ['nullable', 'numeric', 'min:0', 'max:9'],
                'target_speaking_band' => ['nullable', 'numeric', 'min:0', 'max:9'],
                'country_code' => ['nullable', 'string', 'max:10'],
                'city' => ['nullable', 'string', 'max:100'],
                'labels' => ['nullable', 'array'],
                'labels.*' => ['string', 'in:freestyle conversation,practice q&a,ielts speaking mock,job interview prep,vocabulary expansion,business english'],
            ]);

            // Validate and process rich certificates (PDF & Images)
            if ($request->hasFile('ielts_certificates')) {
                $request->validate([
                    'ielts_certificates' => ['nullable', 'array'],
                    'ielts_certificates.*' => ['file', 'mimes:pdf,png,jpg,jpeg,svg,webp,gif', 'max:10240'],
                ]);
            }

            $uploadedFiles = $request->file('ielts_certificates') ?? [];
            $certsInput = $request->input('certificates', []);
            if (is_string($certsInput)) {
                $decoded = json_decode($certsInput, true);
                if (is_array($decoded)) {
                    $certsInput = $decoded;
                }
            }
            if (is_array($certsInput) && ! empty($certsInput)) {
                CertificateValidationService::assertValidCertificates($certsInput);
            }
            $finalCertificates = [];

            if (is_string($certsInput)) {
                $rawCerts = array_filter(array_map('trim', explode(',', $certsInput)));
                foreach ($rawCerts as $legacyCert) {
                    $finalCertificates[] = [
                        'title' => $legacyCert,
                        'file_url' => null,
                        'file_name' => '',
                        'status' => 'verified',
                    ];
                }
                foreach ($uploadedFiles as $file) {
                    $disk = config('filesystems.default', env('FILESYSTEM_DISK', 'public'));
                    $path = $file->store('certificates', $disk);
                    $finalCertificates[] = [
                        'title' => $file->getClientOriginalName(),
                        'file_url' => Storage::disk($disk)->url($path),
                        'file_name' => $file->getClientOriginalName(),
                        'status' => 'pending',
                    ];
                }
            } elseif (is_array($certsInput)) {
                foreach ($certsInput as $index => $certData) {
                    if (is_string($certData)) {
                        $isUrl = str_starts_with($certData, 'http') || str_starts_with($certData, '/storage');
                        $finalCertificates[] = [
                            'title' => $isUrl ? '' : $certData,
                            'file_url' => $isUrl ? $certData : null,
                            'file_name' => $isUrl ? basename(parse_url($certData, PHP_URL_PATH)) : '',
                            'status' => 'verified',
                        ];
                    } else {
                        $title = $certData['title'] ?? '';
                        $fileUrl = $certData['file_url'] ?? null;
                        $fileName = $certData['file_name'] ?? null;
                        $status = $certData['status'] ?? 'pending';

                        if (isset($uploadedFiles[$index])) {
                            $file = $uploadedFiles[$index];
                            $disk = config('filesystems.default', env('FILESYSTEM_DISK', 'public'));
                            $path = $file->store('certificates', $disk);
                            $fileUrl = Storage::disk($disk)->url($path);
                            $fileName = $file->getClientOriginalName();
                            $status = 'pending';
                        }

                        if ($title || $fileUrl) {
                            $finalCertificates[] = [
                                'title' => $title,
                                'file_url' => $fileUrl,
                                'file_name' => $fileName,
                                'status' => $status,
                            ];
                        }
                    }
                }
            }

            if (empty($certsInput) && ! empty($uploadedFiles)) {
                foreach ($uploadedFiles as $file) {
                    $disk = config('filesystems.default', env('FILESYSTEM_DISK', 'public'));
                    $path = $file->store('certificates', $disk);
                    $finalCertificates[] = [
                        'title' => $file->getClientOriginalName(),
                        'file_url' => Storage::disk($disk)->url($path),
                        'file_name' => $file->getClientOriginalName(),
                        'status' => 'pending',
                    ];
                }
            }

            $profileData['certificates'] = $finalCertificates;

            // Clean up removed pupil certificates from storage
            $newFileUrls = array_filter(array_column($finalCertificates, 'file_url'));
            foreach ($existingCerts as $oldCert) {
                if (is_array($oldCert) && ! empty($oldCert['file_url']) && ! in_array($oldCert['file_url'], $newFileUrls, true)) {
                    FileStorageService::deleteFromUrl($oldCert['file_url']);
                }
            }

            $profileData['phone_number'] = $user->phone_number;

            $user->pupilProfile()->updateOrCreate(
                ['user_id' => $user->id],
                $profileData
            );
        }

        $user->save();
        $user->unsetRelation('teacherProfile');
        $user->unsetRelation('pupilProfile');

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Profile updated.')]);

        return to_route('profile.edit');
    }

    /**
     * Delete the user's profile.
     */
    public function destroy(ProfileDeleteRequest $request, GoogleOAuthService $googleOAuth): RedirectResponse
    {
        $user = $request->user();

        Auth::logout();

        $user->delete();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }

    /**
     * Validate that an uploaded file has no PHP/server upload errors before processing.
     *
     * @throws ValidationException
     */
    protected function validateUploadSuccess(Request $request, string $field, string $friendlyName = 'file'): void
    {
        $file = $request->file($field);
        if ($file instanceof UploadedFile && ! $file->isValid()) {
            $errorMessage = match ($file->getError()) {
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => "The {$friendlyName} exceeds the maximum allowed file size. Please choose a file under 100 MB.",
                UPLOAD_ERR_PARTIAL => "The {$friendlyName} upload was interrupted or timed out. Please check your connection and try again.",
                default => "The {$friendlyName} failed to upload. Please try again.",
            };

            throw ValidationException::withMessages([
                $field => [$errorMessage],
            ]);
        }
    }

    /**
     * Validate that uploaded files in an array have no upload errors.
     *
     * @throws ValidationException
     */
    protected function validateArrayUploadSuccess(Request $request, string $field, string $friendlyName = 'certificate'): void
    {
        $files = $request->file($field);
        if (is_array($files)) {
            foreach ($files as $file) {
                if ($file instanceof UploadedFile && ! $file->isValid()) {
                    $errorMessage = match ($file->getError()) {
                        UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => "One or more {$friendlyName}s exceed the maximum allowed file size (10 MB).",
                        UPLOAD_ERR_PARTIAL => "A {$friendlyName} upload was interrupted or timed out. Please check your connection and try again.",
                        default => "A {$friendlyName} failed to upload. Please try again.",
                    };

                    throw ValidationException::withMessages([
                        $field => [$errorMessage],
                    ]);
                }
            }
        }
    }
}
