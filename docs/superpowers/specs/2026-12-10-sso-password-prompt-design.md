# Prompt password lokal SSO

## Tujuan

Menjelaskan bahwa password sistem hanya dipakai untuk login langsung ke Swara
Karyawan, bukan untuk Keycloak, dan membolehkan pengguna melewati pembuatannya.

## Pilihan yang dipilih

1. **Lewati per sesi, dipilih.** Pengguna dapat masuk ke aplikasi tanpa membuat
   password lokal. Pada login SSO berikutnya, halaman ini ditampilkan lagi
   selama password lokal belum dibuat.
2. **Lewati permanen.** Menghilangkan prompt pada login berikutnya, tetapi dapat
   membuat pengguna lupa bahwa login langsung belum tersedia.

## Rancangan

Halaman password SSO menyatakan kegunaan password dengan bahasa sederhana:
password ini hanya diperlukan untuk masuk langsung ke Swara Karyawan jika
Keycloak tidak digunakan. Password Keycloak tidak disimpan atau diubah.

Tombol utama tetap menyimpan password lokal. Tombol sekunder “Lewati untuk
sekarang” kembali ke halaman utama pada sesi aktif tanpa mengubah data akun.
Callback SSO tetap mengarahkan akun tanpa password lokal ke halaman ini pada
setiap login berikutnya.

## Batasan

Tidak ada perubahan pada password Keycloak, password akun yang sudah dibuat,
atau proses login lokal yang ada.
