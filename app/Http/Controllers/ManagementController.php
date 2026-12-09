<?php

namespace App\Http\Controllers;

use App\Events\EmployeeTicketUpdated;
use App\Models\Suggestion;
use App\Models\SuggestionMessage;
use App\Models\Department;
use App\Models\SuggestionCategory;
use App\Models\Role;
use App\Models\User;
use App\Services\XlsxReportExporter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ManagementController extends Controller
{
    public function departments(): JsonResponse
    {
        return response()->json(['departments' => Department::query()->orderBy('name')->get()]);
    }

    public function knowledgeDepartments(): JsonResponse
    {
        return response()->json([
            'departments' => Department::query()
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'code']),
        ]);
    }

    public function knowledgeSearches(): JsonResponse
    {
        return response()->json([
            'keywords' => DB::table('knowledge_search_keywords')
                ->orderByDesc('search_count')
                ->orderByDesc('last_searched_at')
                ->limit(100)
                ->get(['keyword', 'search_count', 'last_searched_at']),
        ]);
    }

    public function storeDepartment(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:100', 'unique:departments,name'], 'code' => ['required', 'string', 'max:20', 'unique:departments,code']]);
        return response()->json(['department' => Department::create([...$data, 'is_active' => true])], 201);
    }

    public function updateDepartment(Request $request, Department $department): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:100', Rule::unique('departments', 'name')->ignore($department->id)], 'code' => ['required', 'string', 'max:20', Rule::unique('departments', 'code')->ignore($department->id)], 'is_active' => ['required', 'boolean']]);
        $department->update($data);
        return response()->json(['department' => $department]);
    }
    private const SYSTEM_ROLE_NAMES = ['employee', 'management', 'super_admin'];

    public function roles(): JsonResponse
    {
        return response()->json(['roles' => Role::query()->whereNotIn('name', ['employee', 'management'])->orderBy('name')->get()]);
    }

    public function storeRole(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:60', 'unique:roles,name'], 'description' => ['nullable', 'string', 'max:500']]);

        return response()->json(['role' => Role::create($data)], 201);
    }

    public function updateRole(Request $request, Role $role): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:60', Rule::unique('roles', 'name')->ignore($role->id)], 'description' => ['nullable', 'string', 'max:500']]);
        $role->update($data);

        return response()->json(['role' => $role->fresh()]);
    }

    public function destroyRole(Role $role): JsonResponse
    {
        abort_if(in_array($role->name, ['employee', 'management', 'super_admin'], true), 422, 'Role bawaan sistem tidak dapat dihapus.');
        $role->delete();

        return response()->json(['message' => 'Role berhasil dihapus.']);
    }

    public function dashboard(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'category_id' => ['nullable', 'uuid', 'exists:suggestion_categories,id'],
            'status' => ['nullable', Rule::in(['Baru', 'Diproses', 'Menunggu karyawan', 'Selesai'])],
            'priority' => ['nullable', Rule::in(['Rendah', 'Sedang', 'Tinggi'])],
            'anonymity' => ['nullable', Rule::in(['anonymous', 'identified'])],
        ]);
        $isSuperAdmin = $request->user()->hasRole('super_admin');
        $handledCategoryIds = $request->user()->handledCategories()->select('suggestion_categories.id');
        $tickets = Suggestion::query()
            ->when(! $isSuperAdmin, fn ($query) => $query->whereIn('category_id', $handledCategoryIds))
            ->when(isset($filters['date_from']), fn ($query) => $query->whereDate('submitted_at', '>=', $filters['date_from']))
            ->when(isset($filters['date_to']), fn ($query) => $query->whereDate('submitted_at', '<=', $filters['date_to']))
            ->when(isset($filters['category_id']), fn ($query) => $query->where('category_id', $filters['category_id']))
            ->when(isset($filters['status']), fn ($query) => $query->where('status', $filters['status']))
            ->when(isset($filters['priority']), fn ($query) => $query->where('priority', $filters['priority']))
            ->when(($filters['anonymity'] ?? null) === 'anonymous', fn ($query) => $query->where('is_anonymous', true))
            ->when(($filters['anonymity'] ?? null) === 'identified', fn ($query) => $query->where('is_anonymous', false));
        $categories = SuggestionCategory::query()
            ->when(! $isSuperAdmin, fn ($query) => $query->whereIn('suggestion_categories.id', $handledCategoryIds))
            ->when(isset($filters['category_id']), fn ($query) => $query->where('id', $filters['category_id']));

        return response()->json([
            'dashboard' => [
                'total_tickets' => (clone $tickets)->count(),
                'today_tickets' => (clone $tickets)->whereDate('submitted_at', today())->count(),
                'anonymous_tickets' => (clone $tickets)->where('is_anonymous', true)->count(),
                'management_responses' => DB::table('suggestion_messages')
                    ->where('sender_type', 'management')
                    ->whereIn('suggestion_id', (clone $tickets)->select('id'))
                    ->count(),
                'active_categories' => (clone $categories)->where('is_active', true)->count(),
                'recent_tickets' => (clone $tickets)->with('category:id,name')->latest('submitted_at')->limit(5)->get(['id', 'ticket_number', 'category_id', 'title', 'submitted_at']),
                'category_complaints' => (clone $categories)
                    ->leftJoinSub((clone $tickets)->select('id', 'category_id'), 'filtered_tickets', fn ($join) => $join->on('filtered_tickets.category_id', '=', 'suggestion_categories.id'))
                    ->select('suggestion_categories.id', 'suggestion_categories.name', DB::raw('COUNT(filtered_tickets.id) as total'))
                    ->groupBy('suggestion_categories.id', 'suggestion_categories.name')
                    ->orderByDesc('total')
                    ->limit(7)
                    ->get(),
            ],
        ]);
    }

    public function reports(Request $request): JsonResponse
    {
        $data = $this->validatedReportFilters($request);
        $suggestions = $this->reportSuggestions($request, $data);

        return response()->json([
            'report' => [
                'summary' => [
                    'total' => (clone $suggestions)->count(),
                    'new' => (clone $suggestions)->where('status', 'Baru')->count(),
                    'in_progress' => (clone $suggestions)->where('status', 'Diproses')->count(),
                    'waiting_employee' => (clone $suggestions)->where('status', 'Menunggu karyawan')->count(),
                    'completed' => (clone $suggestions)->where('status', 'Selesai')->count(),
                    'anonymous' => (clone $suggestions)->where('is_anonymous', true)->count(),
                    'overdue' => (clone $suggestions)->whereNotNull('sla_due_at')->where('sla_due_at', '<', now())->where('status', '!=', 'Selesai')->count(),
                ],
                'by_status' => (clone $suggestions)
                    ->select('status', DB::raw('COUNT(*) as total'))
                    ->groupBy('status')
                    ->orderBy('status')
                    ->get(),
                'by_category' => (clone $suggestions)
                    ->join('suggestion_categories', 'suggestion_categories.id', '=', 'suggestions.category_id')
                    ->select('suggestion_categories.id', 'suggestion_categories.name', DB::raw('COUNT(suggestions.id) as total'))
                    ->groupBy('suggestion_categories.id', 'suggestion_categories.name')
                    ->orderByDesc('total')
                    ->get(),
                'generated_at' => now()->toIso8601String(),
            ],
        ]);
    }

    public function exportReports(Request $request, XlsxReportExporter $exporter)
    {
        $data = $this->validatedReportFilters($request);
        $rows = $this->reportSuggestions($request, $data)
            ->with('category:id,name')
            ->latest('submitted_at')
            ->get(['ticket_number', 'category_id', 'title', 'status', 'priority', 'is_anonymous', 'submitted_at', 'closed_at', 'sla_due_at']);

        return $exporter->download(
            ['Nomor tiket', 'Kategori', 'Judul', 'Status', 'Prioritas', 'Anonim', 'Dibuat', 'Selesai', 'Batas SLA'],
            $rows->map(fn (Suggestion $suggestion) => [
                $suggestion->ticket_number,
                $suggestion->category?->name,
                $suggestion->title,
                $suggestion->status,
                $suggestion->priority,
                $suggestion->is_anonymous ? 'Ya' : 'Tidak',
                $suggestion->submitted_at?->format('Y-m-d H:i'),
                $suggestion->closed_at?->format('Y-m-d H:i'),
                $suggestion->sla_due_at?->format('Y-m-d H:i'),
            ])->all(),
            'laporan-tiket-'.now()->format('Ymd-His').'.xlsx',
        );
    }

    private function validatedReportFilters(Request $request): array
    {
        return $request->validate([
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'category_id' => ['nullable', 'uuid', 'exists:suggestion_categories,id'],
        ]);
    }

    private function reportSuggestions(Request $request, array $filters)
    {
        return Suggestion::query()
            ->when(! $request->user()->hasRole('super_admin'), fn ($query) => $query->whereIn('category_id', $request->user()->handledCategories()->select('suggestion_categories.id')))
            ->when(isset($filters['date_from']), fn ($query) => $query->whereDate('submitted_at', '>=', $filters['date_from']))
            ->when(isset($filters['date_to']), fn ($query) => $query->whereDate('submitted_at', '<=', $filters['date_to']))
            ->when(isset($filters['category_id']), fn ($query) => $query->where('category_id', $filters['category_id']));
    }

    public function notifications(Request $request): JsonResponse
    {
        $notifications = DB::table('notifications')
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->latest('created_at')
            ->limit(20)
            ->get(['id', 'suggestion_id', 'type', 'title', 'body', 'read_at', 'created_at']);

        return response()->json([
            'notifications' => $notifications,
            'unread_count' => $notifications->whereNull('read_at')->count(),
        ]);
    }

    public function markNotificationRead(Request $request, string $notification): JsonResponse
    {
        $updated = DB::table('notifications')
            ->where('id', $notification)
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now(), 'updated_at' => now()]);

        abort_unless($updated || DB::table('notifications')->where('id', $notification)->where('user_id', $request->user()->id)->exists(), 404);

        return response()->json(['message' => 'Notifikasi telah dibaca.']);
    }

    public function suggestions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'response_filter' => ['nullable', Rule::in(['unanswered', 'answered'])],
            'category_id' => ['nullable', 'uuid', 'exists:suggestion_categories,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
        ]);
        $search = trim((string) ($data['search'] ?? ''));
        $paginator = Suggestion::query()
            ->with(['category:id,name', 'submittedBy:id,first_name,last_name,username'])
            ->withCount([
                'messages as management_responses_count' => fn ($messages) => $messages->where('sender_type', 'management'),
            ])
            ->when(! $request->user()->hasRole('super_admin'), fn ($query) => $query->whereIn('category_id', $request->user()->handledCategories()->select('suggestion_categories.id')))
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($nested) use ($search): void {
                    $nested->where('ticket_number', 'like', "%{$search}%")
                        ->orWhere('title', 'like', "%{$search}%")
                        ->orWhereHas('category', fn ($category) => $category->where('name', 'like', "%{$search}%"));
                });
            })
            ->when(($data['response_filter'] ?? null) === 'unanswered', fn ($query) => $query->whereDoesntHave('messages', fn ($messages) => $messages->where('sender_type', 'management')))
            ->when(($data['response_filter'] ?? null) === 'answered', fn ($query) => $query->whereHas('messages', fn ($messages) => $messages->where('sender_type', 'management')))
            ->when(isset($data['category_id']), fn ($query) => $query->where('category_id', $data['category_id']))
            ->when(isset($data['date_from']), fn ($query) => $query->whereDate('submitted_at', '>=', $data['date_from']))
            ->when(isset($data['date_to']), fn ($query) => $query->whereDate('submitted_at', '<=', $data['date_to']))
            ->latest('submitted_at')
            ->paginate(10);

        return response()->json([
            'suggestions' => $paginator->items(),
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function showSuggestion(Suggestion $suggestion): JsonResponse
    {
        $this->ensureSuggestionAccess(request(), $suggestion);

        return response()->json(['suggestion' => $suggestion->load([
            'category:id,name',
            'attachments:id,suggestion_id,original_name,mime_type,size,url_system',
            'submittedBy:id,first_name,last_name,username',
            'messages.sender:id,first_name,last_name,role',
            'messages.departments:id,name,code',
        ])]);
    }

    public function knowledgeForSuggestion(Request $request, Suggestion $suggestion): JsonResponse
    {
        $this->ensureSuggestionAccess($request, $suggestion);
        $data = $request->validate([
            'q' => ['required', 'string', 'max:120'],
        ]);
        $query = trim($data['q']);
        $searchOperator = DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';

        return response()->json([
            'articles' => DB::table('knowledge_articles as articles')
                ->join('suggestion_categories as categories', 'categories.id', '=', 'articles.category_id')
                ->where(function ($articles) use ($query, $searchOperator): void {
                    $articles
                        ->where('articles.title', $searchOperator, "%{$query}%")
                        ->orWhere('articles.question', $searchOperator, "%{$query}%")
                        ->orWhere('articles.answer', $searchOperator, "%{$query}%");
                })
                ->orderByDesc('articles.updated_at')
                ->limit(10)
                ->get(['articles.id', 'articles.title', 'articles.question', 'articles.answer', 'categories.name as category_name']),
        ]);
    }

    public function knowledgeArticles(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category_id' => ['nullable', 'uuid', 'exists:suggestion_categories,id'],
            'q' => ['nullable', 'string', 'max:120'],
        ]);
        if (! empty($data['category_id'])) $this->ensureCategoryAccess($request, $data['category_id']);

        $paginator = DB::table('knowledge_articles as articles')
            ->join('suggestion_categories as categories', 'categories.id', '=', 'articles.category_id')
            ->when(! $request->user()->hasRole('super_admin'), fn ($query) => $query->whereIn('articles.category_id', $request->user()->handledCategories()->select('suggestion_categories.id')))
            ->when($data['category_id'] ?? null, fn ($query, $categoryId) => $query->where('articles.category_id', $categoryId))
            ->when($data['q'] ?? null, fn ($query, $term) => $query->where(fn ($nested) => $nested->where('articles.title', 'like', "%{$term}%")->orWhere('articles.question', 'like', "%{$term}%")->orWhere('articles.answer', 'like', "%{$term}%")))
            ->orderByDesc('articles.updated_at')
            ->paginate(10, ['articles.id', 'articles.category_id', 'categories.name as category_name', 'articles.title', 'articles.question', 'articles.answer']);

        $articleIds = collect($paginator->items())->pluck('id');
        $departmentsByArticle = DB::table('knowledge_article_departments as assignments')
            ->join('departments', 'departments.id', '=', 'assignments.department_id')
            ->whereIn('assignments.knowledge_article_id', $articleIds)
            ->orderBy('departments.name')
            ->get(['assignments.knowledge_article_id', 'departments.id', 'departments.name', 'departments.code'])
            ->groupBy('knowledge_article_id');
        $articles = collect($paginator->items())->map(function (object $article) use ($departmentsByArticle): object {
            $article->departments = ($departmentsByArticle->get($article->id) ?? collect())->values();
            $article->department_ids = collect($article->departments)->pluck('id')->all();

            return $article;
        })->values()->all();

        return response()->json([
            'articles' => $articles,
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function storeKnowledgeArticle(Request $request): JsonResponse
    {
        $data = $this->validatedKnowledgeArticle($request);
        $this->ensureCategoryAccess($request, $data['category_id']);
        $article = [
            'id' => (string) Str::uuid7(),
            'category_id' => $data['category_id'],
            'created_by' => $request->user()->id,
            'title' => $data['title'] ?? null,
            'question' => $data['question'],
            'answer' => $data['answer'],
            'created_at' => now(),
            'updated_at' => now(),
        ];
        DB::transaction(function () use ($article, $data): void {
            DB::table('knowledge_articles')->insert($article);
            $this->syncKnowledgeArticleDepartments($article['id'], $data['department_ids'] ?? []);
        });

        return response()->json(['article' => $article], 201);
    }

    public function updateKnowledgeArticle(Request $request, string $article): JsonResponse
    {
        $existing = DB::table('knowledge_articles')->where('id', $article)->first();
        abort_unless($existing, 404);
        $this->ensureCategoryAccess($request, $existing->category_id);
        $data = $this->validatedKnowledgeArticle($request);
        $this->ensureCategoryAccess($request, $data['category_id']);

        DB::transaction(function () use ($article, $data): void {
            DB::table('knowledge_articles')->where('id', $article)->update([
                'category_id' => $data['category_id'],
                'title' => $data['title'] ?? null,
                'question' => $data['question'],
                'answer' => $data['answer'],
                'updated_at' => now(),
            ]);
            $this->syncKnowledgeArticleDepartments($article, $data['department_ids'] ?? []);
        });

        return response()->json(['article' => DB::table('knowledge_articles')->where('id', $article)->first()]);
    }

    public function destroyKnowledgeArticle(Request $request, string $article): JsonResponse
    {
        $existing = DB::table('knowledge_articles')->where('id', $article)->first();
        abort_unless($existing, 404);
        $this->ensureCategoryAccess($request, $existing->category_id);
        DB::table('knowledge_articles')->where('id', $article)->delete();

        return response()->json(['message' => 'Knowledge berhasil dihapus.']);
    }

    public function storeMessage(Request $request, Suggestion $suggestion): JsonResponse
    {
        $this->ensureSuggestionAccess($request, $suggestion);
        $data = $request->validate([
            'body' => ['required', 'string', 'max:12000'],
            'publish_as_knowledge' => ['sometimes', 'boolean'],
            'department_ids' => ['nullable', 'array'],
            'department_ids.*' => [
                'uuid',
                Rule::exists('departments', 'id')->where('is_active', true),
            ],
        ]);
        if (trim(strip_tags($data['body'])) === '') {
            throw ValidationException::withMessages([
                'body' => 'Respons tidak boleh kosong.',
            ]);
        }
        $publishAsKnowledge = (bool) ($data['publish_as_knowledge'] ?? false);
        $message = DB::transaction(function () use ($data, $publishAsKnowledge, $request, $suggestion) {
            $message = $suggestion->messages()->create([
                'sender_id' => $request->user()->id,
                'body' => $data['body'],
                'sender_type' => 'management',
                'is_internal' => false,
            ]);
            $message->departments()->sync($data['department_ids'] ?? []);

            if ($publishAsKnowledge) {
                $articleId = (string) Str::uuid7();
                $now = now();
                DB::table('knowledge_articles')->insert([
                    'id' => $articleId,
                    'category_id' => $suggestion->category_id,
                    'created_by' => $request->user()->id,
                    'suggestion_message_id' => $message->id,
                    'title' => $suggestion->title,
                    'question' => trim(html_entity_decode(strip_tags($suggestion->details), ENT_QUOTES | ENT_HTML5)),
                    'answer' => $data['body'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $departmentAssignments = collect($data['department_ids'] ?? [])
                    ->unique()
                    ->map(fn (string $departmentId) => [
                        'knowledge_article_id' => $articleId,
                        'department_id' => $departmentId,
                    ])
                    ->all();

                if ($departmentAssignments !== []) {
                    DB::table('knowledge_article_departments')->insert($departmentAssignments);
                }
            }

            return $message;
        });
        $this->notifyOwner($suggestion, 'Respons baru', 'Management telah memberikan respons pada tiket Anda.');
        $this->broadcastTicketUpdate($suggestion);

        return response()->json([
            'message' => $message->load(['sender:id,first_name,last_name,role', 'departments:id,name,code']),
            'published_as_knowledge' => $publishAsKnowledge,
        ], 201);
    }

    public function updateMessage(Request $request, Suggestion $suggestion, SuggestionMessage $message): JsonResponse
    {
        $this->ensureSuggestionAccess($request, $suggestion);
        $this->ensureManagementMessage($suggestion, $message);
        $data = $request->validate(['body' => ['required', 'string', 'max:12000']]);
        if (trim(strip_tags($data['body'])) === '') {
            throw ValidationException::withMessages(['body' => 'Respons tidak boleh kosong.']);
        }

        DB::transaction(function () use ($data, $message): void {
            $message->update(['body' => $data['body']]);
            DB::table('knowledge_articles')
                ->where('suggestion_message_id', $message->id)
                ->update(['answer' => $data['body'], 'updated_at' => now()]);
        });
        $this->broadcastTicketUpdate($suggestion);

        return response()->json([
            'message' => $message->fresh()->load(['sender:id,first_name,last_name,role', 'departments:id,name,code']),
        ]);
    }

    public function destroyMessage(Request $request, Suggestion $suggestion, SuggestionMessage $message): JsonResponse
    {
        $this->ensureSuggestionAccess($request, $suggestion);
        $this->ensureManagementMessage($suggestion, $message);

        DB::transaction(function () use ($message): void {
            DB::table('knowledge_articles')->where('suggestion_message_id', $message->id)->delete();
            $message->delete();
        });
        $this->broadcastTicketUpdate($suggestion);

        return response()->json(['message' => 'Respons berhasil dihapus.']);
    }

    public function updateWorkflow(Request $request, Suggestion $suggestion): JsonResponse
    {
        $this->ensureSuggestionAccess($request, $suggestion);
        $data = $request->validate(['status' => ['required', Rule::in(['Baru', 'Diproses', 'Menunggu karyawan', 'Selesai'])], 'priority' => ['required', Rule::in(['Rendah', 'Sedang', 'Tinggi'])], 'assignee_id' => ['nullable', 'uuid', 'exists:users,id'], 'note' => ['nullable', 'string', 'max:1000']]);
        $due = now()->addDays(['Tinggi' => 1, 'Sedang' => 3, 'Rendah' => 7][$data['priority']]);
        DB::transaction(function () use ($request, $suggestion, $data, $due): void {
            $before = $suggestion->status;
            $suggestion->update(['status' => $data['status'], 'priority' => $data['priority'], 'sla_due_at' => $due, 'closed_at' => $data['status'] === 'Selesai' ? now() : null]);
            DB::table('suggestion_status_histories')->insert(['id' => (string) Str::uuid7(), 'suggestion_id' => $suggestion->id, 'changed_by' => $request->user()->id, 'from_status' => $before, 'to_status' => $data['status'], 'note' => $data['note'] ?? null, 'created_at' => now(), 'updated_at' => now()]);
            if (! empty($data['assignee_id'])) DB::table('suggestion_assignments')->updateOrInsert(['suggestion_id' => $suggestion->id, 'assignee_id' => $data['assignee_id']], ['id' => (string) Str::uuid7(), 'assigned_by' => $request->user()->id, 'assigned_at' => now(), 'is_active' => true, 'updated_at' => now(), 'created_at' => now()]);
        });
        $this->notifyOwner($suggestion, 'Status tiket diperbarui', "Status tiket menjadi {$data['status']}.");
        $this->broadcastTicketUpdate($suggestion);
        return response()->json(['suggestion' => $suggestion->fresh()]);
    }

    public function routeSuggestion(Request $request, Suggestion $suggestion): JsonResponse
    {
        abort_unless($request->user()->hasRole('super_admin'), 403);
        $data = $request->validate(['category_id' => ['required', 'uuid', 'exists:suggestion_categories,id']]);
        $category = SuggestionCategory::query()->findOrFail($data['category_id']);
        abort_if(strcasecmp($category->name, 'Lainnya') === 0, 422, 'Pilih kategori tujuan selain Lainnya.');

        $suggestion->update(['category_id' => $category->id, 'status' => 'Diproses']);

        return response()->json(['suggestion' => $suggestion->fresh()->load('category:id,name')]);
    }

    private function notifyOwner(Suggestion $suggestion, string $title, string $body): void
    {
        if ($suggestion->created_by) DB::table('notifications')->insert(['id' => (string) Str::uuid7(), 'user_id' => $suggestion->created_by, 'suggestion_id' => $suggestion->id, 'type' => 'ticket', 'title' => $title, 'body' => $body, 'created_at' => now(), 'updated_at' => now()]);
    }

    private function broadcastTicketUpdate(Suggestion $suggestion): void
    {
        if ($suggestion->created_by) event(new EmployeeTicketUpdated($suggestion->created_by));
    }

    private function ensureSuggestionAccess(Request $request, Suggestion $suggestion): void
    {
        if ($request->user()->hasRole('super_admin')) return;

        abort_unless($request->user()->handledCategories()->whereKey($suggestion->category_id)->exists(), 403);
    }

    private function ensureCategoryAccess(Request $request, string $categoryId): void
    {
        if ($request->user()->hasRole('super_admin')) return;

        abort_unless($request->user()->handledCategories()->whereKey($categoryId)->exists(), 403);
    }

    private function validatedKnowledgeArticle(Request $request): array
    {
        $data = $request->validate([
            'category_id' => ['required', 'uuid', 'exists:suggestion_categories,id'],
            'title' => ['nullable', 'string', 'max:255'],
            'question' => ['required', 'string', 'max:12000'],
            'answer' => ['required', 'string', 'max:12000'],
            'department_ids' => ['nullable', 'array'],
            'department_ids.*' => ['uuid', Rule::exists('departments', 'id')->where('is_active', true)],
        ]);
        if (trim(strip_tags($data['question'])) === '' || trim(strip_tags($data['answer'])) === '') {
            throw ValidationException::withMessages(['question' => 'Pertanyaan dan jawaban tidak boleh kosong.']);
        }

        return $data;
    }

    private function syncKnowledgeArticleDepartments(string $articleId, array $departmentIds): void
    {
        DB::table('knowledge_article_departments')
            ->where('knowledge_article_id', $articleId)
            ->delete();

        $assignments = collect($departmentIds)
            ->unique()
            ->map(fn (string $departmentId) => [
                'knowledge_article_id' => $articleId,
                'department_id' => $departmentId,
            ])
            ->all();

        if ($assignments !== []) {
            DB::table('knowledge_article_departments')->insert($assignments);
        }
    }

    private function ensureManagementMessage(Suggestion $suggestion, SuggestionMessage $message): void
    {
        abort_unless(
            $message->suggestion_id === $suggestion->id && $message->sender_type === 'management',
            404,
        );
    }

    public function categories(Request $request): JsonResponse
    {
        $categories = SuggestionCategory::query()
            ->when(
                ! $request->user()->hasRole('super_admin'),
                fn ($query) => $query->whereIn('id', $request->user()->handledCategories()->select('suggestion_categories.id')),
            )
            ->orderByDesc('is_active')
            ->orderBy('name')
            ->get();

        return response()->json(['categories' => $categories]);
    }

    public function storeCategory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', 'unique:suggestion_categories,name'],
            'description' => ['nullable', 'string', 'max:500'],
        ]);

        return response()->json(['category' => SuggestionCategory::create([...$data, 'is_active' => true])], 201);
    }

    public function updateCategory(Request $request, SuggestionCategory $category): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('suggestion_categories', 'name')->ignore($category->id)],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['required', 'boolean'],
        ]);
        $category->update($data);

        return response()->json(['category' => $category->fresh()]);
    }

    public function destroyCategory(SuggestionCategory $category): JsonResponse
    {
        abort_if(
            Suggestion::query()->where('category_id', $category->id)->exists(),
            422,
            'Kategori tidak dapat dihapus karena sudah digunakan oleh tiket.'
        );

        $category->delete();

        return response()->json(['message' => 'Kategori berhasil dihapus.']);
    }

    public function managementUsers(): JsonResponse
    {
        return response()->json([
            'users' => User::query()->with(['roles:id,name,description', 'handledCategories:id,name'])->orderBy('first_name')->orderBy('last_name')->get(['id', 'first_name', 'last_name', 'username', 'email', 'role', 'is_active', 'created_at']),
            'roles' => Role::query()->whereNotIn('name', ['employee', 'management'])->orderBy('name')->get(['id', 'name', 'description']),
            'categories' => SuggestionCategory::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function storeManagementUser(Request $request): JsonResponse
    {
        $data = $request->validate([
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'username' => ['required', 'string', 'max:60', 'alpha_dash'],
            'email' => ['required', 'email', 'max:255'],
            'password' => ['nullable', 'string', 'min:12', 'confirmed'],
            'accesses' => ['required', 'array', 'min:1'],
            'accesses.*' => [Rule::in(['employee', 'management'])],
            'role_id' => ['nullable', 'uuid', Rule::exists('roles', 'id')->whereNotIn('name', self::SYSTEM_ROLE_NAMES)],
            'category_ids' => ['nullable', 'array'],
            'category_ids.*' => ['uuid', 'exists:suggestion_categories,id'],
        ]);

        $userByEmail = User::query()->where('email', $data['email'])->first();
        $userByUsername = User::query()->where('username', $data['username'])->first();
        abort_if($userByEmail && $userByUsername && $userByEmail->id !== $userByUsername->id, 422, 'Email dan username sudah digunakan oleh akun yang berbeda.');

        $user = $userByEmail ?? $userByUsername;
        if ($user) {
            abort_if($user->email !== $data['email'] || $user->username !== $data['username'], 422, 'Gunakan email dan username dari akun karyawan yang sudah terdaftar.');
        } else {
            abort_if(empty($data['password']), 422, 'Password wajib diisi untuk akun baru.');
            $user = User::create([
                ...$data,
                'role' => 'employee',
                'is_active' => true,
                'email_verified_at' => now(),
            ]);
        }

        $isManagement = in_array('management', $data['accesses'], true);
        $isEmployee = in_array('employee', $data['accesses'], true);
        $user->update(['role' => $isManagement && $isEmployee ? 'both' : ($isManagement ? 'management' : 'employee')]);
        $roles = $isEmployee ? ['employee'] : [];
        if ($isManagement) $roles[] = 'management';
        if ($isManagement && ! empty($data['role_id'])) $roles[] = $this->customRoleName($data['role_id']);
        $user->syncRoles(array_filter($roles));
        $user->handledCategories()->sync(
            SuggestionCategory::query()
                ->whereIn('id', $isManagement ? ($data['category_ids'] ?? []) : [])
                ->whereRaw('LOWER(name) <> ?', ['lainnya'])
                ->pluck('id')
        );

        return response()->json(['user' => $user->load(['roles:id,name,description', 'handledCategories:id,name'])], $user->wasRecentlyCreated ? 201 : 200);
    }

    public function updateUserAccess(Request $request, User $user): JsonResponse
    {
        abort_if($user->id === $request->user()->id, 422, 'Peran akun Super Admin yang sedang digunakan tidak dapat diubah.');
        abort_if($user->role === 'super_admin', 422, 'Peran Super Admin hanya dapat diatur melalui database.');

        $data = $request->validate([
            'accesses' => ['required', 'array', 'min:1'],
            'accesses.*' => [Rule::in(['employee', 'management'])],
            'is_active' => ['required', 'boolean'],
            'role_id' => ['nullable', 'uuid', Rule::exists('roles', 'id')->whereNotIn('name', self::SYSTEM_ROLE_NAMES)],
            'category_ids' => ['nullable', 'array'],
            'category_ids.*' => ['uuid', 'exists:suggestion_categories,id'],
        ]);
        $isManagement = in_array('management', $data['accesses'], true);
        $isEmployee = in_array('employee', $data['accesses'], true);
        $user->update(['role' => $isManagement && $isEmployee ? 'both' : ($isManagement ? 'management' : 'employee'), 'is_active' => $data['is_active']]);
        $roles = $isEmployee ? ['employee'] : [];
        if ($isManagement) $roles[] = 'management';
        if ($isManagement && ! empty($data['role_id'])) $roles[] = $this->customRoleName($data['role_id']);
        $user->syncRoles(array_filter($roles));
        $user->handledCategories()->sync(
            $isManagement
                ? SuggestionCategory::query()
                    ->whereIn('id', $data['category_ids'] ?? [])
                    ->whereRaw('LOWER(name) <> ?', ['lainnya'])
                    ->pluck('id')
                : []
        );

        return response()->json(['user' => $user->fresh()->load(['roles:id,name,description', 'handledCategories:id,name'])]);
    }

    private function customRoleName(string $roleId): string
    {
        return Role::query()
            ->whereKey($roleId)
            ->whereNotIn('name', self::SYSTEM_ROLE_NAMES)
            ->valueOrFail('name');
    }
}
