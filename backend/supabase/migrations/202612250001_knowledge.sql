-- New and corrected answers about Cik Hermes. Public text only: no user data, keys or code.
-- Needs 202612240001_tools_and_knowledge.sql first.
begin;

insert into public.base_knowledge (id, title, keys, answer) values
  ('hapus-akun', 'Menghapus akun', '["cara|gimana|bagaimana|bisa","hapus akun|menghapus akun|tutup akun|delete akun|hapus akunku","cik hermes|cikhermes|kamu|aplikasi ini|app ini|di sini|disini"]'::jsonb, 'Belum ada tombol hapus akun di aplikasi ini. Yang bisa kamu lakukan sekarang: hapus isinya lewat **Pengaturan → Akun & model → Data proyek → Hapus data cloud**, lalu pilih **Keluar dari akun** di menu akun kiri bawah.'),
  ('chat-disimpan', 'Berapa lama chat disimpan', '["berapa|apa|apakah|cara","chat lama|chatku|chat yang disimpan|riwayat chat","hilang|terhapus|kehapus|berapa lama|berapa banyak"]'::jsonb, 'Chat disimpan di laptop ini sampai kamu menghapusnya, paling banyak 1.000 chat terbaru. Chat yang dihapus tidak bisa dikembalikan. Untuk menyimpan jawaban penting, klik ikon **Simpan jawaban** di bawahnya.')
on conflict (id) do nothing;

update public.base_knowledge set title = 'Mengirim gambar ke chat', keys = '["cara|gimana|bagaimana|format|bisa","lampir|kirim|upload|unggah|baca","foto|gambar|png|jpg|screenshot","cik hermes|cikhermes|kamu|aplikasi ini|app ini|di sini|disini|ke sini|cara lampirin|format gambar|cara lampirkan"]'::jsonb, answer = 'Tulisan di gambar bisa kubaca kalau gambarnya ada di folder proyek: tulis **baca teks di gambar struk.png**. Formatnya PNG, JPG, BMP, GIF, atau TIF sampai 15 MB. Tombol lampiran di kotak chat hanya menerima potongan PNG kecil, 10 sampai 192 piksel, untuk mencari ikon di layar.', updated_at = now()
  where id = 'kirim-foto' and answer = 'Klik tombol lampiran di kotak chat. Untuk gambar, formatnya PNG. Kalau hanya butuh tulisannya, taruh gambar di folder proyek lalu tulis **baca teks di gambar struk.png**. Cara itu menerima PNG, JPG, BMP, GIF, dan TIF sampai 15 MB.';

update public.base_knowledge set title = 'Membaca dokumen', keys = '["cara|gimana|bagaimana|file apa|format apa|bisa","kirim|lampir|baca","pdf|word|excel|dokumen|file apa|lampiran","cara|file apa|format apa|aja|saja"]'::jsonb, answer = 'Lampirkan satu file di kolom chat, lalu tulis yang kamu butuhkan. Yang bisa dibaca: PDF, Word, Excel, PowerPoint, teks, Markdown, CSV, TSV, dan JSON, paling besar 8 MB. Yang diambil 18.000 karakter pertama, dan untuk PDF 20 halaman pertama. File yang lebih panjang lebih baik ditaruh di folder proyek, lalu minta aku membacanya per bagian.', updated_at = now()
  where id = 'baca-dokumen' and answer = 'Lampirkan file di kolom chat, lalu tulis yang kamu butuhkan. Yang bisa dibaca: PDF, Word, Excel, PowerPoint, teks, Markdown, CSV, JSON, dan gambar PNG.';

commit;
