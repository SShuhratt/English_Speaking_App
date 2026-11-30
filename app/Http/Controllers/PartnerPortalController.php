<?php

namespace App\Http\Controllers;

use App\Models\PartnerInviteCode;
use App\Models\PartnerOrganizationTeacher;
use App\Models\User;
use App\Services\PartnerPortalService;
use App\Services\PartnerWebhookService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PartnerPortalController extends Controller
{
    public function __construct(
        protected PartnerPortalService $portalService,
    ) {}

    /**
     * Partner Center overview dashboard.
     */
    public function dashboard(Request $request): Response
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            return $this->renderUnavailable($context);
        }

        $overview = $this->portalService->getOverviewData($context['organization']);

        return Inertia::render('partner/dashboard', [
            ...$overview,
            'staffRole' => $context['staff_role'],
        ]);
    }

    /**
     * Attributed students directory with P2P tiers, Partner Pass status, lessons, and commission generated.
     */
    public function students(Request $request): Response
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            return $this->renderUnavailable($context);
        }

        $search = $request->query('search');
        $students = $this->portalService->getStudentsPaginator(
            $context['organization'],
            is_string($search) ? $search : null,
        );

        return Inertia::render('partner/students', [
            'organization' => [
                'id' => $context['organization']->id,
                'name' => $context['organization']->name,
                'partner_code' => $context['organization']->partner_code,
                'referral_url' => url('/register?partner='.$context['organization']->partner_code),
            ],
            'students' => $students,
            'search' => is_string($search) ? $search : '',
            'staffRole' => $context['staff_role'],
        ]);
    }

    /**
     * Track B2 vouchers & Track B1 Partner Pass batches allocated to this organization.
     */
    public function codes(Request $request): Response
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            return $this->renderUnavailable($context);
        }

        $data = $this->portalService->getCodesAndBatchesData($context['organization']);

        return Inertia::render('partner/codes', [
            'organization' => [
                'id' => $context['organization']->id,
                'name' => $context['organization']->name,
                'partner_code' => $context['organization']->partner_code,
            ],
            ...$data,
            'staffRole' => $context['staff_role'],
        ]);
    }

    /**
     * Commission ledger & monthly Didox/corporate payout history.
     */
    public function payouts(Request $request): Response
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            return $this->renderUnavailable($context);
        }

        $validated = $request->validate([
            'status' => ['nullable', 'string'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        $overview = $this->portalService->getOverviewData($context['organization']);
        $ledgerData = $this->portalService->getPayoutsAndLedgerData(
            $context['organization'],
            $validated['status'] ?? null,
            $validated['from'] ?? null,
            $validated['to'] ?? null,
        );

        return Inertia::render('partner/payouts', [
            'organization' => $overview['organization'],
            'metrics' => $overview['metrics'],
            ...$ledgerData,
            'staffRole' => $context['staff_role'],
        ]);
    }

    /**
     * Export organization-scoped commission ledger as a formula-safe CSV.
     */
    public function exportLedgerCsv(Request $request): StreamedResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        $validated = $request->validate([
            'status' => ['nullable', 'string'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        $org = $context['organization'];
        $entries = $this->portalService->buildFilteredLedgerQuery(
            $org,
            $validated['status'] ?? null,
            $validated['from'] ?? null,
            $validated['to'] ?? null,
        )->get();

        $filename = sprintf('partner-ledger-%s-%s.csv', strtolower($org->partner_code), now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($entries): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, [
                'Accrued At',
                'Entry Source',
                'Student Name',
                'Student Email',
                'Teacher Name',
                'Lesson Date',
                'Meeting Started',
                'Gross Value (UZS)',
                'Gateway Fee (UZS)',
                'Net Cash Basis (UZS)',
                'Partner Rate (%)',
                'Partner Commission (UZS)',
                'Status',
                'Payout Period',
                'Didox Document ID',
            ]);

            foreach ($entries as $entry) {
                $payoutPeriod = $entry->payout
                    ? sprintf('%04d-%02d', $entry->payout->period_year, $entry->payout->period_month)
                    : '';

                fputcsv($handle, [
                    $this->portalService->sanitizeCsvCell($entry->accrued_at?->toDateTimeString()),
                    $this->portalService->sanitizeCsvCell($entry->entry_source),
                    $this->portalService->sanitizeCsvCell($entry->pupil?->full_name),
                    $this->portalService->sanitizeCsvCell($entry->pupil?->email),
                    $this->portalService->sanitizeCsvCell($entry->teacher?->full_name),
                    $this->portalService->sanitizeCsvCell($entry->appointment?->start_at?->toDateTimeString()),
                    $entry->meeting_started ? 'Yes' : 'No',
                    $entry->gross_lesson_value,
                    $entry->gateway_fee_amount,
                    $entry->net_cash_basis,
                    round(((int) $entry->partner_rate_bps) / 100, 2),
                    $entry->partner_amount,
                    $this->portalService->sanitizeCsvCell($entry->status),
                    $this->portalService->sanitizeCsvCell($payoutPeriod),
                    $this->portalService->sanitizeCsvCell($entry->payout?->didox_document_id),
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Export organization-scoped attributed students summary as a formula-safe CSV.
     */
    public function exportStudentsCsv(Request $request): StreamedResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        $search = $request->query('search');
        $org = $context['organization'];
        $rows = $this->portalService->getStudentsForExport($org, is_string($search) ? $search : null);

        $filename = sprintf('partner-students-%s-%s.csv', strtolower($org->partner_code), now()->format('Y-m-d'));

        return response()->streamDownload(function () use ($rows): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, [
                'Full Name',
                'Email',
                'Phone Number',
                'Attribution Source',
                'Attributed At',
                'Daily P2P Speaking Tier',
                'Partner Pass Expires At',
                'Completed Lessons',
                'Net Cash Generated (UZS)',
                'Partner Commission Earned (UZS)',
            ]);

            foreach ($rows as $row) {
                fputcsv($handle, [
                    $this->portalService->sanitizeCsvCell($row['full_name']),
                    $this->portalService->sanitizeCsvCell($row['email']),
                    $this->portalService->sanitizeCsvCell($row['phone_number']),
                    $this->portalService->sanitizeCsvCell($row['attribution_source']),
                    $this->portalService->sanitizeCsvCell($row['attributed_at']),
                    $this->portalService->sanitizeCsvCell($row['p2p_tier_label']),
                    $this->portalService->sanitizeCsvCell($row['partner_pass_expires_at']),
                    $row['completed_lessons_count'],
                    $row['total_net_cash_uzs'],
                    $row['total_commission_uzs'],
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Learning center teacher roster and student/teacher invite codes.
     */
    public function teachers(Request $request): Response
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            return $this->renderUnavailable($context);
        }

        $org = $context['organization'];

        $teachers = PartnerOrganizationTeacher::where('partner_organization_id', $org->id)
            ->with(['teacher:id,full_name,email,avatar', 'teacher.teacherProfile:id,user_id,is_verified,price,speaking_band,visibility_scope'])
            ->latest()
            ->get()
            ->map(function (PartnerOrganizationTeacher $membership) {
                return [
                    'id' => $membership->id,
                    'teacher_id' => $membership->teacher_id,
                    'status' => $membership->status,
                    'created_at' => $membership->created_at?->toIso8601String(),
                    'full_name' => $membership->teacher?->full_name,
                    'email' => $membership->teacher?->email,
                    'avatar' => $membership->teacher?->avatar,
                    'is_verified' => (bool) ($membership->teacher?->teacherProfile?->is_verified ?? false),
                    'price' => (int) ($membership->teacher?->teacherProfile?->price ?? 0),
                    'speaking_band' => $membership->teacher?->teacherProfile?->speaking_band,
                    'visibility_scope' => $membership->teacher?->teacherProfile?->visibility_scope ?? 'public',
                ];
            });

        $inviteCodes = PartnerInviteCode::where('partner_organization_id', $org->id)
            ->latest()
            ->get();

        return Inertia::render('partner/teachers', [
            'organization' => [
                'id' => $org->id,
                'name' => $org->name,
                'slug' => $org->slug,
                'custom_domain' => $org->custom_domain,
                'portal_enabled' => (bool) $org->portal_enabled,
                'billing_mode' => $org->billing_mode ?? 'student_pay',
                'allow_self_registration' => (bool) $org->allow_self_registration,
                'partner_code' => $org->partner_code,
            ],
            'teachers' => $teachers,
            'inviteCodes' => $inviteCodes,
            'staffRole' => $context['staff_role'],
        ]);
    }

    /**
     * Attach an existing teacher account by email to this learning center.
     */
    public function attachTeacher(Request $request): RedirectResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $teacher = User::where('email', mb_strtolower(trim($validated['email'])))
            ->where('role', 'teacher')
            ->first();

        if (! $teacher) {
            return back()->withErrors([
                'email' => 'No registered teacher account was found with this email address.',
            ]);
        }

        PartnerOrganizationTeacher::updateOrCreate(
            [
                'partner_organization_id' => $context['organization']->id,
                'teacher_id' => $teacher->id,
            ],
            [
                'status' => 'active',
                'added_by_user_id' => $request->user()->id,
            ]
        );

        return back()->with('success', "{$teacher->full_name} has been added to your center.");
    }

    /**
     * Remove a teacher from this learning center's roster.
     */
    public function detachTeacher(Request $request, User $teacher): RedirectResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        PartnerOrganizationTeacher::where('partner_organization_id', $context['organization']->id)
            ->where('teacher_id', $teacher->id)
            ->delete();

        return back()->with('success', "{$teacher->full_name} has been removed from your center.");
    }

    /**
     * Create a new invite code for students or teachers to join this center's portal.
     */
    public function storeInviteCode(Request $request): RedirectResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        $validated = $request->validate([
            'role' => ['required', 'string', Rule::in(['pupil', 'teacher'])],
            'code' => ['nullable', 'string', 'max:32', 'regex:/^[A-Za-z0-9_-]+$/', 'unique:partner_invite_codes,code'],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:5000'],
            'expires_at' => ['nullable', 'date', 'after:now'],
        ]);

        $org = $context['organization'];
        $prefix = strtoupper(substr(preg_replace('/[^A-Za-z0-9]/', '', $org->slug ?: $org->partner_code) ?: 'CTR', 0, 5));
        $code = ! empty($validated['code'])
            ? strtoupper(trim($validated['code']))
            : $prefix.'-'.strtoupper(Str::random(6));

        PartnerInviteCode::create([
            'partner_organization_id' => $org->id,
            'code' => $code,
            'role' => $validated['role'],
            'max_uses' => $validated['max_uses'] ?? null,
            'expires_at' => $validated['expires_at'] ?? null,
            'is_active' => true,
        ]);

        return back()->with('success', "Invite code {$code} created.");
    }

    /**
     * Toggle active status of a center invite code.
     */
    public function toggleInviteCode(Request $request, PartnerInviteCode $inviteCode): RedirectResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        if ($inviteCode->partner_organization_id !== $context['organization']->id) {
            abort(403, 'Unauthorized.');
        }

        $inviteCode->update([
            'is_active' => ! $inviteCode->is_active,
        ]);

        return back()->with('success', $inviteCode->is_active ? 'Invite code enabled.' : 'Invite code paused.');
    }

    /**
     * Learning center portal branding & matchmaking settings.
     */
    public function settings(Request $request): Response
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            return $this->renderUnavailable($context);
        }

        $org = $context['organization'];

        return Inertia::render('partner/settings', [
            'organization' => [
                'id' => $org->id,
                'name' => $org->name,
                'slug' => $org->slug,
                'custom_domain' => $org->custom_domain,
                'portal_enabled' => (bool) $org->portal_enabled,
                'billing_mode' => $org->billing_mode ?? 'student_pay',
                'matchmaking_scope' => $org->matchmaking_scope ?? 'center_only',
                'allow_self_registration' => (bool) $org->allow_self_registration,
                'branding' => $org->branding ?? [],
                'partner_code' => $org->partner_code,
                'webhook_url' => $org->webhook_url,
                'has_webhook_secret' => ! empty($org->webhook_secret),
                'api_key_prefix' => $org->api_key_prefix,
                'has_api_key' => ! empty($org->api_key_hash),
                'api_base_url' => url('/api/v1/partner'),
            ],
            'staffRole' => $context['staff_role'],
        ]);
    }

    /**
     * Update learning center portal branding & matchmaking settings.
     */
    public function updateSettings(Request $request): RedirectResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        $org = $context['organization'];

        $validated = $request->validate([
            'matchmaking_scope' => ['required', 'string', Rule::in(['center_only', 'global'])],
            'allow_self_registration' => ['nullable', 'boolean'],
            'webhook_url' => ['nullable', 'url', 'max:500'],
            'branding' => ['nullable', 'array'],
            'branding.display_name' => ['nullable', 'string', 'max:120'],
            'branding.logo_url' => ['nullable', 'string', 'max:500'],
            'branding.primary_color' => ['nullable', 'string', 'max:20'],
            'branding.accent_color' => ['nullable', 'string', 'max:20'],
            'branding.welcome_headline' => ['nullable', 'string', 'max:200'],
            'branding.support_telegram' => ['nullable', 'string', 'max:80'],
        ]);

        $updates = [
            'matchmaking_scope' => $validated['matchmaking_scope'],
            'branding' => array_merge($org->branding ?? [], $validated['branding'] ?? []),
        ];

        if (array_key_exists('webhook_url', $validated)) {
            $updates['webhook_url'] = ! empty($validated['webhook_url']) ? trim((string) $validated['webhook_url']) : null;
        }

        if (! $org->isB2bSaas() && array_key_exists('allow_self_registration', $validated) && $validated['allow_self_registration'] !== null) {
            $updates['allow_self_registration'] = (bool) $validated['allow_self_registration'];
        }

        $org->update($updates);

        return back()->with('success', 'Center portal settings updated.');
    }

    /**
     * Generate or rotate the learning center's CRM API key (shown once in session flash).
     */
    public function rotateApiKey(Request $request, PartnerWebhookService $webhookService): RedirectResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        $generated = $webhookService->rotateApiKey($context['organization']);

        return back()
            ->with('success', 'New CRM API key generated. Copy it now—it will not be shown again.')
            ->with('generated_crm_credentials', [
                'api_key' => $generated['plain_key'],
                'api_key_prefix' => $generated['prefix'],
            ]);
    }

    /**
     * Generate or rotate the learning center's HMAC webhook signing secret.
     */
    public function rotateWebhookSecret(Request $request, PartnerWebhookService $webhookService): RedirectResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        $secret = $webhookService->rotateWebhookSecret($context['organization']);

        return back()
            ->with('success', 'New webhook signing secret generated. Copy it now—it will not be shown again.')
            ->with('generated_crm_credentials', [
                'webhook_secret' => $secret,
            ]);
    }

    /**
     * Dispatch a signed test webhook event to the configured center CRM endpoint.
     */
    public function sendTestWebhook(Request $request, PartnerWebhookService $webhookService): RedirectResponse
    {
        $context = $this->portalService->resolvePortalContext($request->user());
        if (! $context['is_accessible'] || ! $context['organization']) {
            abort(403, 'Partner organization access is unavailable.');
        }

        $org = $context['organization'];
        if (empty($org->webhook_url)) {
            return back()->withErrors([
                'webhook_url' => 'Please save a valid Webhook URL first.',
            ]);
        }

        $queued = $webhookService->dispatchEvent($org, 'webhook.test', [
            'message' => 'Test webhook from ConvoMate',
            'triggered_by' => $request->user()->email,
        ]);

        if (! $queued) {
            return back()->withErrors([
                'webhook_url' => 'Webhook URL is invalid or blocked for outbound delivery.',
            ]);
        }

        return back()->with('success', 'Signed test webhook queued for delivery.');
    }

    /**
     * @param  array{organization: mixed, staff_role: string|null, is_accessible: bool}  $context
     */
    protected function renderUnavailable(array $context): Response
    {
        return Inertia::render('partner/unavailable', [
            'organizationName' => $context['organization']?->name,
            'organizationStatus' => $context['organization']?->status ?? 'unassigned',
        ]);
    }
}
