// Talks to an Android phone through Google's adb, over a USB cable or Wireless debugging.
// Nothing is installed on the phone: adb only reads the screen's layout, takes pictures and sends taps and keys.
const {execFile}=require('node:child_process')
const {isIPv4}=require('node:net')
const {setTimeout:delay}=require('node:timers/promises')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')

const exe=process.platform==='win32'?'adb.exe':'adb'
const zip={win32:'windows',darwin:'darwin',linux:'linux'}[process.platform]||'windows'
// Google's own download of platform-tools. It is only fetched after the person says yes.
const download='https://dl.google.com/android/repository/platform-tools-latest-'+zip+'.zip'

function candidates(dataDir){
  const home=os.homedir(),list=[]
  if(dataDir)list.push(path.join(dataDir,'platform-tools',exe))
  for(const root of [process.env.ANDROID_HOME,process.env.ANDROID_SDK_ROOT,process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Android','Sdk'),path.join(home,'AppData','Local','Android','Sdk'),path.join(home,'Library','Android','sdk'),path.join(home,'Android','Sdk'),
    // Visual Studio and older SDK installers put it here.
    process.env['ProgramFiles(x86)']&&path.join(process.env['ProgramFiles(x86)'],'Android','android-sdk'),process.env.ProgramFiles&&path.join(process.env.ProgramFiles,'Android','android-sdk')])
    if(root)list.push(path.join(root,'platform-tools',exe))
  for(const dir of String(process.env.PATH||'').split(path.delimiter))if(dir)list.push(path.join(dir,exe))
  return [...new Set(list)]
}
// The adb that is already on this laptop (Android Studio, PATH) or the one Cik Hermes downloaded.
function locate(dataDir,exists=fs.existsSync){return candidates(dataDir).find(file=>exists(file))||''}

function runner(file,{spawn=execFile}={}){
  return (args,{signal,timeout=20000,binary=false,input}={})=>new Promise((resolve,reject)=>{
    const child=spawn(file,args,{signal,timeout,windowsHide:true,maxBuffer:32*1024*1024,encoding:binary?'buffer':'utf8'},(error,stdout,stderr)=>{
      if(error){
        if(error.code==='ENOENT')return reject(Object.assign(Error('adb tidak bisa dijalankan. Buka Pengaturan → Akun & model → HP, lalu unduh adb lagi.'),{fatal:true,phoneLost:true,detail:error.message}))
        if(error.killed&&!signal?.aborted)return reject(Object.assign(Error('HP tidak menjawab selama '+Math.round(timeout/1000)+' detik. Buka kunci HP dan periksa sambungannya, lalu coba lagi.'),{slow:true,detail:error.message}))
        const said=String(stderr||'').trim()||String(stdout||'').trim()
        return reject(Object.assign(Error(said.slice(0,300)||error.message),{code:error.code}))
      }
      resolve(stdout)
    })
    if(input!==undefined){child.stdin.on('error',()=>{});child.stdin.end(input)}
  })
}

// `adb devices -l` → [{serial,state,model,wireless}]
function parseDevices(text){
  return String(text).split(/\r?\n/).slice(1).map(line=>line.trim()).filter(Boolean).map(line=>{
    const [serial,state,...rest]=line.split(/\s+/)
    const info=Object.fromEntries(rest.map(part=>part.split(':')).filter(p=>p.length===2))
    return {serial,state,model:(info.model||serial).replace(/_/g,' '),wireless:/:\d+$|_adb-tls-connect/.test(serial)}
  }).filter(d=>d.serial&&d.state)
}

