# Login hybrid Keycloak

## Tujuan

Menambahkan login Keycloak bagi Karyawan dan Management tanpa menghapus form
username/password lokal yang sudah ada. Satu akun lokal yang aktif dan sudah
terverifikasi tetap menjadi sumber otorisasi role aplikasi.

## Cakupan

- Halaman login Karyawan menampilkan aksi masuk dengan Keycloak di samping
  form lokal.
- Halaman login Management menampilkan aksi masuk dengan Keycloak di samping
  form lokal.
- Permintaan SSO menyimpan halaman asal (`/` atau `/management/login`) di
  session dengan nilai yang dibatasi pada dua tujuan tersebut.
- Callback Keycloak mencari akun berdasarkan subject Keycloak atau email. Jika
  belum ada, sistem membuat akun lokal aktif ber-role `employee`.
- Akun yang baru dibuat melalui Keycloak wajib membuat password lokal pada
  redirect pertama setelah autentikasi SSO.
- Super Admin dapat menetapkan akses Management, role khusus, permission, dan
  kategori lewat menu akun yang telah ada. Akses tersebut tetap berlaku saat
  pengguna masuk melalui Keycloak.
- Callback mengarahkan Karyawan ke `/` dan Management/Super Admin ke
  `/management` setelah role lokal diperiksa.
- Pesan kegagalan SSO kembali ke halaman asal, bukan selalu ke halaman
  Karyawan.
- Pengujian mencakup redirect, callback, dan penolakan akses role yang tidak
  sesuai.

## Di luar cakupan

- Penghapusan login lokal, registrasi, OTP, atau reset password.
- Perubahan konfigurasi realm/client Keycloak di server identitas.

## Pendekatan

1. **Hybrid dengan callback bersama — dipilih.** Tambahkan parameter tujuan
   yang tervalidasi pada redirect, pertahankan satu client OAuth/PKCE, dan
   tentukan halaman akhir dari role lokal. Ini mempertahankan fallback lokal
   tanpa menggandakan konfigurasi Keycloak.
2. **SSO saja.** Mengurangi mekanisme login, tetapi bertentangan dengan
   kebutuhan mempertahankan form username/password.
3. **Client Keycloak terpisah per portal.** Memisahkan kebijakan SSO, tetapi
   memerlukan konfigurasi dan pemeliharaan tambahan yang belum dibutuhkan.

## Rincian rancangan

Route redirect menerima tujuan login yang aman, menyimpannya di session,
kemudian memulai authorization-code flow dengan PKCE yang telah ada. Callback
mengambil subject dan profil pengguna dari Keycloak. Subject tersebut disimpan
pada akun lokal dan menjadi pengenal tetap; email hanya dipakai untuk mencocokkan
akun lokal yang sudah dibuat oleh Super Admin. Jika belum ada akun, sistem
membuat akun aktif dengan role `employee`, username unik, dan password kosong.
Akun baru kemudian diarahkan ke halaman
yang meminta pengguna membuat password lokal sendiri. Password ini tidak
pernah disalin dari Keycloak dan hanya dipakai jika pengguna memilih login
manual pada aplikasi.

Pengguna baru masuk pertama kali melalui portal Karyawan. Setelah itu akun
tampil di menu akun Super Admin untuk diberi akses Management, role khusus,
permission, serta kategori. Hanya akun yang sudah memperoleh role Management
atau Super Admin yang dapat menyelesaikan login melalui portal Management.
Management dan Super Admin menuju `/management`; akun Employee menuju `/`.
Saat SSO gagal, pengguna kembali ke halaman yang memulai proses dengan query
`sso_error`.

Form lokal dan endpoint login yang ada tidak diubah. Tombol Keycloak adalah
tautan biasa agar redirect OAuth tetap merupakan navigasi browser yang aman.
