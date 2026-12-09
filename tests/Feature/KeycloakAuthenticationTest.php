<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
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
        Http::fake([
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token' => Http::response(['access_token' => 'token'], 200),
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/userinfo' => Http::response(['email' => $user->email], 200),
        ]);

        $redirect = $this->get('/auth/keycloak/redirect');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $redirect->assertRedirectContains('http://keycloak.test/realms/Perusahaan/protocol/openid-connect/auth');
        $redirect->assertRedirectContains('code_challenge=');
        $redirect->assertRedirectContains('code_challenge_method=S256');

        $this->get('/auth/keycloak/callback?code=authorization-code&state='.$state)
            ->assertRedirect('/');

        $this->assertAuthenticatedAs($user);
        Http::assertSent(fn (ClientRequest $request) => $request->url() === 'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token'
            && filled($request['code_verifier'] ?? null));
    }

    public function test_keycloak_user_without_a_local_account_is_rejected(): void
    {
        Http::fake([
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/token' => Http::response(['access_token' => 'token'], 200),
            'http://keycloak.test/realms/Perusahaan/protocol/openid-connect/userinfo' => Http::response(['email' => 'unknown@perusahaan.test'], 200),
        ]);

        $this->get('/auth/keycloak/redirect');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $this->get('/auth/keycloak/callback?code=authorization-code&state='.$state)
            ->assertRedirectContains('sso_error=');

        $this->assertGuest();
    }

    public function test_keycloak_error_callback_returns_to_the_login_page_without_a_redirect_loop(): void
    {
        $this->get('/auth/keycloak/redirect');
        $state = $this->app['session.store']->get('keycloak_oauth_state');

        $this->get('/auth/keycloak/callback?error=invalid_request&state='.$state)
            ->assertRedirectContains('sso_error=');

        $this->assertGuest();
    }
}