// Only an address inside the home network, a hotspot or a private VPN: a phone is never looked for on the open internet.
const near=/^(?:10\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/
function address(value){
  const [,ip,port]=/^((?:\d{1,3}\.){3}\d{1,3}):([1-9]\d{1,4})$/.exec(String(value))||[]
  return !!ip&&isIPv4(ip)&&near.test(ip)&&Number(port)<=65535
}
const quote=text=>"'"+String(text).replace(/'/g,"'\\''")+"'"
// `input text` takes ASCII only. %s stands for a space there and nothing escapes it, so a piece always ends after a
// percent sign. Short pieces also keep the phone's input from dropping letters.
function typable(text){
  const value=String(text)
  if(/[^\x20-\x7E]/.test(value))return null
  return (value.match(/[^%]{0,39}%|[^%]{1,40}/g)||[]).map(part=>part.replace(/ /g,'%s'))
}
const keys={kembali:'KEYCODE_BACK',back:'KEYCODE_BACK',beranda:'KEYCODE_HOME',home:'KEYCODE_HOME',terbaru:'KEYCODE_APP_SWITCH',recent:'KEYCODE_APP_SWITCH',enter:'KEYCODE_ENTER',hapus:'KEYCODE_DEL'}

// A USB cable that wobbles makes the phone vanish from adb for a second or two. A command for one phone waits for it once.
const gone=/device '[^']*' not found|device offline|no devices\/emulators found|device still authorizing/i
// What adb says when the phone itself is out of reach, in words the person can act on. Another model cannot help then, so the task ends.
function phoneLost(error){
  const said=String(error?.message||'')
  const text=/cannot connect to daemon|failed to start daemon|smartsocket/i.test(said)?'Layanan adb di laptop tidak mau berjalan. Tutup aplikasi lain yang memakai adb, misalnya Android Studio, lalu coba lagi.'
    :/unauthorized|still authorizing/i.test(said)?'HP belum mengizinkan laptop ini. Buka kunci HP, ketuk Izinkan di pertanyaan USB debugging, lalu coba lagi.'
    :gone.test(said)?'Sambungan ke HP terputus. Periksa kabel USB atau Wi-Fi HP, pastikan USB debugging masih menyala, lalu coba lagi.':''
  return text?Object.assign(Error(text),{fatal:true,phoneLost:true,detail:said}):error
}
function createAdb({file,run=runner(file),pause=(ms,signal)=>delay(ms,undefined,{signal})}){
  // A phone that leaves two commands in a row unanswered is stuck. More tries would only add minutes of waiting.
  const slow=new Map()
  const adb=async(args,opts)=>{
    const phone=args[0]==='-s'?args[1]:''
    for(let i=0;;i++){
      try{const said=await run(args,opts);slow.delete(phone);return said}
      catch(error){
        if(opts?.signal?.aborted)throw error
        if(error.slow){
          slow.set(phone,(slow.get(phone)||0)+1)
          throw slow.get(phone)>1?Object.assign(error,{fatal:true,phoneLost:true}):error
        }
        if(i>=3||args[0]!=='-s'||!gone.test(error.message))throw phoneLost(error)
        // An offline phone usually comes back after adb drops and reopens its connection.
        if(/offline/i.test(error.message))await run(['reconnect','offline'],{timeout:8000}).catch(()=>{})
        await pause(2000,opts?.signal)
      }
    }
  }
  const on=serial=>['-s',serial]
  async function geometry(serial,opts){
    if(shapes.has(serial))return shapes.get(serial)
    const text=String(await adb([...on(serial),'shell','wm size; echo "@@B $(screencap | wc -c)"; dumpsys window | grep -m1 -E "ITYPE_STATUS_BAR.*mInsetsHint"'],opts))
    const size=/Physical size: (\d+)x(\d+)/.exec(text),bytes=Number(/@@B (\d+)/.exec(text)?.[1])
    if(!size||!bytes)throw Error('Ukuran layar HP belum terbaca.')
    const w=Number(size[1]),h=Number(size[2]),header=Math.max(0,bytes-w*h*4)
    const top=Number(/mInsetsHint=Insets\{left=\d+, top=(\d+)/.exec(text)?.[1])||Math.round(h*0.05)
    const shape={w,h,header,top,skip:header+w*4*Math.min(top,Math.round(h*0.1))}
    shapes.set(serial,shape)
    return shape
  }
  return {
    file,
    version:opts=>adb(['version'],opts).then(t=>/version ([\d.]+)/.exec(t)?.[1]||''),
    devices:async opts=>parseDevices(await adb(['devices','-l'],opts)),
    async pair(host,code,opts){
      if(!address(host))throw Error('Alamat pairing harus berbentuk 192.168.x.x:port, seperti yang muncul di HP.')
      if(!/^\d{6}$/.test(String(code)))throw Error('Kode pairing berisi 6 angka.')
      // adb reads the code from its input. As an argument, other programs on this laptop could see it.
      const said=String(await adb(['pair',host],{...opts,input:code+'\n',timeout:30000}).catch(error=>{if(error.phoneLost||opts?.signal?.aborted)throw error;return ''}))
      if(!said.includes('Successfully paired to '+host))throw Object.assign(Error('Pairing gagal. Kodenya mungkin salah atau sudah kedaluwarsa. Buka lagi kode pairing di HP, lalu isi alamat dan kode yang baru.'),{detail:said.replaceAll(String(code),'******').trim().slice(0,200)})
      return host
    },
    async connect(host,opts){
      if(!address(host))throw Error('Alamat harus berbentuk 192.168.x.x:port, dari layar Wireless debugging di HP.')
      const said=await adb(['connect',host],{...opts,timeout:20000})
      if(!/^(?:already )?connected to /m.test(said))throw Object.assign(Error('HP tidak bisa dihubungi di alamat itu. Pastikan HP dan laptop di Wi-Fi yang sama, lalu salin lagi alamat dari layar Wireless debugging karena angkanya bisa berubah.'),{detail:said.trim().slice(0,200)})
      return said.trim()
    },
    disconnect:(host,opts)=>adb(['disconnect',host],opts),
    shell:(serial,command,opts)=>adb([...on(serial),'shell',command],opts),
    // The screen's layout as XML: every text, button and field with its place on the screen.
    async layout(serial,opts){
      let xml=String(await adb([...on(serial),'exec-out','uiautomator','dump','/dev/tty'],{...opts,timeout:25000}).catch(error=>{if(error.fatal)throw error;return ''}))
      if(!xml.includes('<hierarchy')){
        await adb([...on(serial),'shell','uiautomator dump /sdcard/cikhermes_ui.xml'],{...opts,timeout:25000})
        xml=String(await adb([...on(serial),'exec-out','cat','/sdcard/cikhermes_ui.xml'],opts))
        adb([...on(serial),'shell','rm -f /sdcard/cikhermes_ui.xml'],opts).catch(()=>{})
      }
      const start=xml.indexOf('<?xml')>=0?xml.indexOf('<?xml'):xml.indexOf('<hierarchy'),end=xml.lastIndexOf('</hierarchy>')
      if(start<0||end<0)throw Error('Layar HP belum bisa dibaca. Pastikan HP tidak terkunci.')
      return xml.slice(start,end+12)
    },
    screenshot:(serial,opts)=>adb([...on(serial),'exec-out','screencap','-p'],{...opts,binary:true,timeout:25000}),
    async state(serial,opts){
      return readState(String(await adb([...on(serial),'shell',windowState],opts).catch(error=>{if(error.fatal)throw error;return ''})))
    },
    tap:(serial,x,y,opts)=>adb([...on(serial),'shell','input tap '+Math.round(x)+' '+Math.round(y)],opts),
    hold:(serial,x,y,opts)=>adb([...on(serial),'shell','input swipe '+Math.round(x)+' '+Math.round(y)+' '+Math.round(x)+' '+Math.round(y)+' 700'],opts),
    swipe:(serial,from,to,ms=300,opts)=>adb([...on(serial),'shell','input swipe '+[from.x,from.y,to.x,to.y].map(Math.round).join(' ')+' '+ms],opts),
    async type(serial,text,opts){
      const parts=typable(text)
      if(!parts)throw Error('Teks ini punya huruf khusus atau emoji yang belum bisa diketik lewat kabel. Pakai huruf biasa saja.')
      for(const part of parts)await adb([...on(serial),'shell','input text '+quote(part)],opts)
    },
    async key(serial,name,opts){if(!Object.hasOwn(keys,name))throw Error('Tombol HP tidak dikenal.');return adb([...on(serial),'shell','input keyevent '+keys[name]],opts)},
    clear:(serial,count,opts)=>adb([...on(serial),'shell','input keyevent KEYCODE_MOVE_END'+' KEYCODE_DEL'.repeat(Math.min(400,count))],opts),
    async packages(serial,opts){
      const text=String(await adb([...on(serial),'shell','cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER'],opts).catch(()=>''))
      const list=[...new Set([...text.matchAll(/^\s*([\w.]+)\/[\w.$]+\s*$/gm)].map(m=>m[1]))]
      if(list.length)return list
      return String(await adb([...on(serial),'shell','pm list packages'],opts)).split(/\r?\n/).map(l=>l.replace(/^package:/,'').trim()).filter(Boolean)
    },
    async launch(serial,pkg,opts){if(!/^[\w.]+$/.test(pkg))throw Error('Nama aplikasi tidak valid.');return adb([...on(serial),'shell','monkey -p '+pkg+' -c android.intent.category.LAUNCHER 1'],opts)},
    intent:(serial,action,opts)=>adb([...on(serial),'shell','am start -a '+action],opts),
    wake:(serial,opts)=>adb([...on(serial),'shell','input keyevent KEYCODE_WAKEUP'],opts),
    // Faster reading (measured on a TECNO SPARK 20C: a layout dump takes 2.7–2.9 s, a screen hash 0.5 s, an adb call 0.14 s).
    // The hash covers the screen's pixels below the status bar, whose clock and network speed change by themselves.
    geometry,
    // Is the screen still the one that was read? Focus, lock and the pixel hash in one call.
    async glance(serial,opts){
      const {skip}=await geometry(serial,opts)
      const text=String(await adb([...on(serial),'shell',windowState+'; echo "@@H $(screencap | tail -c +'+(skip+1)+' | md5sum)"'],opts))
      return {...readState(text),hash:/@@H (\w{32})/.exec(text)?.[1]||''}
    },
    // The layout, the focus and lock state, small floating windows and two pixel hashes, in one call. The first hash is
    // taken a second into the dump and the second right after it: when they match, the screen held still while it was
    // read, and that hash stands for this layout until the screen changes. The picture stays on the phone in adb's own
    // folder until `strip` reads the rows the layout lost, and is deleted by `strip` or `forget`.
    async snapshot(serial,opts){
      const {skip}=await geometry(serial,opts)
      const hash='tail -c +'+(skip+1)
      const text=String(await adb([...on(serial),'shell',
        '(sleep 1; screencap | '+hash+' | md5sum > '+temp+'.h) & uiautomator dump '+temp+'.xml >/dev/null 2>&1; wait; screencap > '+temp+'.raw; '+
        'echo "@@H $(cat '+temp+'.h) $('+hash+' '+temp+'.raw | md5sum)"; '+windowList+'; echo @@X; cat '+temp+'.xml; rm -f '+temp+'.xml '+temp+'.h'],{...opts,timeout:30000}))
      const [head,xml='']=text.split('@@X')
      const h=/@@H (\w{32})\s+-?\s*(\w{32})/.exec(head)
      const start=xml.indexOf('<?xml')>=0?xml.indexOf('<?xml'):xml.indexOf('<hierarchy'),end=xml.lastIndexOf('</hierarchy>')
      return {...readWindows(head),first:h?.[1]||'',hash:h?.[2]||'',xml:start>=0&&end>0?xml.slice(start,end+12):''}
    },
    // Rows y…y+rows of the picture `snapshot` kept, as RGBA. The picture is deleted afterwards.
    async strip(serial,y,rows,opts){
      const {w,h,header}=await geometry(serial,opts)
      const top=Math.max(0,Math.min(h-1,Math.round(y))),count=Math.max(1,Math.min(h-top,Math.round(rows)))
      const data=await adb([...on(serial),'exec-out','tail -c +'+(header+w*4*top+1)+' '+temp+'.raw | head -c '+w*4*count+'; rm -f '+temp+'.raw'],{...opts,binary:true})
      return data.length===w*4*count?{w,h:count,y:top,rgba:data}:null
    },
    forget:(serial,opts)=>adb([...on(serial),'shell','rm -f '+temp+'.*'],opts),
  }
}
const shapes=new Map(),temp='/data/local/tmp/cikhermes'
const windowState='dumpsys window | grep -E "mCurrentFocus|mDreamingLockscreen|mShowingLockscreen|isStatusBarKeyguard|mAwake"'
const windowList='dumpsys window | grep -E "mCurrentFocus|mDreamingLockscreen|mShowingLockscreen|isStatusBarKeyguard|mAwake|Window #|package=| ty=|frame=|isVisible="'
function readState(text){
  const focus=/mCurrentFocus=Window\{\S+ \S+ ([\w.]+)\/?([\w.$]*)/.exec(text)
  return {pkg:focus?.[1]||'',awake:!/mAwake=false/.test(text),locked:/(?:mShowingLockscreen|isStatusBarKeyguard|mDreamingLockscreen)=true/.test(text)}
}
// `dumpsys window` → the focused window's frame and the small windows other apps float over the screen (chat heads,
// a driver app's bubble). uiautomator only reads the focused window, so these are missing from the layout.
function readWindows(text){
  const state=readState(text),focus=/mCurrentFocus=Window\{(\S+)/.exec(text)?.[1]
  const box=b=>b&&b.slice(1).map(Number)
  let frame=null
  const floating=[]
  for(const block of String(text).split(/\n\s*Window #\d+ /).slice(1)){
    const id=/^Window\{(\S+)/.exec(block)?.[1],pkg=/package=([\w.]+)/.exec(block)?.[1]||''
    const at=box(/\bframe=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(block))
    if(id&&id===focus)frame=at
    if(/ ty=APPLICATION_OVERLAY/.test(block)&&/isVisible=true/.test(block)&&at&&pkg&&pkg!=='com.android.systemui')floating.push({pkg,box:at})
  }
  return {...state,frame,floating}
}

// Downloads Google's platform-tools into the app's own folder. Windows uses its built-in unzip.
async function install(dataDir,{request=fetch,signal,unzip}={}){
  const target=path.join(dataDir,'platform-tools',exe)
  if(fs.existsSync(target))return target
  const response=await request(download,{signal})
  if(!response.ok)throw Error('Unduhan adb gagal ('+response.status+'). Periksa internet, lalu coba lagi.')
  const archive=path.join(dataDir,'platform-tools.zip')
  fs.mkdirSync(dataDir,{recursive:true})
  fs.writeFileSync(archive,Buffer.from(await response.arrayBuffer()))
  try{
    await (unzip||(async(from,to)=>{
      const literal=value=>"'"+String(value).replace(/'/g,"''")+"'"
      const ps='Expand-Archive -LiteralPath '+literal(from)+' -DestinationPath '+literal(to)+' -Force'
      await new Promise((resolve,reject)=>execFile(process.platform==='win32'?'powershell.exe':'unzip',process.platform==='win32'?['-NoProfile','-Command',ps]:['-o',from,'-d',to],{windowsHide:true,signal},e=>e?reject(e):resolve()))
    }))(archive,dataDir)
  }finally{fs.rmSync(archive,{force:true})}
  if(!fs.existsSync(target))throw Error('adb tidak ditemukan setelah diunduh.')
  return target
}

module.exports={readWindows,readState,createAdb,runner,locate,candidates,install,download,parseDevices,typable,keys,address}
