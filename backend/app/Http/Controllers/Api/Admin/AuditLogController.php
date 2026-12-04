<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** Admin-only (route middleware role:admin). */
class AuditLogController extends Controller
{
    /** GET /api/admin/audit-logs?action=&page=&per_page= */
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'action' => ['nullable', 'string', 'max:60'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $logs = AuditLog::query()
            ->with(['actor' => fn ($q) => $q->without('role')->select('id', 'name')])
            ->when($request->query('action'), fn ($q, $action) => $q->where('action', $action))
            ->latest('created_at')
            ->latest('id')
            ->paginate((int) $request->query('per_page', 20))
            ->withQueryString();

        return AuditLogResource::collection($logs);
    }
}
