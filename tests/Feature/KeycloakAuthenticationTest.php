<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class KeycloakAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config()->set('services.keycloak', [
            'base_url' => 'http://keycloak.test',
            'realm' => 'Perusahaan',
            'client_id' => 'suara-karyawan',
            'client_secret' => 'test-secret',
            'redirect_uri' => 'http://app.test/auth/keycloak/callback',
        ]);
    }

    public function test_existing_local_user_can_sign_in_through_keycloak(): void
    {
        $user = User::factory()->create(['email' => 'employee@perusahaan.test']);
        Role::firstOrCreate(['name' => 'employee', 'guard_name' => 'web']);
        $user->assignRole('employee');
        Http::fake([
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token' => Http::response(['access_token' => 'token'], 200),
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/userinfo' => Http::response(['sub' => 'employee-subject', 'email' => $user->email, 'preferred_username' => 'employee.sso'], 200),
        ]);

        $redirect = $this->get('/auth/keycloak/redirect');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $redirect->assertRedirectContains('http://keycloak.test/realms/Perusahaan/protocol/openid-connect/auth');
        $redirect->assertRedirectContains('code_challenge=');
        $redirect->assertRedirectContains('code_challenge_method=S256');
        $redirect->assertRedirectContains('prompt=login');

        $this->get('/auth/keycloak/callback?code=authorization-code&state='.$state)
            ->assertRedirect('/');

        $this->assertAuthenticatedAs($user);
        $this->assertSame('employee.sso', $user->fresh()->username);
        Http::assertSent(fn (ClientRequest $request) => $request->url() === 'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token'
            && filled($request['code_verifier'] ?? null));
    }

    public function test_new_keycloak_user_cannot_enter_management_without_management_access(): void
    {
        Http::fake([
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token' => Http::response(['access_token' => 'token'], 200),
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/userinfo' => Http::response(['sub' => 'unknown-subject', 'email' => 'unknown@perusahaan.test', 'preferred_username' => 'unknown.sso'], 200),
        ]);

        $this->get('/auth/keycloak/redirect?portal=management');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $this->get('/auth/keycloak/callback?code=authorization-code&state='.$state)
            ->assertRedirectContains('/management/login?sso_error=');

        $this->assertGuest();
        $this->assertDatabaseHas('users', ['email' => 'unknown@perusahaan.test', 'role' => 'employee']);
    }

    public function test_keycloak_error_callback_returns_to_the_login_page_without_a_redirect_loop(): void
    {
        $this->get('/auth/keycloak/redirect');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $this->get('/auth/keycloak/callback?error=invalid_request&state='.$state)
            ->assertRedirectContains('sso_error=');

        $this->assertGuest();
    }

    public function test_management_user_returns_to_management_after_keycloak_login(): void
    {
        Role::firstOrCreate(['name' => 'management', 'guard_name' => 'web']);
        $user = User::factory()->create(['email' => 'manager@perusahaan.test']);
        $user->assignRole('management');

        Http::fake([
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token' => Http::response(['access_token' => 'token'], 200),
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/userinfo' => Http::response(['sub' => 'manager-subject', 'email' => $user->email, 'preferred_username' => 'manager.sso'], 200),
        ]);

        $this->get('/auth/keycloak/redirect?portal=management');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $this->get('/auth/keycloak/callback?code=authorization-code&state='.$state)
            ->assertRedirect('/management');

        $this->assertAuthenticatedAs($user);
    }

    public function test_management_sso_user_without_a_local_password_returns_to_the_password_prompt(): void
    {
        Role::firstOrCreate(['name' => 'management', 'guard_name' => 'web']);
        $user = User::factory()->create([
            'email' => 'manager-without-password@perusahaan.test',
            'keycloak_subject' => 'manager-without-password-subject',
            'local_password_set_at' => null,
        ]);
        $user->assignRole('management');

        Http::fake([
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token' => Http::response(['access_token' => 'token'], 200),
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/userinfo' => Http::response(['sub' => 'manager-without-password-subject', 'email' => $user->email, 'preferred_username' => 'manager.passwordless.sso'], 200),
        ]);

        $this->get('/auth/keycloak/redirect?portal=management');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $this->get('/auth/keycloak/callback?code=authorization-code&state='.$state)
            ->assertRedirect('/set-password?portal=management');

        $this->assertAuthenticatedAs($user);
    }

    public function test_keycloak_login_is_rejected_when_the_sso_username_belongs_to_another_account(): void
    {
        Role::firstOrCreate(['name' => 'employee', 'guard_name' => 'web']);
        $user = User::factory()->create(['email' => 'employee@perusahaan.test']);
        $user->assignRole('employee');
        User::factory()->create(['username' => 'used.sso.username']);

        Http::fake([
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token' => Http::response(['access_token' => 'token'], 200),
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/userinfo' => Http::response(['sub' => 'employee-subject', 'email' => $user->email, 'preferred_username' => 'used.sso.username'], 200),
        ]);

        $this->get('/auth/keycloak/redirect');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $this->get('/auth/keycloak/callback?code=authorization-code&state='.$state)
            ->assertRedirectContains('sso_error=');

        $this->assertGuest();
        $this->assertNull($user->fresh()->keycloak_subject);
    }

    public function test_new_keycloak_user_is_created_as_an_employee(): void
    {
        Http::fake([
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token' => Http::response(['access_token' => 'token'], 200),
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/userinfo' => Http::response([
                'sub' => 'new-employee-subject',
                'email' => 'new.employee@perusahaan.test',
                'preferred_username' => 'new.employee@perusahaan.test',
                'given_name' => 'New',
                'family_name' => 'Employee',
            ], 200),
        ]);

        $this->get('/auth/keycloak/redirect');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $this->get('/auth/keycloak/callback?code=authorization-code&state='.$state)
            ->assertRedirect('/set-password?portal=employee');

        $user = User::query()->where('email', 'new.employee@perusahaan.test')->firstOrFail();

        $this->assertSame('new-employee-subject', $user->keycloak_subject);
        $this->assertSame('new.employee@perusahaan.test', $user->username);
        $this->assertNull($user->password);
        $this->assertNull($user->local_password_set_at);
        $this->assertTrue($user->hasRole('employee'));
        $this->assertAuthenticatedAs($user);
    }

    public function test_keycloak_user_can_create_an_initial_local_password(): void
    {
        $user = User::factory()->create([
            'keycloak_subject' => 'new-employee-subject',
            'local_password_set_at' => null,
        ]);

        $this->actingAs($user)
            ->postJson('/auth/local-password', [
                'password' => 'AmanSekali!2026',
                'password_confirmation' => 'AmanSekali!2026',
            ])
            ->assertOk()
            ->assertJson(['message' => 'Password sistem berhasil dibuat.']);

        $user->refresh();

        $this->assertTrue(Hash::check('AmanSekali!2026', $user->password));
        $this->assertNotNull($user->local_password_set_at);
    }

    public function test_employee_without_a_local_password_cannot_sign_in_directly(): void
    {
        Role::firstOrCreate(['name' => 'employee', 'guard_name' => 'web']);
        $user = User::factory()->create([
            'password' => null,
            'keycloak_subject' => 'employee-subject',
            'local_password_set_at' => null,
        ]);
        $user->assignRole('employee');

        $this->postJson('/auth/login', [
            'username' => $user->username,
            'password' => 'TidakDipakai!2026',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('username');
    }
}
