<?php

namespace Tests;

use App\Models\User;
use App\Services\TokenService;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** Authenticate with a real access token (exercises Sanctum + abilities middleware end to end). */
    protected function actingAsToken(User $user): static
    {
        $tokens = app(TokenService::class)->issue($user);

        return $this->withToken($tokens['access_token']);
    }
}
