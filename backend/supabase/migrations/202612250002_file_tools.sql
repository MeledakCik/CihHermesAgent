-- New tools and answers of Cik Hermes. Public text only: no user data, keys or code.
-- Needs 202612250001_knowledge.sql first.
begin;

insert into public.tool_catalog (id, title, risk, description, example, input_schema) values
  ('file.hapus', 'Hapus file', 'write', 'Hapus file di proyek dengan memindahkannya ke Recycle Bin. files berisi nama atau pola seperti *.log. Kartu izin menampilkan semua nama file dan menunggu persetujuan, jadi jangan bertanya lewat teks. Tidak menghapus folder.', 'hapus semua file .log', '{"type":"object","properties":{"files":{"type":"array","minItems":1,"maxItems":100,"items":{"type":"string","minLength":1,"maxLength":400}}},"required":["files"],"additionalProperties":false}'::jsonb),
  ('file.pulihkan', 'Kembalikan file', 'write', 'Kembalikan file yang diubah atau dihapus Codex, Copilot, atau Hermes ke cadangan terakhir. files boleh kosong untuk semuanya. Kartu izin menampilkan file yang akan dikembalikan.', 'balikin perubahan terakhir', '{"type":"object","properties":{"files":{"type":"array","maxItems":100,"items":{"type":"string","minLength":1,"maxLength":400}}},"additionalProperties":false}'::jsonb)
on conflict (id) do nothing;

update public.base_knowledge set title = 'Aksi yang selalu ditanyakan', keys = '["bisa|apa|apakah","hapus|kirim|bayar|menghapus","tanpa izin|tanpa ijin|tanpa tanya|tanpa nanya|sendiri|diam-diam"]'::jsonb, answer = 'Tidak lewat tool bawaan. Menghapus, mengirim, mengunggah, membayar, dan menerbitkan selalu menunggu persetujuanmu, termasuk di mode **Akses penuh**. Codex, Copilot, dan Hermes memakai alatnya sendiri: aku minta izin sebelum mereka mulai kalau kamu meminta hapus file, dan mencadangkan file proyek dulu di mode Agent. Kartu izin menutup sendiri sebagai penolakan kalau tidak dijawab dalam 90 detik.', updated_at = now()
  where id = 'hapus-tanpa-izin' and answer = 'Tidak. Menghapus, mengirim, mengunggah, membayar, dan menerbitkan selalu menunggu persetujuanmu, termasuk di mode **Akses penuh**. Kartu izin menutup sendiri sebagai penolakan kalau tidak dijawab dalam 90 detik.';

update public.base_knowledge set title = 'Mengembalikan perubahan file', keys = '["cara|gimana|bagaimana|dimana|di mana|bisa","balikin|kembalikan|undo|batalin|batalkan|pulihkan|mengembalikan","file|perubahan|kode yang|yang kamu ubah"]'::jsonb, answer = 'Ketik **balikin perubahan terakhir**. Sebelum Codex, Copilot, atau Hermes bekerja di mode Agent, file proyek dicadangkan di laptop ini, dan kartu izin menunjukkan file yang akan kembali. Cadangan disimpan paling lama 7 hari, 5 yang terbaru per proyek. Yang tidak ikut: file berisi kunci atau sandi, file di atas 50 MB, `node_modules`, `.git`, dan folder hasil build. File yang dihapus lewat tool hapus atau editor ada di Recycle Bin. Untuk perubahan lain, pakai Git: ketik **lihat diff**.', updated_at = now()
  where id = 'balikin-perubahan' and answer = 'Kalau proyeknya memakai Git, ketik **lihat diff** untuk melihat perubahannya, lalu minta aku mengembalikan file tertentu. File yang dihapus lewat editor masuk ke Recycle Bin. Tanpa Git tidak ada riwayat versi, jadi commit dulu sebelum tugas besar.';

commit;
