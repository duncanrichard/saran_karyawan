<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

class StoreSuggestionRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if (! $this->filled('client_request_id')) {
            $this->merge(['client_request_id' => (string) Str::uuid7()]);
        }

        if (is_string($this->input('is_anonymous'))) {
            $value = strtolower($this->input('is_anonymous'));

            if (in_array($value, ['true', 'false'], true)) {
                $this->merge(['is_anonymous' => $value === 'true']);
            }
        }

        if (is_string($this->input('details'))) {
            $details = preg_replace('/<div\\b[^>]*>/i', '<p>', $this->input('details'));
            $details = preg_replace('/<\\/div>/i', '</p>', $details);
            $details = strip_tags($details, '<p><br><strong><b><em><i><ul><ol><li>');
            $details = preg_replace('/<(p|br|strong|b|em|i|ul|ol|li)\\b[^>]*>/i', '<$1>', $details);

            $this->merge(['details' => trim(strip_tags($details)) === '' ? '' : $details]);
        }
    }

    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'client_request_id' => ['required', 'uuid'],
            'category_id' => ['required', 'uuid', 'exists:suggestion_categories,id'],
            'title' => ['required', 'string', 'max:120'],
            'details' => ['required', 'string', 'max:2000'],
            'is_anonymous' => ['required', 'boolean'],
            'attachment' => ['nullable', 'file', 'max:5120', 'mimes:pdf,doc,docx,png,jpg,jpeg'],
        ];
    }
}
