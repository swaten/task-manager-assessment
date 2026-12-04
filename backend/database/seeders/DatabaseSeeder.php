<?php

namespace Database\Seeders;

use App\Enums\RoleName;
use App\Models\Role;
use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Idempotent: safe to run on every container start (docker entrypoint does).
 * Demo credentials come from .env (SEED_*) via config/services.php.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // Roles are created by their migration; make sure they exist even on old databases.
        foreach ([RoleName::Admin->value => 'Administrator', RoleName::User->value => 'User'] as $name => $label) {
            Role::firstOrCreate(['name' => $name], ['label' => $label]);
        }

        $admin = User::firstOrCreate(
            ['email' => config('services.seed.admin_email')],
            [
                'name' => 'Admin User',
                'password' => config('services.seed.admin_password'),
                'role_id' => Role::idFor(RoleName::Admin),
            ],
        );

        $demo = User::firstOrCreate(
            ['email' => config('services.seed.user_email')],
            [
                'name' => 'Demo User',
                'password' => config('services.seed.user_password'),
                'role_id' => Role::idFor(RoleName::User),
            ],
        );

        if (Task::query()->exists()) {
            return; // already seeded
        }

        Task::factory()->count(6)->for($admin, 'owner')->create();
        Task::factory()->count(14)->for($demo, 'owner')->create();
        Task::factory()->count(2)->overdue()->for($demo, 'owner')->create();

        // A few more users so the admin screens have something to show.
        User::factory()->count(4)->create()->each(
            fn (User $user) => Task::factory()->count(fake()->numberBetween(2, 8))->for($user, 'owner')->create()
        );
    }
}
