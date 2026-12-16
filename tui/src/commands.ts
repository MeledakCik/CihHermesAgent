export const COMMANDS = [
  {name: '/help', help: 'Daftar perintah dan tombol'},
  {name: '/baru', help: 'Mulai percakapan baru'},
  {name: '/riwayat', help: 'Buka percakapan lama (sama dengan di app)'},
  {name: '/status', help: 'Model, mode, folder, dan akun'},
  {name: '/jadwal', help: 'Lihat tugas terjadwal'},
  {name: '/bersih', help: 'Bersihkan layar'},
  {name: '/keluar', help: 'Tutup terminal Cik Hermes'},
]

export function complete(draft: string) {
  if (!draft.startsWith('/') || draft.includes(' ')) return null
  const hits = COMMANDS.filter(c => c.name.startsWith(draft))
  return hits.length === 1 ? hits[0].name + ' ' : null
}
