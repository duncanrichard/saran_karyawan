<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Role;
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
        $portal = $request->query('portal') === 'management' ? 'management' : 'employee';
        $request->session()->put([
            'keycloak_oauth_state' => $state,
            'keycloak_oauth_code_verifier' => $codeVerifier,
            'keycloak_oauth_portal' => $portal,
        ]);

        return redirect()->away($this->endpoint($config, 'auth').'?'.http_build_query([
            'client_id' => $config['client_id'],
            'redirect_uri' => $config['redirect_uri'],
            'response_type' => 'code',
            'scope' => 'openid profile email',
            'prompt' => 'login',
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
        $portal = (string) $request->session()->pull('keycloak_oauth_portal', 'employee');

        if ($state === '' || $stateFromRequest === '' || ! hash_equals($state, $stateFromRequest)) {
            return $this->failed($portal, 'Permintaan login Keycloak tidak valid. Silakan coba lagi.');
        }

        if ($request->query->has('error')) {
            return $this->failed($portal, 'Login Keycloak dibatalkan atau ditolak. Silakan coba lagi.');
        }

        $code = (string) $request->query('code', '');

        if ($code === '' || $codeVerifier === '') {
            return $this->failed($portal, 'Respons login Keycloak tidak lengkap. Silakan coba lagi.');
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

            return $this->failed($portal, 'Login Keycloak belum dapat diproses. Periksa konfigurasi client dan coba lagi.');
        }

        $subject = trim((string) ($profile['sub'] ?? ''));
        $email = mb_strtolower(trim((string) ($profile['email'] ?? '')));
        $username = trim((string) ($profile['preferred_username'] ?? ''));

        if ($subject === '' || $email === '' || $username === '') {
            return $this->failed($portal, 'Akun Satu DSI tidak memiliki identitas, email, atau username.');
        }

        $user = User::query()->where('keycloak_subject', $subject)->first();

        if (! $user) {
            $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();
        }

        if ($user && $this->usernameIsUsedByAnotherAccount($username, $user)) {
            return $this->failed($portal, 'Username Satu DSI sudah digunakan oleh akun aplikasi lain. Hubungi administrator.');
        }

        if ($user) {
            $user->forceFill([
                'keycloak_subject' => $subject,
                'username' => $username,
            ])->save();
        } else {
            if (User::query()->where('username', $username)->exists()) {
                return $this->failed($portal, 'Username Satu DSI sudah digunakan oleh akun aplikasi lain. Hubungi administrator.');
            }

            $user = $this->createEmployeeFromKeycloak($profile, $email, $username, $subject);
        }

        if (! $user->is_active || ! $user->email_verified_at) {
            return $this->failed($portal, 'Akun aplikasi tidak aktif atau email belum diverifikasi.');
        }

        $hasPortalAccess = $portal === 'management'
            ? $user->hasAnyRole(['management', 'super_admin'])
            : $user->hasRole('employee');

        if (! $hasPortalAccess) {
            $message = $portal === 'management'
                ? 'Akun Keycloak ini tidak memiliki akses Management.'
                : 'Akun Keycloak ini tidak memiliki akses Karyawan.';

            return $this->failed($portal, $message);
        }

        Auth::login($user, false);
        $request->session()->regenerate();
        ActivityLog::recordLogin($user, $request);

        if (! $user->local_password_set_at) {
            return redirect('/set-password?'.http_build_query(['portal' => $portal]));
        }

        return redirect($portal === 'management' ? '/management' : '/');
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

    private function createEmployeeFromKeycloak(array $profile, string $email, string $username, string $subject): User
    {
        Role::firstOrCreate(['name' => 'employee', 'guard_name' => 'web']);

        $firstName = trim((string) ($profile['given_name'] ?? $profile['name'] ?? 'Karyawan'));
        $lastName = trim((string) ($profile['family_name'] ?? '-'));

        $user = User::create([
            'first_name' => mb_substr($firstName !== '' ? $firstName : 'Karyawan', 0, 100),
            'last_name' => mb_substr($lastName !== '' ? $lastName : '-', 0, 100),
            'username' => $username,
            'email' => $email,
            'password' => null,
            'role' => 'employee',
            'is_active' => true,
            'keycloak_subject' => $subject,
        ]);
        $user->forceFill(['email_verified_at' => now()])->save();
        $user->assignRole('employee');

        return $user;
    }

    private function usernameIsUsedByAnotherAccount(string $username, User $user): bool
    {
        return User::query()
            ->where('username', $username)
            ->whereKeyNot($user->getKey())
            ->exists();
    }

    private function failed(string $portal, string $message): RedirectResponse
    {
        $path = $portal === 'management' ? '/management/login' : '/';

        return redirect($path.'?'.http_build_query(['sso_error' => $message]));
    }
}
