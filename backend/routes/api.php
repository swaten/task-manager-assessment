<?php

use App\Http\Controllers\Api\Admin\AuditLogController;
use App\Http\Controllers\Api\Admin\UserController;
use App\Http\Controllers\Api\AiTaskController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\TaskController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API routes — all prefixed with /api
|--------------------------------------------------------------------------
| auth:sanctum      -> 401 when the Bearer token is missing/invalid/expired
| abilities:access  -> only short-lived access tokens may call the API
| abilities:refresh -> only refresh tokens may call /auth/refresh
| role:admin        -> 403 for authenticated non-admins
| TaskPolicy        -> 403 when a user touches someone else's task
*/

Route::prefix('auth')->name('auth.')->group(function () {
    // register: 5/min per email+IP. login: 5 FAILED attempts per email+IP (handled in the controller)
    // plus a coarse 30/min per IP cap against credential stuffing across many emails.
    Route::post('register', [AuthController::class, 'register'])->middleware('throttle:auth')->name('register');
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:30,1')->name('login');

    Route::post('refresh', [AuthController::class, 'refresh'])
        ->middleware(['auth:sanctum', 'abilities:refresh'])
        ->name('refresh');

    Route::middleware(['auth:sanctum', 'abilities:access'])->group(function () {
        Route::post('logout', [AuthController::class, 'logout'])->name('logout');
        Route::get('me', [AuthController::class, 'me'])->name('me');
    });
});

Route::middleware(['auth:sanctum', 'abilities:access', 'throttle:api'])->group(function () {
    // Tasks (static segments before the resource so "summary" isn't read as {task})
    Route::get('tasks/summary', [TaskController::class, 'summary'])->name('tasks.summary');
    Route::patch('tasks/{task}/status', [TaskController::class, 'updateStatus'])->name('tasks.status');
    Route::apiResource('tasks', TaskController::class);

    // AI: natural language -> task draft
    Route::post('ai/parse-task', [AiTaskController::class, 'parse'])
        ->middleware('throttle:ai')
        ->name('ai.parse-task');

    // Admin area
    Route::prefix('admin')->name('admin.')->middleware('role:admin')->group(function () {
        Route::get('users', [UserController::class, 'index'])->name('users.index');
        Route::get('users/options', [UserController::class, 'options'])->name('users.options');
        Route::patch('users/{user}/role', [UserController::class, 'updateRole'])->name('users.role');
        Route::get('audit-logs', [AuditLogController::class, 'index'])->name('audit-logs.index');
    });
});
