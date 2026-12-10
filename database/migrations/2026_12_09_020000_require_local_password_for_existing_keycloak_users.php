<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('users')
            ->whereNotNull('keycloak_subject')
            ->update(['local_password_set_at' => null]);
    }

    public function down(): void
    {
        DB::table('users')
            ->whereNotNull('keycloak_subject')
            ->whereNull('local_password_set_at')
            ->update(['local_password_set_at' => now()]);
    }
};
