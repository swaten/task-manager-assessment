<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthorizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_only_sees_own_tasks(): void
    {
        $alice = User::factory()->create();
        $bob = User::factory()->create();
        Task::factory()->count(3)->for($alice, 'owner')->create();
        Task::factory()->count(4)->for($bob, 'owner')->create();

        $this->actingAsToken($alice)->getJson('/api/tasks')
            ->assertOk()
            ->assertJsonPath('meta.total', 3);

        // user_id filter is admin-only and must not leak other users' tasks
        $this->getJson("/api/tasks?user_id={$bob->id}")
            ->assertOk()
            ->assertJsonPath('meta.total', 3);
    }

    public function test_user_gets_403_on_someone_elses_task(): void
    {
        $alice = User::factory()->create();
        $bobsTask = Task::factory()->create();

        $this->actingAsToken($alice);
        $this->getJson("/api/tasks/{$bobsTask->id}")->assertForbidden();
        $this->patchJson("/api/tasks/{$bobsTask->id}", ['title' => 'Hijacked'])->assertForbidden();
        $this->patchJson("/api/tasks/{$bobsTask->id}/status", ['status' => 'done'])->assertForbidden();
        $this->deleteJson("/api/tasks/{$bobsTask->id}")->assertForbidden();

        $this->assertDatabaseHas('tasks', ['id' => $bobsTask->id, 'title' => $bobsTask->title]);
    }

    public function test_user_cannot_assign_task_to_another_user(): void
    {
        $alice = User::factory()->create();
        $bob = User::factory()->create();

        $this->actingAsToken($alice)
            ->postJson('/api/tasks', ['title' => 'Sneaky task', 'user_id' => $bob->id])
            ->assertForbidden();
    }

    public function test_admin_sees_all_tasks_with_owner_and_can_filter_by_user(): void
    {
        $admin = User::factory()->admin()->create();
        $bob = User::factory()->create();
        Task::factory()->count(2)->for($admin, 'owner')->create();
        Task::factory()->count(3)->for($bob, 'owner')->create();

        $this->actingAsToken($admin)->getJson('/api/tasks')
            ->assertOk()
            ->assertJsonPath('meta.total', 5)
            ->assertJsonStructure(['data' => [['owner' => ['id', 'name', 'email']]]]);

        $this->getJson("/api/tasks?user_id={$bob->id}")
            ->assertJsonPath('meta.total', 3);
    }

    public function test_admin_can_manage_others_tasks_and_actions_are_audited(): void
    {
        $admin = User::factory()->admin()->create();
        $bob = User::factory()->create();
        $task = Task::factory()->for($bob, 'owner')->create(['title' => 'Original']);

        $this->actingAsToken($admin)
            ->patchJson("/api/tasks/{$task->id}", ['title' => 'Edited by admin'])
            ->assertOk();

        $this->postJson('/api/tasks', ['title' => 'Assigned to Bob', 'user_id' => $bob->id])
            ->assertCreated()
            ->assertJsonPath('user_id', $bob->id);

        $this->deleteJson("/api/tasks/{$task->id}")->assertNoContent();

        $this->assertEqualsCanonicalizing(
            ['task.updated', 'task.created', 'task.deleted'],
            AuditLog::pluck('action')->all()
        );
    }

    public function test_admin_endpoints_are_forbidden_for_users(): void
    {
        $user = User::factory()->create();

        $this->actingAsToken($user);
        $this->getJson('/api/admin/users')->assertForbidden();
        $this->getJson('/api/admin/audit-logs')->assertForbidden();
        $this->patchJson("/api/admin/users/{$user->id}/role", ['role' => 'admin'])->assertForbidden();
    }

    public function test_admin_can_list_users_with_counts_and_change_roles(): void
    {
        $admin = User::factory()->admin()->create(['name' => 'Aaron Admin']);
        $bob = User::factory()->create(['name' => 'Bob']);
        Task::factory()->count(2)->for($bob, 'owner')->create(['status' => 'done']);

        $this->actingAsToken($admin)->getJson('/api/admin/users')
            ->assertOk()
            ->assertJsonPath('total', 2)
            ->assertJsonPath('data.1.name', 'Bob')
            ->assertJsonPath('data.1.task_counts.done', 2);

        $this->patchJson("/api/admin/users/{$bob->id}/role", ['role' => 'admin'])
            ->assertOk()
            ->assertJsonPath('role', 'admin');

        // cannot demote yourself
        $this->patchJson("/api/admin/users/{$admin->id}/role", ['role' => 'user'])
            ->assertUnprocessable();

        $this->assertDatabaseHas('audit_logs', ['action' => 'user.role_changed', 'target_id' => $bob->id]);
    }
}
