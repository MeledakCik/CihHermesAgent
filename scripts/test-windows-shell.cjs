// Check the actual approved command path outside the parallel training run on Windows.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const toolkit=require('../electron/toolkit.cjs')

test('PowerShell observes the selected working directory and receives no private app variables',{skip:process.platform!=='win32'},async t=>{
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'cik shell '))
  t.after(()=>fs.rm(folder,{recursive:true,force:true,maxRetries:3}))
  await fs.writeFile(path.join(folder,'check.txt'),'siap')
  const key='CIKHARMES_SHELL_TEST_MARKER',before=process.env[key]
  process.env[key]='should-not-reach-the-shell'
  t.after(()=>{if(before===undefined)delete process.env[key];else process.env[key]=before})
  const command="if ($env:CIKHARMES_SHELL_TEST_MARKER) { exit 17 }; Write-Output ([IO.File]::ReadAllText('check.txt'))"
  let approvals=0
  const output=await toolkit.call('shell.run',{command},{
    folder,agent:true,signal:AbortSignal.timeout(75000),timeout:60000,
    ask:async card=>{
      assert.equal(card.kind,'terminal')
      assert.equal(card.detail,command)
      approvals++
      return true
    },
  })
  assert.equal(approvals,1)
  assert.equal(output,'Kode 0\nsiap')
})
