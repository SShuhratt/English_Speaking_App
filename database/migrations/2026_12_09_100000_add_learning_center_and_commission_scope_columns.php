<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('partner_organizations', function (Blueprint $table) {
            $table->string('commission_scope', 40)
                ->default('all_center_pupils')
                ->after('commission_rate_bps');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->foreignUuid('learning_center_id')
                ->nullable()
                ->after('referred_by_id')
                ->constrained('partner_organizations')
                ->nullOnDelete();
            $table->string('learning_center_status', 30)
                ->default('pending')
                ->after('learning_center_id')
                ->index();
            $table->string('other_learning_center_name', 150)
                ->nullable()
                ->after('learning_center_status');
            $table->timestamp('learning_center_verified_at')
                ->nullable()
                ->after('other_learning_center_name');
            $table->foreignUuid('learning_center_verified_by')
                ->nullable()
                ->after('learning_center_verified_at')
                ->constrained('users')
                ->nullOnDelete();
        });

        // Admin and partner staff accounts are never prompted for student/teacher learning-center onboarding
        DB::table('users')
            ->whereIn('role', ['admin', 'partner'])
            ->update(['learning_center_status' => 'none']);

        // Backfill pupils who already have an active partner attribution as verified members of that center
        $attributions = DB::table('partner_attributions')
            ->select('pupil_id', 'partner_organization_id', 'attributed_at')
            ->get();

        foreach ($attributions as $attribution) {
            DB::table('users')
                ->where('id', $attribution->pupil_id)
                ->update([
                    'learning_center_id' => $attribution->partner_organization_id,
                    'learning_center_status' => 'verified',
                    'learning_center_verified_at' => $attribution->attributed_at ?? now(),
                ]);
        }

        Schema::table('appointments', function (Blueprint $table) {
            $table->foreignUuid('teacher_learning_center_id')
                ->nullable()
                ->after('promo_funding_mode')
                ->constrained('partner_organizations')
                ->nullOnDelete();
            $table->foreignUuid('pupil_learning_center_id')
                ->nullable()
                ->after('teacher_learning_center_id')
                ->constrained('partner_organizations')
                ->nullOnDelete();
            $table->boolean('is_same_center_session')
                ->default(false)
                ->after('pupil_learning_center_id')
                ->index();
        });

        Schema::table('partner_commission_entries', function (Blueprint $table) {
            $table->string('commission_scope_applied', 40)
                ->nullable()
                ->after('entry_source');
            $table->dropUnique('partner_commission_entries_appointment_id_unique');
            $table->index('appointment_id', 'pce_appointment_id_idx');
            $table->unique(['appointment_id', 'partner_organization_id'], 'pce_appointment_partner_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('partner_commission_entries', function (Blueprint $table) {
            $table->dropUnique('pce_appointment_partner_unique');
            $table->dropIndex('pce_appointment_id_idx');
            $table->unique('appointment_id', 'partner_commission_entries_appointment_id_unique');
            $table->dropColumn('commission_scope_applied');
        });

        Schema::table('appointments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('teacher_learning_center_id');
            $table->dropConstrainedForeignId('pupil_learning_center_id');
            $table->dropColumn('is_same_center_session');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('learning_center_verified_by');
            $table->dropConstrainedForeignId('learning_center_id');
            $table->dropColumn([
                'learning_center_status',
                'other_learning_center_name',
                'learning_center_verified_at',
            ]);
        });

        Schema::table('partner_organizations', function (Blueprint $table) {
            $table->dropColumn('commission_scope');
        });
    }
};
