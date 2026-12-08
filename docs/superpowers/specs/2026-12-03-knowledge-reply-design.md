# Balasan tiket dari Knowledge

## Tujuan

Mempercepat management menjawab tiket berulang dengan mengirim jawaban dari artikel Knowledge yang sudah ada, tanpa mengubah isi artikel maupun membuka editor manual pada alur ini.

## Pendekatan yang dipilih

Management mencari artikel Knowledge dari semua kategori berdasarkan kata kunci, memilih satu artikel, lalu mengirim jawabannya apa adanya sebagai respons baru. Pendekatan ini dipilih agar Knowledge yang relevan tetap dapat digunakan ketika kategori artikel dan tiket berbeda; menyalin isi ke editor dan mengubah artikel sumber tidak termasuk cakupan.

## Perilaku

- Modal tiket menampilkan pencarian artikel Knowledge lintas kategori berdasarkan kata kunci.
- Hasil memuat judul dan pertanyaan agar management dapat mengenali artikel yang tepat.
- Tombol kirim memakai isi jawaban artikel sebagai body pesan baru, lalu menutup modal seperti pengiriman respons biasa.
- Balasan manual yang sudah ada tetap tersedia dan tidak berubah.
- Artikel sumber tidak dimodifikasi, dan tidak ada Knowledge baru yang dibuat dari pengiriman ini.

## Keamanan dan data

- Endpoint khusus management hanya dapat dipakai setelah akses terhadap tiket diverifikasi, lalu mencari seluruh artikel Knowledge berdasarkan kata kunci.
- Hak akses tiket management dan super admin tetap mengikuti pemeriksaan tiket yang ada.
- Pengiriman tetap melalui endpoint respons yang sama sehingga notifikasi karyawan dan pencatatan pesan konsisten.

## Pengujian

- Uji management dapat menemukan dan mengirim artikel Knowledge dari kategori mana pun ketika kata kunci cocok.
- Uji management tetap tidak dapat mencari atau mengirim respons pada tiket di luar cakupan aksesnya.
- Uji isi balasan tersimpan sama dengan jawaban artikel dan artikel sumber tidak berubah.
