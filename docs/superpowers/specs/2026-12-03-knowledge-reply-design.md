# Balasan tiket dari Knowledge

## Tujuan

Mempercepat management menjawab tiket berulang dengan mengirim jawaban dari artikel Knowledge yang sudah ada, tanpa mengubah isi artikel maupun membuka editor manual pada alur ini.

## Pendekatan yang dipilih

Management mencari artikel Knowledge yang relevan dengan kategori tiket, memilih satu artikel, lalu mengirim jawabannya apa adanya sebagai respons baru. Pendekatan ini dipilih karena pengguna memilih pengiriman langsung; menyalin isi ke editor dan mengubah artikel sumber tidak termasuk cakupan.

## Perilaku

- Modal tiket menampilkan pencarian artikel Knowledge pada kategori tiket aktif.
- Hasil memuat judul dan pertanyaan agar management dapat mengenali artikel yang tepat.
- Tombol kirim memakai isi jawaban artikel sebagai body pesan baru, lalu menutup modal seperti pengiriman respons biasa.
- Balasan manual yang sudah ada tetap tersedia dan tidak berubah.
- Artikel sumber tidak dimodifikasi, dan tidak ada Knowledge baru yang dibuat dari pengiriman ini.

## Keamanan dan data

- Endpoint khusus management hanya menampilkan artikel pada kategori tiket yang sedang ditangani.
- Hak akses kategori management dan super admin mengikuti pemeriksaan tiket yang ada.
- Pengiriman tetap melalui endpoint respons yang sama sehingga notifikasi karyawan dan pencatatan pesan konsisten.

## Pengujian

- Uji management dapat mengambil dan mengirim artikel Knowledge untuk kategori yang diizinkan.
- Uji management tidak dapat mengambil atau memakai artikel dari kategori lain.
- Uji isi balasan tersimpan sama dengan jawaban artikel dan artikel sumber tidak berubah.
