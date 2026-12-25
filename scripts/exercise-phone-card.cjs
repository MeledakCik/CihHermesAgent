// The permission cards for a phone, in the real window with a stand-in phone. Every kind of card must be drawn, and
// its buttons must answer. Run: node scripts/smoke-workbench.cjs --phone-card-only
const assert=require('node:assert/strict')
const path=require('node:path')
let missing=false
function prepare(root){
  const adb=require(path.join(root,'adb.cjs')),{createStandin}=require('./phone-training/standin-adb.cjs')
  const phone=createStandin({speed:0.01,overlay:false})
  phone.battery??=async()=>'level: 64\nscale: 100\n'
  adb.locate=()=>missing?'':process.execPath
  adb.createAdb=()=>phone
  adb.install=async()=>{throw Error('Tes ini tidak mengunduh apa pun.')}
}
async function run({js,until}){
  await js('window.hermes.saveSettings({mode:"agent",provider:"auto"})')
  await js('location.reload()').catch(()=>{});await new Promise(done=>setTimeout(done,1500))
  await until(()=>js('!!document.querySelector(".composer-wrap textarea")'),'composer')
  const ask=async(text,title,button)=>{
    await until(()=>js('!document.querySelector(".composer-wrap textarea")?.disabled'),'composer ready')
    await js('(()=>{const el=document.querySelector(".composer-wrap textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(el,'+JSON.stringify(text)+');el.dispatchEvent(new Event("input",{bubbles:true}))})()')
    await new Promise(done=>setTimeout(done,200))
    await js('document.querySelector(".composer-wrap textarea").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}))')
    await until(()=>js('!!document.querySelector(".operation footer button,.screen-failed")'),'card for '+text)
    assert.equal(await js('!!document.querySelector(".screen-failed")'),false,'the window stopped on the card for: '+text)
    assert.match(await js('document.querySelector(".operation header").innerText'),title)
    assert.ok(await js('!!document.querySelector(".operation header svg")'),'the card has an icon')
    await js('Array.from(document.querySelectorAll(".operation footer button")).find(b=>b.innerText.trim()==='+JSON.stringify(button)+').click()')
    await until(()=>js('!document.querySelector(".operation")'),'card answered')
    await new Promise(done=>setTimeout(done,700))
    return js('Array.from(document.querySelectorAll(".message.assistant")).at(-1).innerText')
  }
  missing=true
  assert.match(await ask('cek baterai hp',/Unduh adb/,'Batal'),/Tanpa adb/)
  missing=false
  assert.match(await ask('cek baterai hp',/Periksa baterai HP/,'Batal'),/dibatalkan/)
  assert.doesNotMatch(await ask('cek baterai hp',/Periksa baterai HP/,'Periksa'),/dibatalkan/)
  assert.match(await ask('aplikasi apa saja yang ada di hp',/daftar aplikasi HP/,'Batal'),/dibatalkan/)
  console.log('PASS: phone cards are drawn and answered, also when adb is not there yet')
}
module.exports={prepare,run}
