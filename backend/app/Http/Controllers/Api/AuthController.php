<?php

namespace App\Http\Controllers\Api;

use App\Enums\RoleName;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\Role;
use App\Models\User;
use App\Services\TokenService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    public function __construct(private readonly TokenService $tokens) {}

    /** POST /api/auth/register — public sign-up always creates a regular "user". */
    public function register(RegisterRequest $request): JsonResponse
    {
        $user = User::create([
            'name' => $request->validated('name'),
            'email' => $request->validated('email'),
            'password' => $request->validated('password'),   // hashed by the model's "hashed" cast
            'role_id' => Role::idFor(RoleName::User),        // never trust a role from the client
        ])->load('role');

        return response()->json([
            'user' => new UserResource($user),
            ...$this->tokens->issue($user),
        ], Response::HTTP_CREATED);
    }

    /** Failed logins allowed per email + IP before a lockout (resets after a successful login). */
    private const MAX_FAILED_LOGINS = 5;

    /** POST /api/auth/login */
    public function login(LoginRequest $request): JsonResponse
    {
        // Brute-force protection: only FAILED attempts count, and a successful login clears them
        // (same behaviour as Laravel Breeze/Fortify), so a legitimate user is never locked out.
        $throttleKey = 'login:'.Str::lower($request->validated('email')).'|'.$request->ip();

        if (RateLimiter::tooManyAttempts($throttleKey, self::MAX_FAILED_LOGINS)) {
            $seconds = RateLimiter::availableIn($throttleKey);

            return response()->json([
                'message' => "Too many login attempts. Please try again in {$seconds} seconds.",
            ], Response::HTTP_TOO_MANY_REQUESTS)->header('Retry-After', (string) $seconds);
        }

        $user = User::where('email', $request->validated('email'))->first();

        // Hash::check() => password_verify(). Run it even when the user does not exist
        // so response time doesn't reveal which emails are registered.
        $hash = $user?->password ?? '$2y$12$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';
        $valid = Hash::check($request->validated('password'), $hash);

        if (! $user || ! $valid) {
            RateLimiter::hit($throttleKey, 60);

            return response()->json(['message' => 'Invalid email or password.'], Response::HTTP_UNAUTHORIZED);
        }

        RateLimiter::clear($throttleKey);

        if (Hash::needsRehash($user->password)) {
            $user->forceFill(['password' => $request->validated('password')])->save();
        }

        return response()->json([
            'user' => new UserResource($user),
            ...$this->tokens->issue($user),
        ]);
    }

    /**
     * POST /api/auth/refresh — called with the *refresh* token as Bearer.
     * The refresh token is single-use: it is revoked and a brand-new pair is returned.
     */
    public function refresh(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'user' => new UserResource($user),
            ...$this->tokens->rotate($user, $user->currentAccessToken()),
        ]);
    }

    /** POST /api/auth/logout — revokes this device's access + refresh tokens. */
    public function logout(Request $request): Response
    {
        $user = $request->user();
        $this->tokens->revokePair($user, $user->currentAccessToken());

        return response()->noContent();
    }

    /** GET /api/auth/me */
    public function me(Request $request): UserResource
    {
        return new UserResource($request->user());
    }
}
