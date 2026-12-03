<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('knowledge_articles', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('category_id')->constrained('suggestion_categories')->restrictOnDelete();
            $table->foreignUuid('created_by')->constrained('users')->restrictOnDelete();
            $table->text('question');
            $table->text('answer');
            $table->timestamps();
        });
        Schema::create('knowledge_article_departments', function (Blueprint $table) {
            $table->uuid('knowledge_article_id');
            $table->foreignUuid('department_id')->constrained()->cascadeOnDelete();
            $table->primary(['knowledge_article_id', 'department_id']);
            $table->foreign('knowledge_article_id')->references('id')->on('knowledge_articles')->cascadeOnDelete();
        });
    }
    public function down(): void { Schema::dropIfExists('knowledge_article_departments'); Schema::dropIfExists('knowledge_articles'); }
};
