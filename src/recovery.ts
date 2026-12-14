// Only rebuild commands from known keys. A new submission still goes through normal approval.
const commands:Record<string,string>={
  'project.files':'daftar file','project.scripts':'daftar skrip','cli.versions':'cek cli',
  'git.status':'status git','git.diff':'ringkas perubahan','git.log':'riwayat git','computer.info':'info komputer',
  build:'build proyek',test:'uji proyek',check:'periksa proyek',lint:'npm run lint',typecheck:'npm run typecheck',
  'test:unit':'npm run test:unit','test:all':'npm run test:all'
}
export function recoveryDraft(rows?:PlanRow[]){
  if(!rows?.some(row=>row.state==='failed'||row.state==='stopped')||
    rows.some(row=>!Object.hasOwn(commands,row.key)||row.state==='active'))return ''
  return rows.filter(row=>row.state!=='done').map(({key,explicit})=>
    explicit&&['build','test','check'].includes(key)?'npm run '+key:commands[key]).join(' lalu ')
}
