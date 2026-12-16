// The real terminal UI against the running app: closed at first, one task with a card answered from the terminal, then closed again.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const bundle=path.join(__dirname,'..','tui','dist','cik.mjs')
module.exports.prepare=({tmp})=>{process.env.CIKHERMES_TUI_FILE=path.join(tmp,'tui.json')}
module.exports.run=async({js,until,delay,first})=>{
  const pty=require('node-pty'),node=require('node:child_process').spawnSync('where.exe',['node'],{encoding:'utf8'}).stdout.split(/\r?\n/)[0].trim()
  assert.ok(fs.existsSync(bundle),'run npm run build:tui first')
  const open=()=>{const env={...process.env};delete env.ELECTRON_RUN_AS_NODE
    const term=pty.spawn(node,[bundle],{cols:110,rows:45,cwd:first,env}),state={out:'',ended:false,term}
    term.onData(d=>{state.out+=d});term.onExit(()=>{state.ended=true})
    state.text=()=>state.out.replace(/\x1b\][^\x07]*\x07/g,'').replace(/\x1b\[[0-9;?]*[A-Za-z]/g,'')
    return state}
  const type=async(t,text)=>{t.term.write(text);await delay(400);t.term.write('\r')}
  assert.equal(fs.existsSync(process.env.CIKHERMES_TUI_FILE),false,'terminal access must start switched off')
  const refused=open();await until(()=>refused.ended,'terminal refused');assert.match(refused.text(),/Belum tersambung/)
  assert.equal((await js('window.hermes.terminalAccess("open").then(()=>"opened",e=>e.message)')).includes('Aktifkan dulu'),true)
  assert.deepEqual(await js('window.hermes.terminalAccess("on")'),{on:true,node:true})
  await until(()=>fs.existsSync(process.env.CIKHERMES_TUI_FILE),'terminal pipe')
  const t=open(),file=path.join(first,'dari-terminal.md')
  try{
    await until(()=>/Tanya apa saja/.test(t.text()),'terminal ready')
    // The y typed as part of the next message must not answer the card.
    await type(t,'tulis file dari-terminal.md: halo dari terminal')
    await until(()=>/minta izin/.test(t.text()),'terminal card')
    t.term.write('y');t.term.write('\r');await delay(500)
    assert.equal(fs.existsSync(file),false,'an early key must not approve')
    await delay(900);t.term.write('\r');await delay(500)
    assert.equal(fs.existsSync(file),false,'Enter must not approve')
    t.term.write('y')
    await until(()=>fs.existsSync(file),'file written after y')
    assert.match(fs.readFileSync(file,'utf8'),/halo dari terminal/)
    await delay(1500)
    const before=t.out.length
    await type(t,'tulis file ditolak.md: jangan')
    await until(()=>/minta izin/.test(t.out.slice(before)),'second card')
    await delay(1200);t.term.write('n');await delay(1500)
    assert.equal(fs.existsSync(path.join(first,'ditolak.md')),false)
    assert.deepEqual((await js('window.hermes.terminalAccess("off")')).on,false)
    await until(()=>/Terputus dari app/.test(t.text()),'terminal cut off')
    assert.equal(fs.existsSync(process.env.CIKHERMES_TUI_FILE),false)
  }catch(error){console.error(t.text().slice(-3000));throw error}finally{t.term.kill()}
  console.log('PASS Cik Hermes in the terminal: off by default, its own answer for each card, and cut off when switched off')
}
