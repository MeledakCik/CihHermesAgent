// Turns docs/kebijakan-privasi.md into the public page served by the backend.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {micromark} from 'micromark'
const body=micromark(await readFile(new URL('../docs/kebijakan-privasi.md',import.meta.url),'utf8'))
await mkdir(new URL('../backend/public/',import.meta.url),{recursive:true})
await writeFile(new URL('../backend/public/privacy.html',import.meta.url),`<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kebijakan privasi Cik Hermes</title>
<style>:root{color-scheme:light dark}body{max-width:42rem;margin:0 auto;padding:2.5rem 1.25rem 4rem;font:1rem/1.65 "Segoe UI",system-ui,sans-serif}h1{font-size:1.7rem;line-height:1.25}h2{margin-top:2rem;font-size:1.15rem}li{margin:.4rem 0}</style></head>
<body>
${body}
</body></html>
`)
