<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class LoginEmployeeRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
            'remember' => ['nullable', 'boolean'],
            'activity' => ['nullable', 'array'],
            'activity.device' => ['nullable', 'string', 'max:255'],
            'activity.location_status' => ['nullable', 'in:granted,denied,unavailable'],
            'activity.latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'activity.longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'activity.accuracy_meters' => ['nullable', 'numeric', 'min:0', 'max:100000'],
        ];
    }
}
