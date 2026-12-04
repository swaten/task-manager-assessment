<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Token lifetimes (Task 2 — session/token expiry + refresh tokens)
    |--------------------------------------------------------------------------
    | Access tokens are short-lived and carry the "access" ability.
    | Refresh tokens are long-lived, carry only the "refresh" ability and are
    | rotated (single-use) every time they are exchanged.
    */
    'auth' => [
        'access_ttl_minutes' => (int) env('ACCESS_TOKEN_TTL', 60),
        'refresh_ttl_minutes' => (int) env('REFRESH_TOKEN_TTL', 60 * 24 * 7),
    ],

    /*
    |--------------------------------------------------------------------------
    | AI task parser (Task 7 — "create a task by describing it")
    |--------------------------------------------------------------------------
    | Any OpenAI-compatible Chat Completions endpoint works:
    |   OpenAI  : https://api.openai.com/v1                              (gpt-4o-mini)
    |   Gemini  : https://generativelanguage.googleapis.com/v1beta/openai (gemini-2.0-flash, free tier)
    |   Groq    : https://api.groq.com/openai/v1                          (llama-3.1-8b-instant, free tier)
    |   OpenRouter: https://openrouter.ai/api/v1                          (any ":free" model)
    | When AI_API_KEY is empty the app falls back to a local rule-based parser,
    | so the feature still works offline / in tests.
    */
    'ai' => [
        'base_url' => rtrim(env('AI_BASE_URL', 'https://api.openai.com/v1'), '/'),
        'api_key' => env('AI_API_KEY'),
        'model' => env('AI_MODEL', 'gpt-4o-mini'),
        'timeout' => (int) env('AI_TIMEOUT', 20),
    ],

    /*
    | Demo accounts created by the seeder (read through config so it also works with config:cache).
    */
    'seed' => [
        'admin_email' => env('SEED_ADMIN_EMAIL', 'admin@example.com'),
        'admin_password' => env('SEED_ADMIN_PASSWORD', 'Admin@12345'),
        'user_email' => env('SEED_USER_EMAIL', 'user@example.com'),
        'user_password' => env('SEED_USER_PASSWORD', 'User@12345'),
    ],

];
