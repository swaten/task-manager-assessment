<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->tinyIncrements('id');
            $table->string('name', 30)->unique();          // machine name: admin | user
            $table->string('label', 60);                   // display name
            $table->timestamps();
        });

        // Roles are reference data the application cannot run without,
        // so they ship with the schema instead of an optional seeder.
        $now = now();
        DB::table('roles')->insert([
            ['id' => 1, 'name' => 'admin', 'label' => 'Administrator', 'created_at' => $now, 'updated_at' => $now],
            ['id' => 2, 'name' => 'user',  'label' => 'User',          'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('roles');
    }
};
