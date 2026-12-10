# Pembuatan password lokal melalui reset email

## Tujuan

Membantu akun yang belum memiliki password lokal untuk membuatnya melalui
tautan reset yang dikirim ke email akun.

## Rancangan

Login langsung tanpa password selalu ditolak. Form login menjelaskan bahwa
pengguna yang belum memiliki password harus memilih “Lupa password”, memasukkan
email, lalu membuat password dari tautan reset.

Reset password melalui email digunakan baik untuk pembuatan password pertama
maupun penggantian password. Akun dengan username salah, role tidak sesuai, atau
password salah tetap menerima pesan login generik.
