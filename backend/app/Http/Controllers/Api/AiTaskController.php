<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AiParseTaskRequest;
use App\Services\Ai\AiTaskParser;
use Illuminate\Http\JsonResponse;

class AiTaskController extends Controller
{
    /**
     * POST /api/ai/parse-task  { "text": "Call the vendor tomorrow about the invoice, urgent" }
     *
     * Returns a draft — nothing is persisted. The SPA pre-fills the task form with it,
     * the user reviews/edits, and saves through POST /api/tasks (same validation as manual entry).
     */
    public function parse(AiParseTaskRequest $request, AiTaskParser $parser): JsonResponse
    {
        return response()->json($parser->parse($request->validated('text')));
    }
}
