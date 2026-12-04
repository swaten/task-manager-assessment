<?php

namespace App\Queries;

use App\Enums\TaskStatus;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

/**
 * Admin "users with task counts per status" (docs/DATABASE.md, query Q3).
 *
 * Tuning note — first version was a single
 *     users JOIN roles LEFT JOIN tasks GROUP BY u.id ... ORDER BY u.name LIMIT 15
 * which aggregates EVERY task row before paginating (21 ms on 50k tasks in the benchmark).
 * Now it's two cheap queries (~2.8 ms total, ~8x faster, and it stays flat as tasks grow):
 *
 *   1) page of users           SELECT u.id, u.name, u.email, u.created_at, r.name AS role
 *                              FROM users u JOIN roles r ON r.id = u.role_id
 *                              [WHERE u.name LIKE ? OR u.email LIKE ?]
 *                              ORDER BY u.name, u.id LIMIT 15 OFFSET ?
 *
 *   2) counts for that page    SELECT user_id, status, COUNT(*) AS total
 *                              FROM tasks WHERE user_id IN (?, ?, ...)
 *                              GROUP BY user_id, status
 *      -> served entirely from tasks_user_status_created_idx (user_id, status, ...):
 *         MySQL EXPLAIN shows "Using index" (covering, no row lookups).
 */
class UserTaskCountsQuery
{
    public function paginate(?string $search = null, int $perPage = 15): LengthAwarePaginator
    {
        $users = DB::table('users as u')
            ->join('roles as r', 'r.id', '=', 'u.role_id')
            ->when($search, function ($q, string $term) {
                $like = '%'.addcslashes($term, '%_\\').'%';
                $q->where(fn ($w) => $w->where('u.name', 'like', $like)->orWhere('u.email', 'like', $like));
            })
            ->orderBy('u.name')
            ->orderBy('u.id')
            ->select('u.id', 'u.name', 'u.email', 'u.created_at', 'r.name as role')
            ->paginate($perPage)
            ->withQueryString();

        $ids = collect($users->items())->pluck('id')->all();

        // [user_id => [status => count]]
        $counts = [];
        if ($ids) {
            DB::table('tasks')
                ->whereIn('user_id', $ids)
                ->groupBy('user_id', 'status')
                ->select('user_id', 'status', DB::raw('COUNT(*) AS total'))
                ->get()
                ->each(function ($row) use (&$counts) {
                    $counts[(int) $row->user_id][$row->status] = (int) $row->total;
                });
        }

        return $users->through(function ($row) use ($counts) {
            $byStatus = collect(TaskStatus::values())
                ->mapWithKeys(fn (string $s) => [$s => $counts[(int) $row->id][$s] ?? 0])
                ->all();

            return [
                'id' => (int) $row->id,
                'name' => $row->name,
                'email' => $row->email,
                'role' => $row->role,
                'created_at' => $row->created_at,
                'task_counts' => ['total' => array_sum($byStatus)] + $byStatus,
            ];
        });
    }
}
