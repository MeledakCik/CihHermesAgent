// Check the Vercel source copy without reading local settings, credentials or build output.
import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const repo = fileURLToPath(new URL('../backend/',import.meta.url))
const deploy = fileURLToPath(new URL('../../CikHarmesBe/',import.meta.url))
const read = async (root,file) => (await readFile(join(root,file),'utf8')).replaceAll('\r\n','\n')
const files = async root => {
  const names = ['package.json','package-lock.json','tsconfig.json','vercel.json','.vercelignore']
  for (const dir of ['api','lib','scripts','public','supabase/migrations']) {
    for (const entry of await readdir(join(root,dir),{withFileTypes:true})) {
      if (entry.isFile() && !entry.name.startsWith('.')) names.push(dir+'/'+entry.name)
    }
  }
  return names.sort()
}
const names = await files(repo)
const desktop = await read(join(repo,'../electron'),'main.cjs')
for (const [,route] of desktop.matchAll(/cikharmes-be\.vercel\.app\/api\/([a-z-]+)/g)) {
  assert.ok(names.includes('api/'+route+'.ts'), 'Missing handler '+route)
}
if (!process.argv.includes('--repo-only')) {
  assert.deepEqual(await files(deploy),names,'Deployment file list differs from backend/')
  const changed = []
  for (const name of names) if (await read(repo,name)!==await read(deploy,name)) changed.push(name)
  assert.equal(changed.length,0,'Deployment sources differ: '+changed.join(', '))
}
console.log('Verified '+names.length+' backend files and desktop routes')
