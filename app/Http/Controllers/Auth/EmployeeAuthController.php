<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\ForgotPasswordRequest;
use App\Http\Requests\LoginEmployeeRequest;
use App\Http\Requests\RegisterEmployeeRequest;
use App\Http\Requests\ResetEmployeePasswordRequest;
use App\Http\Requests\VerifyEmailOtpRequest;
use App\Mail\EmployeeVerificationCodeMail;
use App\Models\ActivityLog;
use App\Models\Role;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

class EmployeeAuthController extends Controller
{
    public function register(RegisterEmployeeRequest $request): JsonResponse
    {
        $data = $request->validated();
        $code = (string) random_int(100000, 999999);

        $user = DB::transaction(function () use ($code, $data): User {
            $user = User::create($data);
            $user->forceFill(['local_password_set_at' => now()])->save();
            Role::firstOrCreate(['name' => 'employee', 'guard_name' => 'web']);
            $user->syncRoles(['employee']);

            DB::table('email_verification_codes')->insert([
                'id' => (string) Str::uuid7(),
                'user_id' => $user->id,
                'code_hash' => Hash::make($code),
                'expires_at' => now()->addMinutes((int) config('auth.otp_expiration_minutes')),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $user;
        });

        Mail::to($user->email)->send(new EmployeeVerificationCodeMail($code, $user->first_name));

        return response()->json([
            'message' => 'Pendaftaran berhasil. Periksa email perusahaan Anda untuk kode OTP.',
            'email' => $user->email,
        ], 201);
    }

    public function verifyEmail(VerifyEmailOtpRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = User::query()->where('email', $data['email'])->firstOrFail();
        $verificationCode = DB::table('email_verification_codes')
            ->where('user_id', $user->id)
            ->whereNull('consumed_at')
            ->where('expires_at', '>', now())
            ->latest('created_at')
            ->first();

        if (! $verificationCode || ! Hash::check($data['code'], $verificationCode->code_hash)) {
            throw ValidationException::withMessages([
                'code' => 'Kode OTP tidak valid atau sudah kedaluwarsa.',
            ]);
        }

        DB::transaction(function () use ($user, $verificationCode): void {
            $user->forceFill(['email_verified_at' => now()])->save();

            DB::table('email_verification_codes')
                ->where('id', $verificationCode->id)
                ->update(['consumed_at' => now(), 'updated_at' => now()]);
        });

        return response()->json([
            'message' => 'Email perusahaan berhasil diverifikasi. Silakan masuk menggunakan username dan password.',
        ]);
    }

    public function resendVerificationOtp(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email']]);
        $user = User::query()->where('email', $data['email'])->first();

        if (! $user) {
            throw ValidationException::withMessages(['email' => 'Akun dengan email tersebut tidak ditemukan.']);
        }

        if ($user->email_verified_at) {
            throw ValidationException::withMessages(['email' => 'Email ini sudah diverifikasi. Silakan masuk.']);
        }

        $code = (string) random_int(100000, 999999);

        DB::transaction(function () use ($code, $user): void {
            DB::table('email_verification_codes')
                ->where('user_id', $user->id)
                ->whereNull('consumed_at')
                ->update(['consumed_at' => now(), 'updated_at' => now()]);

            DB::table('email_verification_codes')->insert([
                'id' => (string) Str::uuid7(),
                'user_id' => $user->id,
                'code_hash' => Hash::make($code),
                'expires_at' => now()->addMinutes((int) config('auth.otp_expiration_minutes')),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        });

        Mail::to($user->email)->send(new EmployeeVerificationCodeMail($code, $user->first_name));

        return response()->json([
            'message' => 'OTP baru telah dikirim. Gunakan kode terbaru dari email Anda.',
        ]);
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $data = $request->validated();

        if (! User::query()->where('email', $data['email'])->exists()) {
            throw ValidationException::withMessages([
                'email' => 'Email belum terdaftar.',
            ]);
        }

        $status = Password::sendResetLink($data);

        if ($status !== Password::RESET_LINK_SENT) {
            throw ValidationException::withMessages([
                'email' => 'Tautan untuk mengatur ulang password belum dapat dikirim. Silakan coba lagi.',
            ]);
        }

        return response()->json([
            'message' => 'Tautan untuk mengatur ulang password telah dikirim.',
        ]);
    }

    public function resetPassword(ResetEmployeePasswordRequest $request): JsonResponse
    {
        $data = $request->validated();
        $status = Password::reset($data, function (User $user, string $password): void {
            $user->forceFill([
                'password' => Hash::make($password),
                'remember_token' => Str::random(60),
                'local_password_set_at' => now(),
            ])->save();

            event(new PasswordReset($user));
        });

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'email' => 'Tautan reset password tidak valid atau sudah kedaluwarsa.',
            ]);
        }

        return response()->json([
            'message' => 'Password berhasil diperbarui. Silakan masuk dengan password baru Anda.',
        ]);
    }

    public function login(LoginEmployeeRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = User::query()->where('username', $data['username'])->first();

        if (! $user || ! $user->password || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'username' => 'Username atau password tidak sesuai.',
            ]);
        }

        if (! $user->is_active) {
            throw ValidationException::withMessages([
                'username' => 'Akun ini tidak aktif.',
            ]);
        }

        if (! $user->email_verified_at) {
            return response()->json([
                'message' => 'Verifikasi email perusahaan terlebih dahulu.',
                'email' => $user->email,
                'requires_verification' => true,
            ], 403);
        }

        if (! $user->hasRole('employee')) {
            throw ValidationException::withMessages([
                'username' => 'Akun ini tidak memiliki akses Karyawan. Gunakan login Management.',
            ]);
        }

        Auth::login($user, (bool) ($data['remember'] ?? false));
        $request->session()->regenerate();
        ActivityLog::recordLogin($user, $request, $data['activity'] ?? []);

        return response()->json([
            'message' => 'Anda berhasil masuk.',
            'user' => $user->only(['id', 'first_name', 'last_name', 'username', 'email', 'role']),
            'redirect_to' => null,
        ]);
    }

    public function setLocalPassword(Request $request): JsonResponse
    {
        $user = $request->user();

        abort_unless($user->keycloak_subject && ! $user->local_password_set_at, 403);

        $data = $request->validate([
            'password' => [
                'required',
                'string',
                'confirmed',
                PasswordRule::min(12)->mixedCase()->numbers()->symbols(),
            ],
        ], [
            'password.confirmed' => 'Konfirmasi password harus sama dengan password.',
        ]);

        $user->forceFill([
            'password' => Hash::make($data['password']),
            'remember_token' => Str::random(60),
            'local_password_set_at' => now(),
        ])->save();

        return response()->json(['message' => 'Password sistem berhasil dibuat.']);
    }

    public function logout(): JsonResponse
    {
        Auth::logout();
        request()->session()->invalidate();
        request()->session()->regenerateToken();

        return response()->json(['message' => 'Anda berhasil keluar.']);
    }

    public function user(Request $request): JsonResponse
    {
        return response()->json([
            'user' => $request->user()->only(['id', 'first_name', 'last_name', 'username', 'email', 'role']),
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $data = $request->validate([
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
        ]);

        $request->user()->update($data);

        return response()->json([
            'message' => 'Profil berhasil disimpan.',
            'user' => $request->user()->fresh()->only(['id', 'first_name', 'last_name', 'username', 'email', 'role']),
        ]);
    }
}
