<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PartnerAttribution;
use App\Models\PartnerExternalUser;
use App\Models\PartnerOrganization;
use App\Models\PartnerOrganizationTeacher;
use App\Models\PupilProfile;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Services\GamificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PartnerCrmController extends Controller
{
    private const SSO_TTL_SECONDS = 300;

    /**
     * Upsert a student or teacher from an external CRM and return a one-time 5-minute SSO launch URL.
     */
    public function ssoLaunch(Request $request): JsonResponse
    {
        /** @var PartnerOrganization $organization */
        $organization = $request->attributes->get('partner_organization');

        $validated = $request->validate([
            'external_id' => ['required', 'string', 'max:128'],
            'email' => ['required', 'email', 'max:255'],
            'full_name' => ['required', 'string', 'min:2', 'max:150'],
            'phone_number' => ['nullable', 'string', 'max:32'],
            'role' => ['nullable', 'string', Rule::in(['pupil', 'teacher'])],
            'level' => ['nullable', 'string', 'max:60'],
            'redirect_to' => ['nullable', 'string', 'max:200'],
            'metadata' => ['nullable', 'array'],
        ]);

        $syncResult = DB::transaction(fn () => $this->upsertMember($organization, $validated));
        $user = $syncResult['user'];
        $externalUser = $syncResult['external_user'];

        if (! $externalUser->is_active) {
            return response()->json([
                'message' => 'This user membership has been deactivated.',
            ], 403);
        }

        $redirectTo = $this->sanitizeRedirectPath($validated['redirect_to'] ?? '/dashboard');
        $token = Str::random(48);

        Cache::put("crm_sso:{$token}", [
            'org_id' => $organization->id,
            'user_id' => $user->id,
            'external_user_id' => $externalUser->id,
            'redirect_to' => $redirectTo,
        ], now()->addSeconds(self::SSO_TTL_SECONDS));

        return response()->json([
            'launch_url' => $this->buildPortalUrl($request, $organization, "/sso/{$token}"),
            'expires_in' => self::SSO_TTL_SECONDS,
            'external_id' => $externalUser->external_id,
            'user_id' => $user->id,
            'role' => $externalUser->role,
        ]);
    }

    /**
     * Batch sync students and teachers from an external CRM.
     */
    public function syncUsers(Request $request): JsonResponse
    {
        /** @var PartnerOrganization $organization */
        $organization = $request->attributes->get('partner_organization');

        $validated = $request->validate([
            'users' => ['required', 'array', 'min:1', 'max:100'],
            'users.*.external_id' => ['required', 'string', 'max:128'],
            'users.*.email' => ['required', 'email', 'max:255'],
            'users.*.full_name' => ['required', 'string', 'min:2', 'max:150'],
            'users.*.phone_number' => ['nullable', 'string', 'max:32'],
            'users.*.role' => ['nullable', 'string', Rule::in(['pupil', 'teacher'])],
            'users.*.level' => ['nullable', 'string', 'max:60'],
            'users.*.is_active' => ['nullable', 'boolean'],
            'users.*.metadata' => ['nullable', 'array'],
        ]);

        $synced = 0;
        $deactivated = 0;
        $results = [];

        DB::transaction(function () use ($organization, $validated, &$synced, &$deactivated, &$results): void {
            foreach ($validated['users'] as $item) {
                $isActive = (bool) ($item['is_active'] ?? true);
                if (! $isActive) {
                    $existing = PartnerExternalUser::where('partner_organization_id', $organization->id)
                        ->where('external_id', trim((string) $item['external_id']))
                        ->first();

                    if ($existing) {
                        $this->deactivateMember($organization, $existing);
                        $deactivated++;
                        $results[] = [
                            'external_id' => $existing->external_id,
                            'user_id' => $existing->user_id,
                            'status' => 'deactivated',
                        ];

                        continue;
                    }
                }

                $entry = $this->upsertMember($organization, $item, $isActive);
                if ($isActive) {
                    $synced++;
                } else {
                    $deactivated++;
                }

                $results[] = [
                    'external_id' => $entry['external_user']->external_id,
                    'user_id' => $entry['user']->id,
                    'role' => $entry['external_user']->role,
                    'status' => $isActive ? 'active' : 'deactivated',
                ];
            }
        });

        return response()->json([
            'synced' => $synced,
            'deactivated' => $deactivated,
            'results' => $results,
        ]);
    }

    /**
     * Revoke a CRM user's membership in this learning center without deleting historical session records.
     */
    public function revokeUser(Request $request, string $externalId): JsonResponse
    {
        /** @var PartnerOrganization $organization */
        $organization = $request->attributes->get('partner_organization');

        $externalUser = PartnerExternalUser::where('partner_organization_id', $organization->id)
            ->where('external_id', $externalId)
            ->first();

        if (! $externalUser) {
            return response()->json([
                'message' => 'External user mapping not found for this learning center.',
            ], 404);
        }

        DB::transaction(fn () => $this->deactivateMember($organization, $externalUser));

        return response()->json([
            'status' => 'revoked',
            'external_id' => $externalUser->external_id,
            'user_id' => $externalUser->user_id,
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{user: User, external_user: PartnerExternalUser}
     */
    protected function upsertMember(PartnerOrganization $organization, array $data, bool $isActive = true): array
    {
        $externalId = trim((string) $data['external_id']);
        $email = mb_strtolower(trim((string) $data['email']));
        $fullName = trim((string) $data['full_name']);
        $phoneNumber = isset($data['phone_number']) && trim((string) $data['phone_number']) !== ''
            ? trim((string) $data['phone_number'])
            : '+998900000000';
        $role = (string) ($data['role'] ?? 'pupil');

        $existingMapping = PartnerExternalUser::where('partner_organization_id', $organization->id)
            ->where('external_id', $externalId)
            ->first();

        $user = $existingMapping?->user ?: User::where('email', $email)->first();

        if (! $user) {
            $user = User::create([
                'name' => $fullName,
                'full_name' => $fullName,
                'email' => $email,
                'phone_number' => isset($data['phone_number']) ? $phoneNumber : null,
                'password' => Hash::make(Str::random(32)),
                'role' => $role,
                'has_password' => false,
                'email_verified_at' => now(),
            ]);

            $user->referral_code = GamificationService::generateReferralCode($user);
            $user->save();
        } else {
            $updates = [];
            if ($user->full_name !== $fullName && $fullName !== '') {
                $updates['full_name'] = $fullName;
                $updates['name'] = $fullName;
            }
            if (! $user->email_verified_at) {
                $updates['email_verified_at'] = now();
            }
            if (! empty($data['phone_number']) && empty($user->phone_number)) {
                $updates['phone_number'] = $phoneNumber;
            }
            if (! empty($updates)) {
                $user->update($updates);
            }
        }

        if ($role === 'teacher') {
            if (! $user->teacherProfile()->exists()) {
                TeacherProfile::create([
                    'user_id' => $user->id,
                    'age' => 25,
                    'phone_number' => $phoneNumber,
                    'overall_level' => 'CEFR C1',
                    'speaking_band' => 7.5,
                    'price' => 0,
                    'is_verified' => true,
                    'visibility_scope' => 'center_only',
                ]);
            }

            PartnerOrganizationTeacher::updateOrCreate(
                [
                    'partner_organization_id' => $organization->id,
                    'teacher_id' => $user->id,
                ],
                [
                    'status' => $isActive ? 'active' : 'inactive',
                ]
            );
        } else {
            if (! $user->pupilProfile()->exists()) {
                PupilProfile::create([
                    'user_id' => $user->id,
                    'age' => 18,
                    'phone_number' => $phoneNumber,
                    'level' => $this->normalizeLevel($data['level'] ?? null),
                ]);
            }

            if ($isActive) {
                $attribution = $user->partnerAttribution()->first();
                if (! $attribution) {
                    PartnerAttribution::create([
                        'pupil_id' => $user->id,
                        'partner_organization_id' => $organization->id,
                        'partner_code_used' => $organization->partner_code,
                        'attribution_source' => 'crm_sso',
                        'attributed_at' => now(),
                    ]);
                } elseif ($attribution->partner_organization_id === $organization->id && $attribution->attribution_source !== 'crm_sso') {
                    $attribution->update(['attribution_source' => 'crm_sso']);
                }
            }
        }

        $externalUser = PartnerExternalUser::updateOrCreate(
            [
                'partner_organization_id' => $organization->id,
                'external_id' => $externalId,
            ],
            [
                'user_id' => $user->id,
                'role' => $role,
                'is_active' => $isActive,
                'metadata' => $data['metadata'] ?? $existingMapping?->metadata,
                'last_synced_at' => now(),
            ]
        );

        return [
            'user' => $user,
            'external_user' => $externalUser,
        ];
    }

    protected function deactivateMember(PartnerOrganization $organization, PartnerExternalUser $externalUser): void
    {
        $externalUser->update([
            'is_active' => false,
            'last_synced_at' => now(),
        ]);

        if ($externalUser->role === 'teacher') {
            PartnerOrganizationTeacher::where('partner_organization_id', $organization->id)
                ->where('teacher_id', $externalUser->user_id)
                ->update(['status' => 'inactive']);

            return;
        }

        PartnerAttribution::where('partner_organization_id', $organization->id)
            ->where('pupil_id', $externalUser->user_id)
            ->delete();
    }

    protected function buildPortalUrl(Request $request, PartnerOrganization $organization, string $path): string
    {
        $path = '/'.ltrim($path, '/');

        if ($organization->isPortalActive()) {
            if (! empty($organization->custom_domain)) {
                return 'https://'.$organization->custom_domain.$path;
            }

            if (! empty($organization->slug)) {
                $requestHost = strtolower($request->getHost());
                if ($requestHost === 'localhost' || $requestHost === '127.0.0.1' || str_ends_with($requestHost, '.localhost')) {
                    $port = $request->getPort();
                    $portSuffix = ($port && ! in_array($port, [80, 443], true)) ? ":{$port}" : '';

                    return $request->getScheme()."://{$organization->slug}.localhost{$portSuffix}{$path}";
                }

                return "https://{$organization->slug}.convomate.uz{$path}";
            }
        }

        $appUrl = rtrim((string) config('app.url'), '/');
        if ($appUrl !== '') {
            return $appUrl.$path;
        }

        return $request->getSchemeAndHttpHost().$path;
    }

    protected function sanitizeRedirectPath(string $path): string
    {
        $trimmed = trim($path);
        if ($trimmed === '' || ! str_starts_with($trimmed, '/') || str_starts_with($trimmed, '//')) {
            return '/dashboard';
        }

        return $trimmed;
    }

    protected function normalizeLevel(?string $level): string
    {
        $allowed = [
            'beginner',
            'pre-intermediate',
            'upper-intermediate',
            'advanced',
            'ielts_band',
            'cefr_band',
        ];

        $normalized = strtolower(trim((string) $level));

        return in_array($normalized, $allowed, true) ? $normalized : 'upper-intermediate';
    }
}
