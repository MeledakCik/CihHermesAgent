// Writes the consented examples as JSONL for training an own model.
// Usage: npm run build && node --env-file=.env.local scripts/export-examples.mjs output.jsonl
import {writeFile} from 'node:fs/promises'
import {archive} from '../.build/lib/training.js'
const file=process.argv[2]
if(!file)throw Error('Sebutkan nama file tujuan.')
const db=archive()
if(!db)throw Error('Turso belum dikonfigurasi.')
const rows=await db.exportExamples()
await writeFile(file,rows.map(r=>JSON.stringify(r)+'\n').join(''),{flag:'wx',mode:0o600})
console.log(rows.length+' contoh ditulis.')
