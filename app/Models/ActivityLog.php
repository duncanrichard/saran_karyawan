<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class ActivityLog extends Model
{
    use HasUuids;

    protected $fillable = [
        'user_id',
        'username',
        'event',
        'ip_address',
        'user_agent',
        'device',
        'location_status',
        'latitude',
        'longitude',
        'accuracy_meters',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'accuracy_meters' => 'float',
        ];
    }

    public static function recordLogin(User $user, Request $request, array $activity = []): void
    {
        static::create([
            'user_id' => $user->id,
            'username' => $user->username,
            'event' => 'login',
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'device' => $activity['device'] ?? null,
            'location_status' => $activity['location_status'] ?? 'unavailable',
            'latitude' => $activity['latitude'] ?? null,
            'longitude' => $activity['longitude'] ?? null,
            'accuracy_meters' => $activity['accuracy_meters'] ?? null,
        ]);
    }
}
