<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\RoleName;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateUserRoleRequest;
use App\Http\Resources\UserResource;
use App\Models\Role;
use App\Models\User;
use App\Queries\UserTaskCountsQuery;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Admin-only (route middleware role:admin). */
class UserController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** GET /api/admin/users?search=&page=&per_page= — users with task counts per status. */
    public function index(Request $request, UserTaskCountsQuery $query): JsonResponse
    {
        $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return response()->json(
            $query->paginate($request->query('search'), (int) $request->query('per_page', 15))
        );
    }

    /** GET /api/admin/users/options — lightweight list for the "assign owner" dropdown. */
    public function options(): JsonResponse
    {
        return response()->json(
            User::query()->without('role')->orderBy('name')->get(['id', 'name', 'email'])
        );
    }

    /** PATCH /api/admin/users/{user}/role */
    public function updateRole(UpdateUserRoleRequest $request, User $user): JsonResponse|UserResource
    {
        $newRole = RoleName::from($request->validated('role'));

        // Guard rail: an admin can't demote themselves (prevents locking everyone out).
        if ($user->is($request->user()) && $newRole !== RoleName::Admin) {
            return response()->json([
                'message' => 'You cannot remove your own admin role.',
                'errors' => ['role' => ['You cannot remove your own admin role.']],
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $oldRole = $user->role?->name;
        if ($oldRole !== $newRole->value) {
            $user->forceFill(['role_id' => Role::idFor($newRole)])->save();
            $user->load('role');

            $this->audit->log($request->user(), 'user.role_changed', $user, [
                'from' => $oldRole,
                'to' => $newRole->value,
            ]);
        }

        return new UserResource($user);
    }
}
