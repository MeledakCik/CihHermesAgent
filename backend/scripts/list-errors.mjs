// Most frequent crash reports. Usage: npm run build && node --env-file=.env.local scripts/list-errors.mjs
import {archive} from '../.build/lib/training.js'
const db=archive()
if(!db)throw Error('Turso belum dikonfigurasi.')
for(const r of await db.listReports())console.log([r.hits+'x','v'+r.version,r.kind,r.name,r.code||'-',r.os,new Date(r.last).toISOString().slice(0,10),r.frames[0]||'-'].join('  '))
