<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('suggestions', function (Blueprint $table): void {
            $table->uuid('client_request_id')->nullable()->after('id');
            $table->unique(['created_by', 'client_request_id']);
        });
    }

    public function down(): void
    {
        Schema::table('suggestions', function (Blueprint $table): void {
            $table->dropUnique(['created_by', 'client_request_id']);
            $table->dropColumn('client_request_id');
        });
    }
};
