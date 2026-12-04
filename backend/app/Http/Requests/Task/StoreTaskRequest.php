<?php

namespace App\Http\Requests\Task;

use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // any authenticated user may create tasks (auth:sanctum guards the route)
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'title' => is_string($this->title) ? trim($this->title) : $this->title,
            'description' => is_string($this->description) && trim($this->description) === '' ? null : $this->description,
            'due_date' => $this->due_date === '' ? null : $this->due_date,
            'user_id' => $this->user_id === '' ? null : $this->user_id,
        ]);
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'min:3', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'status' => ['sometimes', Rule::enum(TaskStatus::class)],
            'priority' => ['sometimes', Rule::enum(TaskPriority::class)],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
            // Only admins may assign a task to someone else; ignored for regular users (see controller).
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'status' => 'Status must be one of: '.implode(', ', TaskStatus::values()).'.',
            'priority' => 'Priority must be one of: '.implode(', ', TaskPriority::values()).'.',
            'due_date.date_format' => 'Due date must be a valid date in YYYY-MM-DD format.',
        ];
    }
}
