<?php

use Illuminate\Support\Facades\Route;

// The UI is a separate React SPA; the backend only exposes a JSON API under /api.
Route::get('/', fn () => response()->json([
    'name' => config('app.name'),
    'api' => url('/api'),
    'health' => url('/up'),
]));
