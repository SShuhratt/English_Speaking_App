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
        Schema::table('partner_organizations', function (Blueprint $table) {
            if (! Schema::hasColumn('partner_organizations', 'api_key_prefix')) {
                $table->string('api_key_prefix', 24)->nullable()->after('api_key_hash');
            }
        });

        Schema::create('partner_external_users', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('partner_organization_id')
                ->constrained('partner_organizations')
                ->cascadeOnDelete();
            $table->foreignUuid('user_id')
                ->constrained('users')
                ->cascadeOnDelete();
            $table->string('external_id', 128);
            $table->string('role', 20)->default('pupil');
            $table->boolean('is_active')->default(true);
            $table->json('metadata')->nullable();
            $table->timestamp('last_synced_at')->nullable();
            $table->timestamps();

            $table->unique(['partner_organization_id', 'external_id']);
            $table->index(['partner_organization_id', 'user_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('partner_external_users');

        Schema::table('partner_organizations', function (Blueprint $table) {
            if (Schema::hasColumn('partner_organizations', 'api_key_prefix')) {
                $table->dropColumn('api_key_prefix');
            }
        });
    }
};
