<?php

namespace App\Services;

use App\Models\PartnerOrganization;
use App\Models\PartnerOrganizationTeacher;
use App\Models\User;

class TenantContext
{
    protected ?PartnerOrganization $organization = null;

    public function set(?PartnerOrganization $organization): void
    {
        $this->organization = $organization;
    }

    public function get(): ?PartnerOrganization
    {
        return $this->organization;
    }

    public function isTenantPortal(): bool
    {
        return $this->organization !== null;
    }

    public function id(): ?string
    {
        return $this->organization?->id;
    }

    public function slug(): ?string
    {
        return $this->organization?->slug;
    }

    public function isB2bSaas(): bool
    {
        return $this->organization !== null && $this->organization->isB2bSaas();
    }

    public function usesCenterOnlyMatchmaking(): bool
    {
        return $this->organization !== null && $this->organization->usesCenterOnlyMatchmaking();
    }

    /**
     * Determine whether a lesson or group enrollment between $pupil and $teacher
     * is covered by an active B2B SaaS learning center subscription (0 UZS for student).
     */
    public function resolveB2bSaasOrganizationForPair(User $pupil, User $teacher): ?PartnerOrganization
    {
        $candidateOrg = $this->organization;

        if (! $candidateOrg) {
            $attribution = $pupil->partnerAttribution()
                ->with('partnerOrganization')
                ->first();
            $candidateOrg = $attribution?->partnerOrganization;
        }

        if (! $candidateOrg || ! $candidateOrg->isActive() || ! $candidateOrg->isB2bSaas()) {
            return null;
        }

        $pupilBelongs = $pupil->partnerAttribution()
            ->where('partner_organization_id', $candidateOrg->id)
            ->exists();

        if (! $pupilBelongs) {
            return null;
        }

        $teacherBelongs = PartnerOrganizationTeacher::where('partner_organization_id', $candidateOrg->id)
            ->where('teacher_id', $teacher->id)
            ->where('status', 'active')
            ->exists();

        return $teacherBelongs ? $candidateOrg : null;
    }

    /**
     * Shape tenant info for Inertia frontend shared props.
     *
     * @return array<string, mixed>|null
     */
    public function toSharedArray(): ?array
    {
        if (! $this->organization) {
            return null;
        }

        $branding = is_array($this->organization->branding) ? $this->organization->branding : [];

        return [
            'id' => $this->organization->id,
            'name' => $this->organization->name,
            'slug' => $this->organization->slug,
            'custom_domain' => $this->organization->custom_domain,
            'billing_mode' => $this->organization->billing_mode,
            'is_b2b_saas' => $this->organization->isB2bSaas(),
            'matchmaking_scope' => $this->organization->matchmaking_scope,
            'allow_self_registration' => $this->organization->canSelfRegister(),
            'branding' => [
                'display_name' => $branding['display_name'] ?? $this->organization->name,
                'logo_url' => $branding['logo_url'] ?? null,
                'primary_color' => $branding['primary_color'] ?? '#1E2A5A',
                'accent_color' => $branding['accent_color'] ?? '#F0CE5F',
            ],
        ];
    }
}
