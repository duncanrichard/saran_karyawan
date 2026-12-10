# Sinkronisasi username Satu DSI

## Tujuan

Menjaga `users.username` agar selalu sama persis dengan username yang dikirim
Satu DSI pada klaim `preferred_username`.

## Pendekatan yang dipilih

Pada setiap callback login Satu DSI, aplikasi memperbarui username akun yang
terhubung dengan username dari Satu DSI. Username tidak lagi diubah menjadi
slug atau diberi suffix otomatis seperti `-2`.

Jika username Satu DSI sudah digunakan oleh akun aplikasi lain, login ditolak
dengan pesan yang meminta administrator menyelesaikan konflik tersebut. Sistem
tidak boleh memilih username alternatif karena hasilnya tidak lagi sama dengan
Satu DSI.

## Rancangan

Callback memerlukan klaim `sub`, `email`, dan `preferred_username`. Setelah
akun ditemukan lewat `keycloak_subject` atau email, aplikasi mengecek apakah
username Satu DSI dimiliki akun lain. Jika tidak, username akun diperbarui
bersama subject saat diperlukan. Akun baru dibuat dengan username persis dari
Satu DSI.

## Batasan

Tidak ada perubahan pada password lokal, role, atau identitas utama
`keycloak_subject`. Login username/password lokal tetap menggunakan nilai
username yang telah disinkronkan.
