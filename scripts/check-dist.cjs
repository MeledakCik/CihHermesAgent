// An installer built without .env and .env.local has no account sign-in, so stop before packing one.
const fs=require('node:fs'),path=require('node:path')
const dir=path.join(__dirname,'..','dist','assets')
const text=fs.readdirSync(dir).filter(f=>f.endsWith('.js')).map(f=>fs.readFileSync(path.join(dir,f),'utf8')).join('\n')
if(!/https:\/\/[a-z0-9]{20}\.supabase\.co/.test(text)){console.error('dist has no Supabase address: copy .env and .env.local here, then build again.');process.exit(1)}
