<?php

namespace App\Http\Controllers\Api;

use App\Enums\TaskStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Task\ListTasksRequest;
use App\Http\Requests\Task\StoreTaskRequest;
use App\Http\Requests\Task\UpdateTaskRequest;
use App\Http\Requests\Task\UpdateTaskStatusRequest;
use App\Http\Resources\TaskResource;
use App\Models\Task;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class TaskController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * GET /api/tasks?status=&priority=&search=&user_id=&overdue=&sort=&direction=&page=&per_page=
     * Users get their own tasks; admins get all tasks with owner info.
     */
    public function index(ListTasksRequest $request): AnonymousResourceCollection
    {
        $user = $request->user();
        $filters = $request->validated();

        $query = Task::query()
            ->visibleTo($user)
            ->when($user->isAdmin(), fn (Builder $q) => $q->with([
                // owner columns only; skip the User->role default eager load here
                'owner' => fn ($o) => $o->without('role')->select('id', 'name', 'email'),
            ]))
            ->when($filters['status'] ?? null, fn (Builder $q, string $s) => $q->where('status', $s))
            ->when($filters['priority'] ?? null, fn (Builder $q, string $p) => $q->where('priority', $p))
            ->when($user->isAdmin() && ! empty($filters['user_id']), fn (Builder $q) => $q->where('user_id', (int) $filters['user_id']))
            ->when(! empty($filters['overdue']), fn (Builder $q) => $q
                ->whereNotNull('due_date')
                ->where('due_date', '<', today()->toDateString())
                ->where('status', '!=', TaskStatus::Done->value))
            ->when($filters['search'] ?? null, function (Builder $q, string $term) {
                $like = '%'.addcslashes($term, '%_\\').'%';
                $q->where(fn (Builder $w) => $w->where('title', 'like', $like)->orWhere('description', 'like', $like));
            });

        $this->applySort($query, $filters['sort'] ?? 'created_at', $filters['direction'] ?? null);

        $tasks = $query->paginate((int) ($filters['per_page'] ?? 10))->withQueryString();

        return TaskResource::collection($tasks);
    }

    /** GET /api/tasks/summary — dashboard counters for the caller's visible scope. */
    public function summary(Request $request): JsonResponse
    {
        $user = $request->user();
        $base = Task::query()->visibleTo($user)->toBase();

        // One GROUP BY served by the (user_id, status, ...) / (status, ...) indexes.
        $byStatus = (clone $base)
            ->select('status', DB::raw('COUNT(*) AS total'))
            ->groupBy('status')
            ->pluck('total', 'status');

        $today = today()->toDateString();

        return response()->json([
            'total' => (int) $byStatus->sum(),
            'by_status' => collect(TaskStatus::values())
                ->mapWithKeys(fn (string $s) => [$s => (int) ($byStatus[$s] ?? 0)]),
            'overdue' => (clone $base)->whereNotNull('due_date')->where('due_date', '<', $today)
                ->where('status', '!=', TaskStatus::Done->value)->count(),
            'due_today' => (clone $base)->where('due_date', $today)
                ->where('status', '!=', TaskStatus::Done->value)->count(),
        ]);
    }

    /** POST /api/tasks */
    public function store(StoreTaskRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();
        $ownerId = $this->resolveOwner($user, $data['user_id'] ?? null, $user->id);
        unset($data['user_id']);

        $task = Task::create([...$data, 'user_id' => $ownerId]);

        $this->audit->logIfAdminActingOnOthers($user, $ownerId, 'task.created', $task, [
            'title' => $task->title,
            'owner_id' => $ownerId,
        ]);

        return (new TaskResource($this->withOwner($task, $user)))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /** GET /api/tasks/{task} */
    public function show(Request $request, Task $task): TaskResource
    {
        $this->authorize('view', $task);

        return new TaskResource($this->withOwner($task, $request->user()));
    }

    /** PUT/PATCH /api/tasks/{task} */
    public function update(UpdateTaskRequest $request, Task $task): TaskResource
    {
        $this->authorize('update', $task);

        $user = $request->user();
        $data = $request->validated();

        if (array_key_exists('user_id', $data)) {
            $data['user_id'] = $this->resolveOwner($user, $data['user_id'], $task->user_id);
        }

        $originalOwner = $task->user_id;
        $task->fill($data);
        $changes = $this->diff($task);
        $task->save();

        if ($changes) {
            $this->audit->logIfAdminActingOnOthers($user, $originalOwner, 'task.updated', $task, ['changes' => $changes]);
        }

        return new TaskResource($this->withOwner($task, $user));
    }

    /** PATCH /api/tasks/{task}/status — quick status change from the list view. */
    public function updateStatus(UpdateTaskStatusRequest $request, Task $task): TaskResource
    {
        $this->authorize('update', $task);

        $user = $request->user();
        $task->status = $request->validated('status');
        $changes = $this->diff($task);
        $task->save();

        if ($changes) {
            $this->audit->logIfAdminActingOnOthers($user, $task->user_id, 'task.status_changed', $task, ['changes' => $changes]);
        }

        return new TaskResource($this->withOwner($task, $user));
    }

    /** DELETE /api/tasks/{task} */
    public function destroy(Request $request, Task $task): Response
    {
        $this->authorize('delete', $task);

        $this->audit->logIfAdminActingOnOthers($request->user(), $task->user_id, 'task.deleted', $task, [
            'title' => $task->title,
            'owner_id' => $task->user_id,
        ]);

        $task->delete();

        return response()->noContent();
    }

    // ---------------------------------------------------------------------

    /**
     * A user may only own their own tasks. Asking to (re)assign to someone else
     * requires the "assign" ability (admins) — otherwise 403.
     */
    private function resolveOwner(User $actor, mixed $requestedOwnerId, int $currentOwnerId): int
    {
        if ($requestedOwnerId === null || (int) $requestedOwnerId === $currentOwnerId) {
            return $currentOwnerId;
        }

        $this->authorize('assign', Task::class);

        return (int) $requestedOwnerId;
    }

    private function applySort(Builder $query, string $sort, ?string $direction): void
    {
        $dir = $direction ?? ($sort === 'created_at' ? 'desc' : 'asc');

        match ($sort) {
            // semantic order, not alphabetical
            'priority' => $query->orderByRaw(
                "CASE priority WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END ".($dir === 'asc' ? 'ASC' : 'DESC')
            ),
            // tasks without a due date go last
            'due_date' => $query->orderByRaw('due_date IS NULL')->orderBy('due_date', $dir),
            default => $query->orderBy($sort, $dir),
        };

        $query->orderBy('id', $dir === 'asc' ? 'asc' : 'desc'); // stable pagination
    }

    private function withOwner(Task $task, User $user): Task
    {
        return $user->isAdmin()
            ? $task->load(['owner' => fn ($o) => $o->without('role')->select('id', 'name', 'email')])
            : $task;
    }

    /** @return array<string, array{from: mixed, to: mixed}> */
    private function diff(Task $task): array
    {
        $changes = [];
        foreach ($task->getDirty() as $field => $new) {
            $old = $task->getRawOriginal($field);
            if ((string) $old !== (string) $new) {
                $changes[$field] = ['from' => $old, 'to' => $new];
            }
        }

        return $changes;
    }
}
