# Satu DSI sebagai login utama

## Tujuan

Menjadikan Satu DSI sebagai cara masuk utama untuk Karyawan dan Management,
dengan login username/password lokal sebagai pilihan cadangan yang jelas.

## Pendekatan yang dipilih

Terapkan pola yang sama pada kedua portal: tombol “Masuk dengan Satu DSI”
menjadi aksi utama. Form login lokal tidak tampil pada awal halaman dan dibuka
melalui tombol “Gunakan login langsung”.

Pendekatan ini dipilih agar pengguna tidak keliru memasukkan password lokal ke
halaman Satu DSI, tanpa menghapus akses untuk akun yang memang membutuhkan
login lokal.

## Rancangan

Halaman awal menampilkan penjelasan singkat bahwa Satu DSI memakai akun DSI.
Tombol utama membuka redirect Satu DSI. Tombol sekunder membuka form login
lokal pada halaman yang sama. Form lokal mempertahankan fungsi lupa password,
validasi, tombol masuk, dan tautan navigasi yang sudah ada.

Karyawan dan Management memakai istilah serta urutan aksi yang setara, dengan
warna dan gaya visual portal masing-masing tetap dipertahankan. Tidak ada
perubahan pada endpoint autentikasi atau data akun.

## Batasan

Perubahan ini tidak mengganti username lokal menjadi email, tidak mengubah
password, dan tidak menghapus login lokal.
