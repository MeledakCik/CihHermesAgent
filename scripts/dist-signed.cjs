// Builds and signs the installer with a certificate from the Windows certificate store.
// Cloud certificates (for example SimplySign) and USB tokens appear there while their app is connected.
// Usage: set CIK_CERT_SHA1 to the certificate thumbprint, then npm run dist:signed
const {spawnSync}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const root=path.join(__dirname,'..')
const thumbprint=(process.env.CIK_CERT_SHA1||'').replace(/\s/g,'').toUpperCase()
const stop=text=>{console.error(text);process.exit(1)}
if(!/^[A-F0-9]{40}$/.test(thumbprint))stop('Isi CIK_CERT_SHA1 dengan thumbprint sertifikat code signing (40 karakter heksadesimal).')
const ps=(script,env={})=>spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8',windowsHide:true,env:{...process.env,...env}})
const found=ps("$c=Get-Item ('Cert:\\CurrentUser\\My\\'+$env:CIK_CERT) -ErrorAction SilentlyContinue; if($c -and $c.HasPrivateKey -and $c.NotAfter -gt (Get-Date) -and $c.EnhancedKeyUsageList.ObjectId -contains '1.3.6.1.5.5.7.3.3'){'ok'}",{CIK_CERT:thumbprint})
if(found.stdout?.trim()!=='ok')stop('Sertifikat code signing yang masih berlaku tidak ditemukan. Buka aplikasi sertifikatnya dan sambungkan terlebih dahulu.')
const run=(file,args)=>{const r=spawnSync(process.execPath,[file,...args],{cwd:root,stdio:'inherit'});if(r.status!==0)stop('Build berhenti.')}
if(spawnSync('npm run build',{cwd:root,stdio:'inherit',shell:true}).status!==0)stop('Build berhenti.')
run(path.join(__dirname,'build-tui.cjs'),[])
run(path.join(__dirname,'check-dist.cjs'),[])
run(require.resolve('electron-builder/cli.js'),['--win','nsis','--publish','never','-c.forceCodeSigning=true','-c.win.signtoolOptions.certificateSha1='+thumbprint,
  '-c.win.signtoolOptions.signingHashAlgorithms=sha256','-c.win.signtoolOptions.rfc3161TimeStampServer='+(process.env.CIK_TIMESTAMP_URL||'http://time.certum.pl')])
const {version,build}=require('../package.json')
const installer=path.join(root,build.directories.output,'CikHarmes-Agent-Setup-'+version+'.exe')
if(!fs.existsSync(installer))stop('Installer tidak ditemukan.')
const status=ps("$s=Get-AuthenticodeSignature -LiteralPath $env:CIK_FILE; if($s.Status -eq 'Valid' -and $s.TimeStamperCertificate -and $s.SignerCertificate.Thumbprint -eq $env:CIK_CERT){'ok'}else{$s.Status}",{CIK_FILE:installer,CIK_CERT:thumbprint}).stdout?.trim()
if(status!=='ok')stop('Tanda tangan installer belum valid: '+status)
console.log('Installer bertanda tangan siap: '+installer)
