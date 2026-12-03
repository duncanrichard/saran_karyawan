# Master Knowledge Management

## Tujuan

Management dapat mengelola artikel Knowledge berupa kategori, pertanyaan, dan jawaban tanpa harus membuat tiket baru. Artikel dipakai kembali saat menjawab tiket dan ditampilkan kepada karyawan.

## Pendekatan yang dipilih

Menu **Master Knowledge** tersedia bagi pengguna management dan Super Admin. Management hanya melihat serta mengubah artikel pada kategori yang ditanganinya; Super Admin melihat seluruh artikel dan kategori aktif.

## Perilaku

- Halaman Master Knowledge menampilkan pencarian, filter kategori, dan daftar artikel.
- Form tambah dan edit memuat kategori, judul opsional, pertanyaan, jawaban rich text, serta divisi yang relevan.
- Artikel dapat dihapus setelah konfirmasi.
- Daftar dan form tidak menampilkan kategori di luar wewenang management.
- Artikel yang dibuat atau diubah langsung tersedia untuk pencarian Knowledge pada tiket serta portal karyawan.

## Keamanan dan data

- Endpoint menggunakan hak `ticket.reply` dan pemeriksaan kategori yang sama dengan tiket.
- Management tidak dapat membaca, membuat, mengubah, atau menghapus artikel dari kategori lain.
- Super Admin memiliki akses penuh.
- Penghapusan artikel juga menghapus relasi divisinya melalui foreign key yang sudah ada.

## Pengujian

- Uji CRUD oleh management untuk kategori yang ditangani.
- Uji penolakan akses kategori lain.
- Uji Super Admin dapat melihat seluruh artikel.
