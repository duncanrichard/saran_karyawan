<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class KeycloakAuthController extends Controller
{
    public function redirect(Request $request): RedirectResponse
    {
        $config = $this->config();
        $state = Str::random(64);
        $codeVerifier = Str::random(96);
        $codeChallenge = rtrim(strtr(base64_encode(hash('sha256', $codeVerifier, true)), '+/', '-_'), '=');
        $request->session()->put([
            'keycloak_oauth_state' => $state,
            'keycloak_oauth_code_verifier' => $codeVerifier,
        ]);

        return redirect()->away($this->endpoint($config, 'auth').'?'.http_build_query([
            'client_id' => $config['client_id'],
            'redirect_uri' => $config['redirect_uri'],
            'response_type' => 'code',
            'scope' => 'openid profile email',
            'state' => $state,
            'code_challenge' => $codeChallenge,
            'code_challenge_method' => 'S256',
        ]));
    }

    public function callback(Request $request): RedirectResponse
    {
        $stateFromRequest = (string) $request->query('state', '');
        $state = (string) $request->session()->pull('keycloak_oauth_state', '');
        $codeVerifier = (string) $request->session()->pull('keycloak_oauth_code_verifier', '');

        if ($state === '' || $stateFromRequest === '' || ! hash_equals($state, $stateFromRequest)) {
            return $this->failed('Permintaan login Keycloak tidak valid. Silakan coba lagi.');
        }

        if ($request->query->has('error')) {
            return $this->failed('Login Keycloak dibatalkan atau ditolak. Silakan coba lagi.');
        }

        $code = (string) $request->query('code', '');

        if ($code === '' || $codeVerifier === '') {
            return $this->failed('Respons login Keycloak tidak lengkap. Silakan coba lagi.');
        }

        $config = $this->config();

        try {
            $token = Http::asForm()
                ->withBasicAuth($config['client_id'], $config['client_secret'])
                ->post($this->endpoint($config, 'token'), [
                    'grant_type' => 'authorization_code',
                    'code' => $code,
                    'redirect_uri' => $config['redirect_uri'],
                    'code_verifier' => $codeVerifier,
                ])
                ->throw()
                ->json();

            $profile = Http::withToken($token['access_token'] ?? '')
                ->acceptJson()
                ->get($this->endpoint($config, 'userinfo'))
                ->throw()
                ->json();
        } catch (\Throwable $exception) {
            Log::warning('Login Keycloak gagal.', ['exception' => $exception->getMessage()]);

            return $this->failed('Login Keycloak belum dapat diproses. Periksa konfigurasi client dan coba lagi.');
        }

        $email = mb_strtolower(trim((string) ($profile['email'] ?? '')));

        if ($email === '') {
            return $this->failed('Akun Keycloak tidak memiliki email.');
        }

        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();

        if (! $user) {
            return $this->failed('Email Keycloak belum terdaftar pada aplikasi.');
        }

        if (! $user->is_active || ! $user->email_verified_at) {
            return $this->failed('Akun aplikasi tidak aktif atau email belum diverifikasi.');
        }

        Auth::login($user, false);
        $request->session()->regenerate();
        ActivityLog::recordLogin($user, $request);

        return redirect($user->hasAnyRole(['management', 'super_admin']) ? '/management' : '/');
    }

    /** @return array{base_url: string, realm: string, client_id: string, client_secret: string, redirect_uri: string} */
    private function config(): array
    {
        $config = config('services.keycloak');

        foreach (['base_url', 'realm', 'client_id', 'client_secret', 'redirect_uri'] as $key) {
            abort_if(blank($config[$key] ?? null), 500, 'Konfigurasi Keycloak belum lengkap.');
        }

        return $config;
    }

    private function endpoint(array $config, string $name): string
    {
        return "{$config['base_url']}/realms/{$config['realm']}/protocol/openid-connect/{$name}";
    }

    private function failed(string $message): RedirectResponse
    {
        return redirect('/?'.http_build_query(['sso_error' => $message]));
    }
}
