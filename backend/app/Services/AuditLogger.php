<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/** Records admin actions (Task 2 bonus: audit logging). */
class AuditLogger
{
    public function log(User $actor, string $action, ?Model $target = null, array $meta = []): AuditLog
    {
        return AuditLog::create([
            'actor_id' => $actor->id,
            'action' => $action,
            'target_type' => $target ? strtolower(class_basename($target)) : null,
            'target_id' => $target?->getKey(),
            'meta' => $meta ?: null,
            'ip_address' => request()?->ip(),
        ]);
    }

    /**
     * Only actions an admin takes on *someone else's* data are interesting for the audit trail.
     */
    public function logIfAdminActingOnOthers(User $actor, int $ownerId, string $action, ?Model $target = null, array $meta = []): void
    {
        if ($actor->isAdmin() && $actor->id !== $ownerId) {
            $this->log($actor, $action, $target, $meta);
        }
    }
}
