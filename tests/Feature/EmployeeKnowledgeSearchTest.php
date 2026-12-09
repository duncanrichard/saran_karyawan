<?php

namespace Tests\Feature;

use App\Models\SuggestionCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class EmployeeKnowledgeSearchTest extends TestCase
{
    use RefreshDatabase;

    public function test_employee_can_find_tagged_knowledge_by_any_word_in_its_title_question_or_answer(): void
    {
        $employee = User::factory()->create();
        $category = SuggestionCategory::query()->create(['name' => 'Fasilitas', 'is_active' => true]);
        $matchingArticleId = (string) Str::uuid7();

        DB::table('knowledge_articles')->insert([
            [
                'id' => $matchingArticleId,
                'category_id' => $category->id,
                'created_by' => $employee->id,
                'title' => 'BPJS Kesehatan Lampu Ruang Kerja',
                'question' => 'Bagaimana melaporkan lampu yang rusak?',
                'answer' => '<p>Laporkan ke fasilitas.</p>',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => (string) Str::uuid7(),
                'category_id' => $category->id,
                'created_by' => $employee->id,
                'title' => 'Aturan Cuti Tahunan',
                'question' => 'Bagaimana mengajukan cuti?',
                'answer' => '<p>Ajukan melalui HR.</p>',
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        $taggedDepartmentId = (string) Str::uuid7();
        DB::table('departments')->insert([
            'id' => $taggedDepartmentId,
            'name' => 'HRD',
            'code' => 'HRD',
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('knowledge_article_departments')->insert([
            'knowledge_article_id' => $matchingArticleId,
            'department_id' => $taggedDepartmentId,
        ]);

        $this->actingAs($employee)
            ->getJson('/suggestions/knowledge?q=bpjs')
            ->assertOk()
            ->assertJsonCount(1, 'articles')
            ->assertJsonPath('articles.0.id', $matchingArticleId);

        $this->actingAs($employee)
            ->getJson('/suggestions/knowledge?q=kerja%20bpjs')
            ->assertOk()
            ->assertJsonCount(1, 'articles')
            ->assertJsonPath('articles.0.id', $matchingArticleId);

        $this->actingAs($employee)
            ->getJson('/suggestions/knowledge?q=BPJS')
            ->assertOk();

        $this->actingAs($employee)
            ->getJson('/suggestions/knowledge?q=melaporkan')
            ->assertOk()
            ->assertJsonCount(1, 'articles')
            ->assertJsonPath('articles.0.id', $matchingArticleId);

        $this->actingAs($employee)
            ->getJson('/suggestions/knowledge?q=fasilitas')
            ->assertOk()
            ->assertJsonCount(1, 'articles')
            ->assertJsonPath('articles.0.id', $matchingArticleId);

        $this->assertDatabaseHas('knowledge_search_keywords', [
            'keyword' => 'bpjs',
            'search_count' => 2,
        ]);
    }
}
