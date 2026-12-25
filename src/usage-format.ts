// 1.234.567 becomes "1,2 jt", like the short numbers people use.
export const short = (value: number) => value < 1000 ? String(value)
  : value < 999_500 ? (value / 1000).toLocaleString('id-ID', { maximumFractionDigits: value < 99_500 ? 1 : 0 }) + ' rb'
  : (value / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: value < 99_500_000 ? 1 : 0 }) + ' jt'
// "Sen 00.00"
export const resetTime = (time: number) => new Date(time).toLocaleDateString('id-ID', { weekday: 'short' }) + ' ' + clock(time)
export const clock = (time: number) => new Date(time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
export const percent = (used: number, limit: number) => limit > 0 ? Math.round(used / limit * 100) : 0

const places: Record<string, string> = { terjadwal: 'Tugas terjadwal', terminal: 'Cik Hermes di terminal', editor: 'Editor kode', hp: 'Perintah dari HP', pelanggan: 'Balasan pelanggan', lain: 'Lainnya' }
export function chatName(id: string, conversations: HermesConversation[]) {
  const chat = conversations.find(row => row.id === id)
  return chat ? { chat, name: chat.title } : { chat: undefined, name: places[id] || 'Chat yang sudah dihapus' }
}
