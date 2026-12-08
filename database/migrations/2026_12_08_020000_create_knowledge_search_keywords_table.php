<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('knowledge_search_keywords', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('keyword')->unique();
            $table->unsignedInteger('search_count')->default(0);
            $table->timestamp('last_searched_at');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('knowledge_search_keywords');
    }
};
