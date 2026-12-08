# Rekap kata kunci Knowledge

## Tujuan

Manajemen dapat membuka menu khusus untuk melihat kata kunci Knowledge yang paling sering dicari karyawan, sehingga artikel baru atau pembaruan artikel dapat diprioritaskan berdasarkan kebutuhan nyata.

## Pendekatan

1. Rekap di Master Knowledge: menempatkan daftar kata kunci populer dekat pengelolaan artikel. Tidak dipilih karena rekap perlu dapat dibuka melalui menu tersendiri.
2. Menu Laporan Pencarian: menampilkan rekap pada halaman mandiri di sidebar manajemen. Dipilih agar laporan kata kunci tidak tercampur dengan laporan tiket maupun editor Knowledge.

## Rancangan

- Setiap pencarian Knowledge karyawan yang tidak kosong menambah satu hitungan pada kata kunci yang telah dirapikan: spasi berlebih dihapus dan perbedaan huruf besar-kecil digabungkan.
- Penyimpanan hanya berisi kata kunci terstandar, jumlah pencarian, dan waktu terakhir dicari. Identitas karyawan serta riwayat pencarian per orang tidak disimpan.
- Endpoint khusus manajemen mengembalikan maksimal sepuluh kata kunci, diurutkan dari pencarian terbanyak lalu waktu terakhir dicari.
- Sidebar manajemen memiliki menu “Laporan Pencarian”. Halaman tersebut menampilkan kata kunci, jumlah pencarian, dan waktu terakhir dicari. Saat belum ada data, halaman menampilkan status kosong yang jelas.

## Batasan

- Hanya pencarian Knowledge oleh karyawan yang dicatat.
- Pencarian Knowledge untuk membalas tiket oleh management tidak dicatat.
- Tidak ada perubahan pada hasil pencarian Knowledge maupun data artikel yang ada.
