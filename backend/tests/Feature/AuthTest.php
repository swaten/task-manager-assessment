<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_and_gets_user_role_and_tokens(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Jane Doe',
            'email' => 'JANE@example.com',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
            'role' => 'admin', // must be ignored
        ]);

        $response->assertCreated()
            ->assertJsonPath('user.email', 'jane@example.com')
            ->assertJsonPath('user.role', 'user')
            ->assertJsonStructure(['access_token', 'refresh_token', 'expires_in', 'token_type']);

        $user = User::where('email', 'jane@example.com')->first();
        $this->assertNotSame('Secret123', $user->password);
        $this->assertTrue(Hash::check('Secret123', $user->password));
    }

    public function test_registration_validates_input(): void
    {
        $this->postJson('/api/auth/register', ['email' => 'not-an-email', 'password' => 'short'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'password']);
    }

    public function test_login_with_valid_and_invalid_credentials(): void
    {
        User::factory()->create(['email' => 'bob@example.com', 'password' => 'Password1']);

        $this->postJson('/api/auth/login', ['email' => 'bob@example.com', 'password' => 'wrong'])
            ->assertUnauthorized();

        $this->postJson('/api/auth/login', ['email' => 'bob@example.com', 'password' => 'Password1'])
            ->assertOk()
            ->assertJsonStructure(['user' => ['id', 'email', 'role'], 'access_token', 'refresh_token']);
    }

    public function test_protected_endpoints_return_401_without_token(): void
    {
        $this->getJson('/api/tasks')->assertUnauthorized();
        $this->getJson('/api/auth/me')->assertUnauthorized();
        $this->getJson('/api/tasks', ['Authorization' => 'Bearer invalid-token'])->assertUnauthorized();
    }

    public function test_expired_access_token_is_rejected(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('access:test', ['access'], now()->subMinute())->plainTextToken;

        $this->withToken($token)->getJson('/api/tasks')->assertUnauthorized();
    }

    public function test_refresh_rotates_tokens_and_refresh_token_is_single_use(): void
    {
        $user = User::factory()->create(['password' => 'Password1']);
        $login = $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'Password1'])->json();

        // Refresh token cannot be used as an access token.
        $this->withToken($login['refresh_token'])->getJson('/api/tasks')->assertForbidden();

        $refreshed = $this->withToken($login['refresh_token'])->postJson('/api/auth/refresh')
            ->assertOk()
            ->json();
        $this->assertNotSame($login['access_token'], $refreshed['access_token']);

        $this->app['auth']->forgetGuards();

        // Old refresh token was revoked by rotation.
        $this->withToken($login['refresh_token'])->postJson('/api/auth/refresh')->assertUnauthorized();
        $this->app['auth']->forgetGuards();

        // New access token works.
        $this->withToken($refreshed['access_token'])->getJson('/api/auth/me')->assertOk();
    }

    public function test_logout_revokes_the_token_pair(): void
    {
        $user = User::factory()->create(['password' => 'Password1']);
        $login = $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'Password1'])->json();

        $this->withToken($login['access_token'])->postJson('/api/auth/logout')->assertNoContent();
        $this->assertSame(0, $user->tokens()->count());

        $this->app['auth']->forgetGuards();
        $this->withToken($login['access_token'])->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_login_lockout_counts_only_failed_attempts(): void
    {
        User::factory()->create(['email' => 'lock@example.com', 'password' => 'Password1']);
        $wrong = ['email' => 'lock@example.com', 'password' => 'WrongPass1'];
        $right = ['email' => 'lock@example.com', 'password' => 'Password1'];

        // 4 failures, then a success clears the counter...
        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/auth/login', $wrong)->assertUnauthorized();
        }
        $this->postJson('/api/auth/login', $right)->assertOk();

        // ...so it takes 5 fresh failures to lock the account, and then even the right password gets 429
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', $wrong)->assertUnauthorized();
        }
        $this->postJson('/api/auth/login', $right)
            ->assertStatus(429)
            ->assertHeader('Retry-After');
    }

    public function test_api_returns_json_401_even_when_html_is_requested(): void
    {
        // regression: used to 500 with "Route [login] not defined"
        $this->get('/api/tasks', ['Accept' => 'text/html'])
            ->assertUnauthorized()
            ->assertHeader('Content-Type', 'application/json')
            ->assertJson(['message' => 'Unauthenticated.']);
    }
}
