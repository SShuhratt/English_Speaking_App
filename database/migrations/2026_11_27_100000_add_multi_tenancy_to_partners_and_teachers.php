<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('partner_organizations', function (Blueprint $table) {
            $table->string('slug', 64)->nullable()->unique()->after('name');
            $table->string('custom_domain', 190)->nullable()->unique()->after('slug');
            $table->boolean('portal_enabled')->default(false)->after('status');
            $table->string('billing_mode', 32)->default('student_pay')->after('portal_enabled');
            $table->string('matchmaking_scope', 32)->default('center_only')->after('billing_mode');
            $table->boolean('allow_self_registration')->default(true)->after('matchmaking_scope');
            $table->json('branding')->nullable()->after('allow_self_registration');
            $table->string('api_key_hash', 128)->nullable()->index()->after('branding');
            $table->string('webhook_url', 255)->nullable()->after('api_key_hash');
            $table->text('webhook_secret')->nullable()->after('webhook_url');
            $table->text('telegram_bot_token')->nullable()->after('webhook_secret');
            $table->string('telegram_bot_username', 100)->nullable()->after('telegram_bot_token');
            $table->text('telegram_webhook_secret')->nullable()->after('telegram_bot_username');
        });

        Schema::create('partner_organization_teachers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('partner_organization_id')
                ->constrained('partner_organizations')
                ->cascadeOnDelete();
            $table->foreignUuid('teacher_id')
                ->constrained('users')
                ->cascadeOnDelete();
            $table->string('status', 20)->default('active')->index();
            $table->foreignUuid('added_by_user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->timestamps();

            $table->unique(['partner_organization_id', 'teacher_id'], 'partner_org_teacher_unique');
        });

        Schema::create('partner_invite_codes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('partner_organization_id')
                ->constrained('partner_organizations')
                ->cascadeOnDelete();
            $table->string('code', 64)->unique();
            $table->string('role', 20)->default('pupil');
            $table->unsignedInteger('max_uses')->nullable();
            $table->unsignedInteger('used_count')->default(0);
            $table->timestamp('expires_at')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::table('teacher_profiles', function (Blueprint $table) {
            $table->string('visibility_scope', 20)->default('public')->index()->after('preferred_session_format');
        });

        Schema::table('appointments', function (Blueprint $table) {
            $table->foreignUuid('partner_organization_id')
                ->nullable()
                ->after('pupil_package_id')
                ->constrained('partner_organizations')
                ->nullOnDelete();
            $table->string('billing_mode', 32)->default('student_pay')->after('partner_organization_id');
        });

        Schema::table('group_session_enrollments', function (Blueprint $table) {
            $table->foreignUuid('partner_organization_id')
                ->nullable()
                ->after('pupil_id')
                ->constrained('partner_organizations')
                ->nullOnDelete();
            $table->string('billing_mode', 32)->default('student_pay')->after('partner_organization_id');
        });
    }

    public function down(): void
    {
        Schema::table('group_session_enrollments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('partner_organization_id');
            $table->dropColumn('billing_mode');
        });

        Schema::table('appointments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('partner_organization_id');
            $table->dropColumn('billing_mode');
        });

        Schema::table('teacher_profiles', function (Blueprint $table) {
            $table->dropIndex(['visibility_scope']);
            $table->dropColumn('visibility_scope');
        });

        Schema::dropIfExists('partner_invite_codes');
        Schema::dropIfExists('partner_organization_teachers');

        Schema::table('partner_organizations', function (Blueprint $table) {
            $table->dropColumn([
                'slug',
                'custom_domain',
                'portal_enabled',
                'billing_mode',
                'matchmaking_scope',
                'allow_self_registration',
                'branding',
                'api_key_hash',
                'webhook_url',
                'webhook_secret',
                'telegram_bot_token',
                'telegram_bot_username',
                'telegram_webhook_secret',
            ]);
        });
    }
};
