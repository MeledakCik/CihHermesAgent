import {useEffect,useRef,useState} from 'react'
import {Blocks,ChevronRight,Command,Terminal} from 'lucide-react'

type Suggestion={label:string;value:string;hint:string;type:'saved'|'task'|'remote';search:string}
const commands:Suggestion[]=[
  ['Cek kesiapan proyek','Lihat file, skrip npm, dan versi CLI'],
  ['Tinjau perubahan proyek','Periksa status, perubahan, dan riwayat Git'],
  ['Uji proyek sebelum rilis','Periksa kode, uji, lalu build'],
  ['Audit tampilan halaman ini','Periksa struktur dan desain halaman di Browser kerja'],
  ['Buatkan website toko sepatu modern','Buat contoh toko, buka di localhost dan uji keranjang'],
  ['Pilih tab 2 di Chrome','Ganti 2 dengan nomor tab dari kiri'],
  ['Gulir ke bawah di Chrome','Gulir satu layar di tab aktif'],
  ['Ringkas tab aktif di Chrome','Baca poin penting dari halaman yang sedang tampil'],
  ['Cek tugas di tab aktif Chrome','Cari tugas dan tenggat yang terlihat'],
  ['Ringkas situs ','Tambahkan domain dan tulis “di Chrome”'],
  ['Pilih tab ','Tambahkan domain, misalnya “contoh.id di Chrome”'],
  ['Cari penjelasan tentang ','Tambahkan topik riset'],
  ['Daftar tab','Lihat tab yang terbuka'],
  ['Tab baru','Buka halaman kosong'],
  ['Baca halaman ini','Baca petikan halaman aktif'],
  ['Daftar aplikasi','Lihat nama jendela Windows'],
  ['Cek aktivitas saya','Periksa jendela aktif di Windows'],
  ['Buka PowerShell','Terminal proyek interaktif'],
  ['Buka CMD','Command Prompt di panel kerja'],
  ['Lihat layar','Pratinjau sementara layar aktif di perangkat ini'],
  ['Lihat tombol','Kenali tombol dan tautan di Browser kerja'],
  ['Klik tombol ','Tambahkan nama persis tombol untuk meninjaunya'],
  ['Lihat kontrol di Chrome','Kolom dan tombol di tab aktif Chrome'],
  ['Lihat kontrol di aplikasi ','Tambahkan nama aplikasi Windows'],
  ['Ketik "Halo" di Notepad','Ganti teks untuk dokumen kosong di Windows'],
  ['Ketik "Halo" di kolom Catatan di Chrome','Ganti isi dan nama kolom di tab aktif'],
  ['Klik tombol Detail di Chrome','Ganti Detail dengan nama tombol di tab aktif'],
  ['Latihan remote','Latih klik dan ketik di Windows dan Chrome'],
  ['Uji proyek','Tinjau dan jalankan skrip pengujian npm'],
  ['Build proyek','Tinjau dan jalankan npm run build'],
  ['Periksa proyek','Pilih check, typecheck, atau lint berdasarkan hasil sebelumnya'],
  ['Latihan computer use','Uji kontrol pada jendela latihan'],
  ['Ulangi latihan gagal','Jalankan kembali skenario yang belum lulus'],
  ['Cek tools MCP aktif','Lihat server yang terhubung'],
].map(([label,hint])=>({label,value:label,hint,type:'remote',search:label+' '+hint}))

// For people who build software or train Cik Hermes. Typing them in full still works in the simple view.
const technical=new Set(['Cek kesiapan proyek','Tinjau perubahan proyek','Uji proyek sebelum rilis','Audit tampilan halaman ini','Buka PowerShell','Buka CMD','Lihat tombol','Lihat kontrol di Chrome',
  'Lihat kontrol di aplikasi ','Latihan remote','Uji proyek','Build proyek','Periksa proyek','Latihan computer use','Ulangi latihan gagal','Cek tools MCP aktif'])
function suggestions(catalog:ToolCatalog,advanced:boolean):Suggestion[]{
  const tasks=Object.entries(catalog.tasks).map(([id,[label,...aliases]]):Suggestion=>({
    type:'task',label,value:aliases[0],hint:aliases[0],search:[id,label,...aliases].join(' '),
  }))
  const saved=catalog.saved.map(row=>{
    const steps=row.steps.map(id=>catalog.tasks[id]?.[0]||id).join(' → ')
    return {type:'saved' as const,label:row.trigger,value:row.trigger,hint:steps,search:row.trigger+' '+steps}
  })
  return advanced?[...saved,...tasks,...commands]:[...saved,...commands.filter(row=>!technical.has(row.label))]
}

