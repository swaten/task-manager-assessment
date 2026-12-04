<?php

namespace App\Http\Requests\Task;

/**
 * PUT/PATCH share the same rules; every field is optional ("sometimes")
 * but must be valid when present.
 */
class UpdateTaskRequest extends StoreTaskRequest
{
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['title'] = ['sometimes', 'required', 'string', 'min:3', 'max:255'];

        return $rules;
    }

    protected function prepareForValidation(): void
    {
        // Only normalise keys the client actually sent (partial updates).
        $data = [];
        if ($this->has('title') && is_string($this->title)) {
            $data['title'] = trim($this->title);
        }
        foreach (['description', 'due_date', 'user_id'] as $key) {
            if ($this->has($key) && $this->input($key) === '') {
                $data[$key] = null;
            }
        }
        $this->merge($data);
    }
}
