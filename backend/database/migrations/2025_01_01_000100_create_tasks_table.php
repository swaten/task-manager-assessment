<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')                   // owner
                ->constrained('users')
                ->cascadeOnDelete();
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->enum('status', ['todo', 'in-progress', 'done'])->default('todo');
            $table->enum('priority', ['low', 'medium', 'high'])->default('medium');
            $table->date('due_date')->nullable();
            $table->timestamps();

            // Index design (see docs/DATABASE.md for EXPLAIN output):
            // 1) "my tasks [by status], newest first" — the hottest query for regular users.
            //    Leading user_id also serves the FK, so no separate user_id index is needed.
            $table->index(['user_id', 'status', 'created_at'], 'tasks_user_status_created_idx');
            // 2) admin "all tasks [by status], newest first".
            $table->index(['status', 'created_at'], 'tasks_status_created_idx');
            // 3) due-date sorting / overdue counts.
            $table->index('due_date', 'tasks_due_date_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tasks');
    }
};
