// Signs of an attack per day: how many sources and how often, without who. Usage: npm run build && node --env-file=.env.local scripts/list-signals.mjs
import {archive} from '../.build/lib/training.js'
const db=archive()
if(!db)throw Error('Turso belum dikonfigurasi.')
const names={token:'token palsu',burst:'permintaan beruntun',account:'akun lewat batas',size:'isi terlalu besar',origin:'dari situs lain'}
const rows=await db.listSignals()
if(!rows.length)console.log('Belum ada tanda serangan.')
for(const r of rows)console.log([r.day,(names[r.kind]||r.kind).padEnd(20),r.sources+' sumber',r.hits+' kali'].join('  '))
