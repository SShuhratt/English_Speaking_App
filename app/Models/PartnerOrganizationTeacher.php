<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Relations\Pivot;

class PartnerOrganizationTeacher extends Pivot
{
    use HasUuids;

    protected $table = 'partner_organization_teachers';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'partner_organization_id',
        'teacher_id',
        'status',
        'added_by_user_id',
    ];
}
