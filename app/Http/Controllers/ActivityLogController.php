<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActivityLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasRole('super_admin'), 403);

        return response()->json([
            'activity_logs' => ActivityLog::query()
                ->latest()
                ->limit(100)
                ->get([
                    'id',
                    'username',
                    'event',
                    'ip_address',
                    'device',
                    'location_status',
                    'latitude',
                    'longitude',
                    'accuracy_meters',
                    'created_at',
                ]),
        ]);
    }
}
