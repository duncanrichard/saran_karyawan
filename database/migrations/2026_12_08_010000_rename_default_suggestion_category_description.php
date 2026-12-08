<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('suggestion_categories')
            ->where('name', 'Lainnya')
            ->where('description', 'Saran yang belum sesuai kategori lain.')
            ->update(['description' => 'Suara yang belum sesuai kategori lain.']);
    }

    public function down(): void
    {
        DB::table('suggestion_categories')
            ->where('name', 'Lainnya')
            ->where('description', 'Suara yang belum sesuai kategori lain.')
            ->update(['description' => 'Saran yang belum sesuai kategori lain.']);
    }
};
