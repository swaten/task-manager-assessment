<?php

namespace App\Policies;

use App\Models\Task;
use App\Models\User;

/**
 * Row-level authorization for tasks.
 *  - user : only their own tasks
 *  - admin: every task
 * Denied checks surface as HTTP 403 via $this->authorize() in the controller.
 */
class TaskPolicy
{
    public function viewAny(User $user): bool
    {
        return true; // list is always scoped with Task::visibleTo($user)
    }

    public function view(User $user, Task $task): bool
    {
        return $this->ownsOrAdmin($user, $task);
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function update(User $user, Task $task): bool
    {
        return $this->ownsOrAdmin($user, $task);
    }

    public function delete(User $user, Task $task): bool
    {
        return $this->ownsOrAdmin($user, $task);
    }

    /** Re-assigning a task to another user is an admin-only capability. */
    public function assign(User $user): bool
    {
        return $user->isAdmin();
    }

    private function ownsOrAdmin(User $user, Task $task): bool
    {
        return $user->isAdmin() || $task->user_id === $user->id;
    }
}
