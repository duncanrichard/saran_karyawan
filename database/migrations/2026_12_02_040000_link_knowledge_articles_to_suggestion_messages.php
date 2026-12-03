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
            $table->foreignUuid('suggestion_message_id')
                ->nullable()
                ->after('created_by')
                ->constrained('suggestion_messages')
                ->nullOnDelete();
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement(<<<'SQL'
                UPDATE knowledge_articles AS articles
                SET suggestion_message_id = matches.message_id
                FROM (
                    SELECT DISTINCT ON (articles.id)
                        articles.id AS article_id,
                        messages.id AS message_id
                    FROM knowledge_articles AS articles
                    INNER JOIN suggestions ON suggestions.category_id = articles.category_id
                        AND suggestions.title = articles.title
                    INNER JOIN suggestion_messages AS messages ON messages.suggestion_id = suggestions.id
                        AND messages.sender_type = 'management'
                        AND messages.body = articles.answer
                    WHERE articles.suggestion_message_id IS NULL
                    ORDER BY articles.id, messages.created_at DESC
                ) AS matches
                WHERE articles.id = matches.article_id
            SQL);
        } else {
            DB::statement(<<<'SQL'
                UPDATE knowledge_articles AS articles
                SET suggestion_message_id = (
                    SELECT messages.id
                    FROM suggestion_messages AS messages
                    INNER JOIN suggestions ON suggestions.id = messages.suggestion_id
                    WHERE suggestions.category_id = articles.category_id
                        AND suggestions.title = articles.title
                        AND messages.sender_type = 'management'
                        AND messages.body = articles.answer
                    ORDER BY messages.created_at DESC
                    LIMIT 1
                )
                WHERE articles.suggestion_message_id IS NULL
            SQL);
        }
    }

    public function down(): void
    {
        Schema::table('knowledge_articles', function (Blueprint $table) {
            $table->dropConstrainedForeignId('suggestion_message_id');
        });
    }
};
