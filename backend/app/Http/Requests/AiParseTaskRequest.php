<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AiParseTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'text' => ['required', 'string', 'min:5', 'max:1000'],
        ];
    }
}
