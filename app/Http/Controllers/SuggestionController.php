<?php

namespace App\Http\Controllers;

use App\Events\NewManagementTicket;
use App\Http\Requests\ClaimAnonymousSuggestionRequest;
use App\Http\Requests\StoreSuggestionRequest;
use App\Models\Suggestion;
use App\Models\SuggestionAttachment;
use App\Models\SuggestionCategory;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class SuggestionController extends Controller
{
    public function categories(): JsonResponse
    {
        return response()->json([
            'categories' => SuggestionCategory::query()
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name']),
        ]);
    }

    public function knowledge(Request $request): JsonResponse
    {
        $data = $request->validate(['category_id' => ['nullable', 'uuid'], 'q' => ['nullable', 'string', 'max:120']]);
        $departmentId = $request->user()->department_id;
        $searchTerms = collect(preg_split('/\s+/', trim((string) ($data['q'] ?? ''))))
            ->filter()
            ->unique()
            ->values();
        $searchOperator = DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';

        if ($searchTerms->isNotEmpty()) {
            $keyword = mb_strtolower($searchTerms->implode(' '));
            $now = now();

            DB::table('knowledge_search_keywords')->insertOrIgnore([
                'id' => (string) Str::uuid7(),
                'keyword' => $keyword,
                'search_count' => 0,
                'last_searched_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('knowledge_search_keywords')
                ->where('keyword', $keyword)
                ->update([
                    'search_count' => DB::raw('search_count + 1'),
                    'last_searched_at' => $now,
                    'updated_at' => $now,
                ]);
        }

        $articles = DB::table('knowledge_articles')
            ->where(function ($query) use ($departmentId): void {
                $query->whereNotExists(function ($assignments): void {
                    $assignments->selectRaw('1')
                        ->from('knowledge_article_departments as assignments')
                        ->whereColumn('assignments.knowledge_article_id', 'knowledge_articles.id');
                });

                if ($departmentId) {
                    $query->orWhereExists(function ($assignments) use ($departmentId): void {
                        $assignments->selectRaw('1')
                            ->from('knowledge_article_departments as assignments')
                            ->whereColumn('assignments.knowledge_article_id', 'knowledge_articles.id')
                            ->where('assignments.department_id', $departmentId);
                    });
                }
            })
            ->when($data['category_id'] ?? null, fn ($query, $categoryId) => $query->where('category_id', $categoryId))
            ->when($searchTerms->isNotEmpty(), function ($query) use ($searchTerms, $searchOperator): void {
                $query->where(function ($nested) use ($searchTerms, $searchOperator): void {
                    foreach ($searchTerms as $index => $term) {
                        $method = $index === 0 ? 'where' : 'orWhere';
                        $nested->{$method}('title', $searchOperator, "%{$term}%");
                    }
                });
            })
            ->orderByDesc('created_at')->limit(10)->get(['id', 'title', 'question', 'answer']);

        $departmentsByArticle = DB::table('knowledge_article_departments as assignments')
            ->join('departments', 'departments.id', '=', 'assignments.department_id')
            ->whereIn('assignments.knowledge_article_id', $articles->pluck('id'))
            ->orderBy('departments.name')
            ->get(['assignments.knowledge_article_id', 'departments.id', 'departments.name'])
            ->groupBy('knowledge_article_id');

        $articles->each(function (object $article) use ($departmentsByArticle): void {
            $article->departments = ($departmentsByArticle->get($article->id) ?? collect())
                ->map(fn (object $department) => [
                    'id' => $department->id,
                    'name' => $department->name,
                ])
                ->values();
        });

        return response()->json(['articles' => $articles]);
    }

    public function index(Request $request): JsonResponse
    {
        $suggestions = Suggestion::query()
            ->with(['category:id,name', 'attachments:id,suggestion_id,original_name,mime_type,size,url_system', 'messages.sender:id,first_name,last_name,role', 'messages.departments:id,name,code'])
            ->where('created_by', $request->user()->id)
            ->latest('submitted_at')
            ->get();

        return response()->json(['suggestions' => $suggestions]);
    }

    public function store(StoreSuggestionRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        [$suggestion, $wasCreated] = DB::transaction(function () use ($data, $request, $user): array {
            $isAnonymous = (bool) $data['is_anonymous'];
            $suggestion = Suggestion::query()->firstOrCreate([
                'created_by' => $user->id,
                'client_request_id' => $data['client_request_id'],
            ], [
                'ticket_number' => $this->ticketNumber(),
                'category_id' => $data['category_id'],
                'submitted_by' => $isAnonymous ? null : $user->id,
                'created_by' => $user->id,
                'department_id' => $user->department_id,
                'title' => $data['title'],
                'details' => $data['details'],
                'is_anonymous' => $isAnonymous,
                'tracking_token' => Str::random(48),
                'status' => 'Baru',
                'submitted_at' => now(),
            ]);

            if (! $suggestion->wasRecentlyCreated) {
                return [$suggestion->load(['category:id,name', 'attachments:id,suggestion_id,original_name,mime_type,size,url_system', 'messages.sender:id,first_name,last_name,role']), false];
            }

            DB::table('suggestion_status_histories')->insert([
                'id' => (string) Str::uuid7(),
                'suggestion_id' => $suggestion->id,
                'changed_by' => $isAnonymous ? null : $user->id,
                'from_status' => null,
                'to_status' => 'Baru',
                'note' => 'Tiket dibuat.',
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            if ($request->hasFile('attachment')) {
                $file = $request->file('attachment');
                $originalName = $file->getClientOriginalName();
                $mimeType = $file->getMimeType() ?? 'application/octet-stream';
                $size = $file->getSize();
                $extension = $file->getClientOriginalExtension();
                $filename = (string) Str::uuid7().($extension ? ".{$extension}" : '');
                $directory = storage_path('app/private/suggestion-attachments');
                $location = "suggestion-attachments/{$filename}";

                File::ensureDirectoryExists($directory);
                $file->move($directory, $filename);

                $attachment = SuggestionAttachment::create([
                    'suggestion_id' => $suggestion->id,
                    'created_by' => $isAnonymous ? null : $user->id,
                    'original_name' => $originalName,
                    'location' => $location,
                    'url_system' => null,
                    'mime_type' => $mimeType,
                    'size' => $size,
                ]);
                $attachment->update(['url_system' => "/suggestions/attachments/{$attachment->id}/open"]);
            }

            return [$suggestion->load(['category:id,name', 'attachments:id,suggestion_id,original_name,mime_type,size,url_system', 'messages.sender:id,first_name,last_name,role']), true];
        });

        if ($wasCreated) {
            $recipientIds = $this->notifyManagementOfNewTicket($suggestion);

            try {
                event(new NewManagementTicket($recipientIds));
            } catch (\Throwable $exception) {
                Log::warning('Notifikasi realtime tiket baru gagal dikirim.', [
                    'suggestion_id' => $suggestion->id,
                    'exception' => $exception->getMessage(),
                ]);
            }
        }

        return response()->json([
            'message' => 'Suara berhasil disimpan sebagai tiket.',
            'suggestion' => $suggestion,
            'tracking_token' => $suggestion->tracking_token,
        ], 201);
    }

    public function claimAnonymous(ClaimAnonymousSuggestionRequest $request): JsonResponse
    {
        $data = $request->validated();
        $suggestion = Suggestion::query()
            ->where('ticket_number', $data['ticket_number'])
            ->where('is_anonymous', true)
            ->whereNull('created_by')
            ->first();

        if (! $suggestion || ! hash_equals($suggestion->tracking_token ?? '', $data['tracking_token'])) {
            return response()->json(['message' => 'Nomor tiket atau token pelacakan tidak valid.'], 422);
        }

        $suggestion->update(['created_by' => $request->user()->id]);

        return response()->json([
            'message' => 'Tiket anonim berhasil dihubungkan ke riwayat akun Anda.',
            'suggestion' => $suggestion->load(['category:id,name', 'attachments:id,suggestion_id,original_name,mime_type,size,url_system', 'messages.sender:id,first_name,last_name,role']),
        ]);
    }

    public function openAttachment(Request $request, SuggestionAttachment $attachment)
    {
        $attachment->load('suggestion');
        $user = $request->user();
        $isTicketOwner = $attachment->suggestion?->created_by === $user->id;
        $isSuperAdmin = $user->hasRole('super_admin');
        $handlesCategory = $user->hasRole('management')
            && $user->handledCategories()->whereKey($attachment->suggestion?->category_id)->exists();

        abort_unless($isTicketOwner || $isSuperAdmin || $handlesCategory, 403);
        $path = storage_path("app/private/{$attachment->location}");
        if (! File::exists($path) && str_starts_with($attachment->location, 'uploads/stores/')) $path = public_path($attachment->location);
        abort_unless(File::exists($path), 404);

        return response()->file($path, [
            'Content-Type' => $attachment->mime_type,
        ]);
    }

    private function ticketNumber(): string
    {
        do {
            $ticketNumber = 'SRN-'.now()->format('Ymd').'-'.Str::upper(Str::random(6));
        } while (Suggestion::query()->where('ticket_number', $ticketNumber)->exists());

        return $ticketNumber;
    }

    /** @return array<int, string> */
    private function notifyManagementOfNewTicket(Suggestion $suggestion): array
    {
        $recipientIds = User::query()
            ->where('is_active', true)
            ->where(function ($query) use ($suggestion): void {
                $query->whereHas('roles', fn ($roles) => $roles->where('name', 'super_admin'))
                    ->orWhere(function ($management) use ($suggestion): void {
                        $management->whereHas('roles', fn ($roles) => $roles->where('name', 'management'))
                            ->whereHas('handledCategories', fn ($categories) => $categories->whereKey($suggestion->category_id));
                    });
            })
            ->pluck('id');

        if ($recipientIds->isEmpty()) {
            return [];
        }

        $now = now();
        DB::table('notifications')->insert($recipientIds->map(fn (string $userId) => [
            'id' => (string) Str::uuid7(),
            'user_id' => $userId,
            'suggestion_id' => $suggestion->id,
            'type' => 'new_ticket',
            'title' => 'Tiket baru masuk',
            'body' => "{$suggestion->ticket_number}: {$suggestion->title}",
            'created_at' => $now,
            'updated_at' => $now,
        ])->all());

        return $recipientIds->all();
    }
}
