# Raystudio

## Operator jarak jauh

1. Buka aplikasi photobooth melalui HTTPS, buka kamera, dan atur template.
   Di perangkat photobooth pilih **Operator Jarak Jauh**, lalu **Aktifkan
   Operator**. Salin tautan rahasia dan kirim hanya kepada operator tepercaya.
2. Buka tautan tersebut di laptop atau HP operator. Beberapa operator dapat
   terhubung sekaligus. Tekan **Mulai Foto** untuk menjalankan sesi otomatis.
   Foto satuan dan hasil photobooth muncul setelah sesi selesai; keduanya dapat
   dicetak atau diunduh pada perangkat operator.
3. Biarkan halaman photobooth tetap terbuka dan kamera aktif. Gunakan
   **Putuskan Semua Operator** untuk mengakhiri akses. Membuka koneksi baru
   menghasilkan tautan baru.

Foto dikirim langsung antarbrowser melalui WebRTC dan tidak disimpan di
Supabase. Supabase Realtime hanya meneruskan sinyal koneksi yang dienkripsi;
siapa pun yang memiliki tautan dapat mengendalikan sesi dan melihat hasil.
Koneksi menggunakan STUN dan relay TURN publik sebagai fallback agar dapat
bekerja di jaringan yang berbeda. Untuk penggunaan tetap atau jaringan
ketat, isi `operatorTurnServers` pada `supabase-config.js` dengan TURN server
berdasarkan kredensial penyedia Anda. Kedua perangkat membutuhkan internet.
Pilih ukuran kertas dan pengaturan printer pada dialog cetak perangkat operator.

## Melihat foto dalam layar penuh

Pada layar penuh kamera, klik foto di samping untuk melihatnya dalam ukuran
besar. Gunakan tombol panah untuk berpindah foto, atau **Ambil Ulang Foto Ini**
untuk memilih slot tersebut sebelum menekan tombol jepret. Slot kosong tetap
dapat dipilih langsung.

Setelah semua foto diambil, hasil photobooth otomatis ditampilkan tanpa keluar
dari layar penuh. Tutup pratinjau untuk kembali memotret; tombol **Lihat Hasil
Photobooth** di samping membukanya kembali.

## Mencetak beberapa hasil

Pada pratinjau hasil, pilih ukuran kertas dan **Jumlah hasil per lembar** untuk
mencetak salinan hasil yang sama. Untuk hasil berbeda, tekan **Tambahkan hasil
ini ke pilihan cetak**, lakukan sesi foto berikutnya, lalu tambahkan hasilnya.
Hingga delapan hasil dapat dipilih atau dihapus; pilihan hanya tersimpan selama
halaman terbuka. Menu **Isi lembar cetak** beralih antara hasil pilihan dan
salinan hasil saat ini.

Pratinjau lembar menunjukkan susunan yang akan dicetak tanpa memotong gambar.
Pada cetak salinan, hasil dengan rasio berbeda disesuaikan dalam kotak yang
mengikuti rasio hasil. Pilih kertas dan orientasi yang sesuai serta skala 100% di
dialog printer. Area yang tidak dapat dicetak bergantung pada printer; gunakan
pencetakan tanpa tepi jika tersedia. Unduhan PNG/JPG tetap berisi satu hasil.

Setiap hasil pilihan dapat diberi ukuran lebar dan tinggi manual dalam cm.
Ukuran awal diisi otomatis, lalu dapat diubah satu per satu. Foto dipaskan ke
kotak ukuran tanpa dipotong; ukuran yang tidak muat pada kertas akan ditandai
dan pencetakan dinonaktifkan sampai ukuran atau kertas disesuaikan.

## Tema PNG di Supabase Storage

Menu **Tambah Tema** dapat menyimpan bingkai PNG transparan sebagai overlay di
Supabase Storage. Warna, logo, dan daftar tema tetap tersimpan di browser pada
perangkat ini. Untuk PNG dengan area foto transparan yang tertutup, cukup besar,
dan mendekati persegi panjang, foto ditempatkan otomatis pada area tersebut
dan dipotong di tengah tanpa distorsi. Pilih jumlah foto yang sama dengan jumlah
area terdeteksi. Tepi transparan di luar desain dipangkas pada hasil akhir;
desain PNG digunakan tanpa tambahan logo atau footer otomatis. PNG tanpa area
foto yang terdeteksi tetap memakai tata letak foto biasa.

Warna latar, teks, aksen, dan gaya bingkai hasil mengikuti tema yang dipilih.
Warna latar dan teks masih dapat diubah pada pengaturan dekorasi; memilih tema
lain akan menerapkan warna tema tersebut. PNG overlay tidak diwarnai ulang.

1. Buat proyek Supabase dan bucket Storage **public**, misalnya `theme-frames`.
   Batasi jenis file bucket ke `image/png` dan atur batas ukuran sesuai kebutuhan.
2. Tambahkan policy Storage untuk mengizinkan role `anon` melakukan **INSERT**
   pada folder `frames` di bucket tersebut. Contoh melalui SQL Editor (ganti
   `theme-frames` jika nama bucket berbeda):

   ```sql
   create policy "Anonymous theme PNG uploads"
   on storage.objects for insert to anon
   with check (
     bucket_id = 'theme-frames'
     and (storage.foldername(name))[1] = 'frames'
   );
   ```

3. Di menu **Tambah Tema**, pilih PNG lalu simpan tema. **Supabase Storage**
   adalah penyimpanan bawaan; URL proyek, anon key, dan nama bucket
   (`frame_photobooth`) tertanam di `SUPABASE_CONFIG` pada `supabase-config.js`. Ubah
   nilai tersebut jika berpindah proyek atau bucket. Jalankan aplikasi melalui
   HTTPS atau localhost.

Bucket public membuat gambar dapat dibaca siapa pun yang memiliki URL-nya.
Policy unggah anonim berarti siapa pun yang mengetahui konfigurasi proyek
dapat mengunggah ke folder tersebut dan berpotensi menghabiskan kuota; gunakan
proyek khusus, batas ukuran dan pemantauan, atau jangan aktifkan policy ini
jika risiko tersebut tidak dapat diterima. Jangan pernah memasukkan secret key
atau service_role key. Anon key bersifat publik dan terlihat di kode situs.
Daftar tema disimpan di localStorage, tidak tersinkron antarperangkat.

Menghapus tema dari aplikasi hanya menghapus daftar lokal, bukan file di
Supabase. Hapus file yang tidak dibutuhkan melalui dashboard Supabase. Export
JSON hanya menyimpan URL PNG Supabase; gambar tetap membutuhkan bucket publik
dan koneksi internet pada perangkat tujuan.

## Tema bersama antarperangkat (password admin)

Tema dengan penyimpanan **Supabase** disimpan di tabel `themes` dan dimuat
otomatis di semua perangkat. Menambah atau menghapus tema bersama memerlukan
password admin yang diperiksa di database (hash bcrypt, bukan di kode situs).

1. Buka [supabase/themes.sql](supabase/themes.sql), ganti `GANTI_PASSWORD_ANDA`,
   lalu jalankan di Supabase SQL Editor. Jalankan ulang dengan password baru untuk
   mengganti password.
2. Tema dengan pilihan **Perangkat ini saja** tetap lokal dan tanpa password.

Password hanya melindungi tabel `themes`. Policy unggah anonim ke bucket Storage
tetap terbuka untuk folder `frames/`.
