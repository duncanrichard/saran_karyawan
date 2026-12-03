<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('knowledge_articles', function (Blueprint $table) {
            $table->string('title')->nullable()->after('created_by');
        });

        DB::statement(<<<'SQL'
            UPDATE knowledge_articles
            SET title = suggestions.title
            FROM suggestion_messages
            INNER JOIN suggestions ON suggestions.id = suggestion_messages.suggestion_id
            WHERE suggestion_messages.sender_type = 'management'
              AND suggestion_messages.body = knowledge_articles.answer
              AND suggestions.category_id = knowledge_articles.category_id
              AND knowledge_articles.title IS NULL
        SQL);
    }

    public function down(): void
    {
        Schema::table('knowledge_articles', function (Blueprint $table) {
            $table->dropColumn('title');
        });
    }
};
