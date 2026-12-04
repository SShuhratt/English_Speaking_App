<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('promo_codes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 64)->unique();
            $table->string('title', 150)->nullable();
            $table->text('description')->nullable();
            $table->string('discount_type', 20)->default('percent'); // percent | fixed_uzs
            $table->unsignedBigInteger('discount_value');
            $table->string('funding_mode', 30)->default('platform_funded'); // platform_funded | shared_split
            $table->string('teacher_scope', 20)->default('specific'); // all | centers | specific
            $table->string('pupil_scope', 20)->default('all'); // all | specific
            $table->boolean('exclude_trials')->default(true);
            $table->unsignedInteger('max_uses')->nullable();
            $table->unsignedInteger('max_uses_per_pupil')->default(1);
            $table->unsignedInteger('used_count')->default(0);
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignUuid('created_by_admin_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->timestamp('last_shared_at')->nullable();
            $table->timestamps();
        });

        Schema::create('promo_code_teachers', function (Blueprint $table) {
            $table->foreignUuid('promo_code_id')
                ->constrained('promo_codes')
                ->cascadeOnDelete();
            $table->foreignUuid('teacher_id')
                ->constrained('users')
                ->cascadeOnDelete();
            $table->primary(['promo_code_id', 'teacher_id']);
        });

        Schema::create('promo_code_partner_organizations', function (Blueprint $table) {
            $table->foreignUuid('promo_code_id')
                ->constrained('promo_codes')
                ->cascadeOnDelete();
            $table->foreignUuid('partner_organization_id')
                ->constrained('partner_organizations')
                ->cascadeOnDelete();
            $table->primary(['promo_code_id', 'partner_organization_id'], 'promo_code_partner_orgs_primary');
        });

        Schema::create('promo_code_pupils', function (Blueprint $table) {
            $table->foreignUuid('promo_code_id')
                ->constrained('promo_codes')
                ->cascadeOnDelete();
            $table->foreignUuid('pupil_id')
                ->constrained('users')
                ->cascadeOnDelete();
            $table->primary(['promo_code_id', 'pupil_id']);
        });

        Schema::create('promo_code_redemptions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('promo_code_id')
                ->constrained('promo_codes')
                ->cascadeOnDelete();
            $table->foreignUuid('pupil_id')
                ->constrained('users')
                ->cascadeOnDelete();
            $table->foreignUuid('teacher_id')
                ->constrained('users')
                ->cascadeOnDelete();
            $table->foreignUuid('appointment_id')
                ->nullable()
                ->unique()
                ->constrained('appointments')
                ->nullOnDelete();
            $table->unsignedBigInteger('discount_amount');
            $table->unsignedBigInteger('original_price');
            $table->unsignedBigInteger('final_price');
            $table->string('status', 20)->default('redeemed'); // redeemed | refunded
            $table->timestamp('redeemed_at');
            $table->timestamp('refunded_at')->nullable();
            $table->timestamps();

            $table->index(['promo_code_id', 'pupil_id', 'status']);
        });

        Schema::table('appointments', function (Blueprint $table) {
            if (! Schema::hasColumn('appointments', 'promo_code_id')) {
                $table->foreignUuid('promo_code_id')
                    ->nullable()
                    ->after('partner_voucher_id')
                    ->constrained('promo_codes')
                    ->nullOnDelete();
            }
            if (! Schema::hasColumn('appointments', 'promo_funding_mode')) {
                $table->string('promo_funding_mode', 30)
                    ->nullable()
                    ->after('promo_code_id');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            if (Schema::hasColumn('appointments', 'promo_code_id')) {
                $table->dropConstrainedForeignId('promo_code_id');
            }
            if (Schema::hasColumn('appointments', 'promo_funding_mode')) {
                $table->dropColumn('promo_funding_mode');
            }
        });

        Schema::dropIfExists('promo_code_redemptions');
        Schema::dropIfExists('promo_code_pupils');
        Schema::dropIfExists('promo_code_partner_organizations');
        Schema::dropIfExists('promo_code_teachers');
        Schema::dropIfExists('promo_codes');
    }
};

