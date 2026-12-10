<?php

namespace App\Models;

use App\Notifications\EmployeeResetPasswordNotification;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Spatie\Permission\Traits\HasRoles;

#[Fillable(['first_name', 'last_name', 'username', 'email', 'password', 'role', 'is_active', 'keycloak_subject'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasRoles, HasUuids, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'local_password_set_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function handledCategories(): BelongsToMany
    {
        return $this->belongsToMany(SuggestionCategory::class, 'management_category_assignments', 'user_id', 'category_id')->withTimestamps();
    }

    public function sendPasswordResetNotification($token): void
    {
        $this->notify(new EmployeeResetPasswordNotification($token));
    }
}
