<?php

namespace App\Models;

use App\Enums\RoleName;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Role extends Model
{
    protected $fillable = ['name', 'label'];

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public static function idFor(RoleName $role): int
    {
        // Two rows of reference data — cache in memory for the request.
        static $ids = [];

        return $ids[$role->value] ??= (int) static::query()->where('name', $role->value)->value('id');
    }
}
