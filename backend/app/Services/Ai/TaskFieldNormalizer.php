<?php

namespace App\Services\Ai;

use App\Enums\TaskPriority;
use App\Enums\TaskStatus;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Throwable;

/**
 * Never trust model output: coerce every field into something the Task validation accepts.
 */
class TaskFieldNormalizer
{
    /**
     * @param  array<string, mixed>  $raw
     * @return array{title:string, description:?string, priority:string, status:string, due_date:?string}
     */
    public function normalize(array $raw, string $originalText): array
    {
        $title = trim(strip_tags((string) ($raw['title'] ?? '')));
        if ($title === '') {
            $title = Str::limit(trim($originalText), 80, '');
        }

        $description = trim(strip_tags((string) ($raw['description'] ?? '')));

        $priority = strtolower((string) ($raw['priority'] ?? ''));
        $status = strtolower(str_replace(['_', ' '], '-', (string) ($raw['status'] ?? '')));

        return [
            'title' => Str::limit(rtrim($title, '.'), 255, ''),
            'description' => $description === '' ? null : Str::limit($description, 5000, ''),
            'priority' => in_array($priority, TaskPriority::values(), true) ? $priority : TaskPriority::Medium->value,
            'status' => in_array($status, TaskStatus::values(), true) ? $status : TaskStatus::Todo->value,
            'due_date' => $this->date($raw['due_date'] ?? null),
        ];
    }

    private function date(mixed $value): ?string
    {
        if (! is_string($value) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            return null;
        }

        try {
            $date = Carbon::createFromFormat('!Y-m-d', $value);

            return $date && $date->format('Y-m-d') === $value ? $value : null;
        } catch (Throwable) {
            return null;
        }
    }
}
