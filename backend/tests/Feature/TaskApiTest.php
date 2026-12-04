<?php

namespace Tests\Feature;

use App\Enums\TaskStatus;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaskApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_create_a_task(): void
    {
        $user = User::factory()->create();

        $this->actingAsToken($user)->postJson('/api/tasks', [
            'title' => '  Write the README  ',
            'description' => 'Setup steps',
            'priority' => 'high',
            'due_date' => '2030-01-15',
        ])
            ->assertCreated()
            ->assertJsonPath('title', 'Write the README')
            ->assertJsonPath('status', 'todo')
            ->assertJsonPath('priority', 'high')
            ->assertJsonPath('due_date', '2030-01-15')
            ->assertJsonPath('user_id', $user->id);

        $this->assertDatabaseHas('tasks', ['title' => 'Write the README', 'user_id' => $user->id]);
    }

    public function test_create_validates_fields(): void
    {
        $this->actingAsToken(User::factory()->create())->postJson('/api/tasks', [
            'title' => 'x',
            'status' => 'blocked',
            'priority' => 'urgent',
            'due_date' => '15/01/2030',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title', 'status', 'priority', 'due_date']);
    }

    public function test_list_is_paginated_and_filterable_by_status(): void
    {
        $user = User::factory()->create();
        Task::factory()->count(12)->for($user, 'owner')->status(TaskStatus::Todo)->create();
        Task::factory()->count(3)->for($user, 'owner')->status(TaskStatus::Done)->create();

        $this->actingAsToken($user)->getJson('/api/tasks?per_page=5')
            ->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('meta.total', 15)
            ->assertJsonPath('meta.last_page', 3);

        $this->getJson('/api/tasks?status=done')
            ->assertOk()
            ->assertJsonPath('meta.total', 3);

        $this->getJson('/api/tasks?status=bogus')->assertUnprocessable();
    }

    public function test_user_can_update_status_and_delete_own_task(): void
    {
        $user = User::factory()->create();
        $task = Task::factory()->for($user, 'owner')->status(TaskStatus::Todo)->create();

        $this->actingAsToken($user)->patchJson("/api/tasks/{$task->id}/status", ['status' => 'in-progress'])
            ->assertOk()
            ->assertJsonPath('status', 'in-progress');

        $this->patchJson("/api/tasks/{$task->id}", ['title' => 'Renamed task'])
            ->assertOk()
            ->assertJsonPath('title', 'Renamed task')
            ->assertJsonPath('status', 'in-progress');

        $this->deleteJson("/api/tasks/{$task->id}")->assertNoContent();
        $this->assertDatabaseMissing('tasks', ['id' => $task->id]);

        $this->getJson("/api/tasks/{$task->id}")->assertNotFound();
    }

    public function test_summary_counts_only_visible_tasks(): void
    {
        $user = User::factory()->create();
        Task::factory()->count(2)->for($user, 'owner')->status(TaskStatus::Done)->create();
        Task::factory()->for($user, 'owner')->overdue()->create();
        Task::factory()->count(5)->create(); // someone else's

        $this->actingAsToken($user)->getJson('/api/tasks/summary')
            ->assertOk()
            ->assertJsonPath('total', 3)
            ->assertJsonPath('by_status.done', 2)
            ->assertJsonPath('overdue', 1);
    }

    public function test_ai_parse_falls_back_to_rules_without_api_key(): void
    {
        config(['services.ai.api_key' => null]);

        $response = $this->actingAsToken(User::factory()->create())
            ->postJson('/api/ai/parse-task', ['text' => 'Urgent: call the vendor about the invoice tomorrow'])
            ->assertOk()
            ->assertJsonPath('source', 'rules')
            ->assertJsonPath('task.priority', 'high')
            ->assertJsonPath('task.due_date', today()->addDay()->toDateString());

        $this->assertNotEmpty($response->json('task.title'));
    }
}
