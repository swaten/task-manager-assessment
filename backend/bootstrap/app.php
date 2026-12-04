<?php

use App\Http\Middleware\EnsureRole;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Laravel\Sanctum\Http\Middleware\CheckAbilities;
use Laravel\Sanctum\Http\Middleware\CheckForAnyAbility;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            // Sanctum token abilities: separates short-lived "access" tokens from "refresh" tokens.
            'abilities' => CheckAbilities::class,
            'ability' => CheckForAnyAbility::class,
            // Simple role gate, e.g. ->middleware('role:admin')
            'role' => EnsureRole::class,
        ]);

        // Laravel's default sends unauthenticated non-JSON requests to route('login'), which this
        // API doesn't have ("Route [login] not defined" -> 500). API requests get no redirect
        // (-> JSON 401 via the exception handler below); anything else goes to the SPA login page.
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : '/login');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Every /api/* error (401, 403, 404, 422, 500...) is rendered as JSON,
        // even when the client forgot to send "Accept: application/json".
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request, Throwable $e) => $request->is('api/*') || $request->expectsJson()
        );
    })->create();
