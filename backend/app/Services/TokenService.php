<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Issues and revokes access/refresh token pairs on top of Laravel Sanctum.
 *
 *  - access token : ability "access",  short TTL (default 60 min)  -> sent on every API call
 *  - refresh token: ability "refresh", long TTL  (default 7 days)  -> only accepted by /auth/refresh
 *
 * Both tokens of a pair share a random pair id in their name ("access:<pair>", "refresh:<pair>")
 * so logout can revoke exactly one device's session, and refresh can rotate the pair.
 */
class TokenService
{
    public const ABILITY_ACCESS = 'access';
    public const ABILITY_REFRESH = 'refresh';

    /** @return array{access_token:string, refresh_token:string, token_type:string, expires_in:int, refresh_expires_in:int} */
    public function issue(User $user): array
    {
        $pair = Str::random(20);
        $accessTtl = config('services.auth.access_ttl_minutes');
        $refreshTtl = config('services.auth.refresh_ttl_minutes');

        $access = $user->createToken("access:{$pair}", [self::ABILITY_ACCESS], now()->addMinutes($accessTtl));
        $refresh = $user->createToken("refresh:{$pair}", [self::ABILITY_REFRESH], now()->addMinutes($refreshTtl));

        return [
            'access_token' => $access->plainTextToken,
            'refresh_token' => $refresh->plainTextToken,
            'token_type' => 'Bearer',
            'expires_in' => $accessTtl * 60,
            'refresh_expires_in' => $refreshTtl * 60,
        ];
    }

    /** Revoke both tokens of the pair the given token belongs to. */
    public function revokePair(User $user, ?PersonalAccessToken $token): void
    {
        if (! $token) {
            return;
        }

        $pair = Str::after($token->name, ':');

        $user->tokens()
            ->whereIn('name', ["access:{$pair}", "refresh:{$pair}"])
            ->delete();
    }

    /** Refresh-token rotation: the used refresh token (and its access token) die, a new pair is born. */
    public function rotate(User $user, PersonalAccessToken $refreshToken): array
    {
        $this->revokePair($user, $refreshToken);

        return $this->issue($user);
    }
}