export function ToolPrompt({advanced,draft,folder,onDraft,onSend,inputRef,placeholder}:{
  advanced:boolean;placeholder?:string;draft:string;folder:string;onDraft:(value:string)=>void;onSend:()=>void;inputRef:React.RefObject<HTMLTextAreaElement|null>
}){
  const [focused,setFocused]=useState(false)
  const [dismissed,dismiss]=useState(false)
  const [cursor,move]=useState(0)
  const [data,setData]=useState<{folder:string;rows:Suggestion[]}|null>(null)
  const [failed,setFailed]=useState(false)
  const list=useRef<HTMLDivElement>(null)
  const open=focused&&!dismissed&&/^\/[^/\r\n]{0,90}$/.test(draft)
  const words=draft.slice(1).toLocaleLowerCase('id').trim().split(/\s+/)
  const rows=data?.folder===folder?data.rows.filter(row=>words.every(w=>row.search.toLocaleLowerCase('id').includes(w))):[]
  const selected=Math.min(cursor,rows.length-1)
  useEffect(()=>{
    if(!open)return
    let alive=true
    void window.hermes.workspaceTools('catalog').then(catalog=>{
      if(alive){setData({folder,rows:suggestions(catalog,advanced)});setFailed(false)}
    }).catch(()=>{if(alive)setFailed(true)})
    return ()=>{alive=false}
  },[folder,open,advanced])
  useEffect(()=>{
    if(open&&selected>=0)list.current?.children[selected]?.scrollIntoView({block:'nearest'})
  },[selected,open])
  function pick(row:Suggestion){
    onDraft(row.value)
    move(0)
    dismiss(true)
    inputRef.current?.focus()
  }
  return <>
    {open&&<div className="tool-suggest">
      <header><Command size={13}/> {advanced?'Perintah proyek':'Contoh perintah'} <span>Enter untuk memilih</span></header>
      {!rows.length&&<p>{failed?'Katalog belum tersedia.':!data?'Mencari tool…':'Perintah tidak ditemukan. Tekan Esc untuk kembali ke chat.'}</p>}
      <div className="tool-options" role="listbox" id="tool-options" ref={list} aria-label="Perintah proyek">
        {rows.map((row,i)=><button type="button" key={row.type+row.value} title={row.hint} tabIndex={-1}
          id={'tool-suggestion-'+i} role="option" aria-selected={i===selected} onMouseDown={e=>e.preventDefault()} onClick={()=>pick(row)}>
          {row.type==='saved'?<Blocks size={15}/>:<Terminal size={15}/>}
          <span>{row.label}<small>{row.hint}</small></span>
          {row.type==='saved'&&<em>Tersimpan</em>}<ChevronRight size={13}/>
        </button>)}
      </div>
    </div>}
    <textarea ref={inputRef} aria-label="Pesan untuk Cik Hermes" value={draft} rows={2}
      placeholder={placeholder||(advanced?"Tulis tugas atau ketik / untuk memilih tool…":"Tulis yang kamu butuhkan, atau ketik / untuk contoh…")}
      aria-controls={open?'tool-options':undefined} aria-activedescendant={open&&selected>=0?'tool-suggestion-'+selected:undefined}
      onFocus={()=>setFocused(true)} onBlur={()=>{setFocused(false);setData(null);setFailed(false)}}
      onChange={event=>{move(0);dismiss(false);onDraft(event.target.value)}}
      onKeyDown={event=>{
        if(event.nativeEvent.isComposing||event.shiftKey)return
        if(open){
          if(event.key==='Escape'){event.preventDefault();dismiss(true);return}
          if(rows.length&&(event.key==='ArrowUp'||event.key==='ArrowDown')){
            event.preventDefault()
            move((selected+rows.length+(event.key==='ArrowUp'?-1:1))%rows.length)
            return
          }
          if(event.key==='Enter'||event.key==='Tab'&&selected>=0){
            event.preventDefault()
            if(rows[selected])pick(rows[selected])
            return
          }
        }
        if(event.key==='Enter'){event.preventDefault();onSend()}
      }}/>
  </>
}
