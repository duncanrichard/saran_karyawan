<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('suggestion_message_departments', function (Blueprint $table) {
            $table->foreignUuid('message_id')->constrained('suggestion_messages')->cascadeOnDelete();
            $table->foreignUuid('department_id')->constrained()->cascadeOnDelete();
            $table->primary(['message_id', 'department_id']);
        });

        DB::table('suggestion_messages as messages')
            ->join('suggestions', 'suggestions.id', '=', 'messages.suggestion_id')
            ->join('knowledge_articles', function ($join) {
                $join->on('knowledge_articles.category_id', '=', 'suggestions.category_id')
                    ->on('knowledge_articles.answer', '=', 'messages.body');
            })
            ->join('knowledge_article_departments', 'knowledge_article_departments.knowledge_article_id', '=', 'knowledge_articles.id')
            ->where('messages.sender_type', 'management')
            ->select('messages.id as message_id', 'knowledge_article_departments.department_id')
            ->distinct()
            ->orderBy('messages.id')
            ->chunkById(100, function ($relations): void {
                DB::table('suggestion_message_departments')->insertOrIgnore(
                    $relations->map(fn ($relation) => [
                        'message_id' => $relation->message_id,
                        'department_id' => $relation->department_id,
                    ])->all(),
                );
            }, 'messages.id', 'message_id');
    }

    public function down(): void
    {
        Schema::dropIfExists('suggestion_message_departments');
    }
};
