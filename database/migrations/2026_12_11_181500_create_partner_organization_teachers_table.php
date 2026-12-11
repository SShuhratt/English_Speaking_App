<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('partner_organization_teachers')) {
            Schema::create('partner_organization_teachers', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->foreignUuid('partner_organization_id')
                    ->constrained('partner_organizations')
                    ->cascadeOnDelete();
                $table->foreignUuid('teacher_id')
                    ->constrained('users')
                    ->cascadeOnDelete();
                $table->string('status', 20)->default('active');
                $table->foreignUuid('added_by_user_id')
                    ->nullable()
                    ->constrained('users')
                    ->nullOnDelete();
                $table->timestamps();

                $table->unique(['partner_organization_id', 'teacher_id'], 'pot_partner_teacher_unique');
                $table->index('teacher_id');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('partner_organization_teachers');
    }
};
