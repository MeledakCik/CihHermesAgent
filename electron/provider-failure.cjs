function providerFailure({chosen,detail,code,spawnError,provider,model}){
  const runtime=chosen==='codex'?'Codex CLI':'Hermes'
  const label=({anthropic:'Claude',claude:'Claude',gemini:'Gemini',deepseek:'DeepSeek',nous:'Nous Portal',
    groq:'Groq',openai:'OpenAI',openrouter:'OpenRouter','openai-codex':'ChatGPT di Hermes',local:'Ollama'})[provider] || runtime
  const input=String(detail||'').slice(-32000)
  if(spawnError){
    if(spawnError.code==='ENOENT')return runtime+' belum ditemukan. Periksa koneksi model di Pengaturan.'
    if(spawnError.code==='EACCES')return 'Windows tidak mengizinkan '+runtime+' dijalankan. Periksa lokasi aplikasi.'
    return runtime+' tidak dapat dijalankan. Periksa instalasi di Pengaturan.'
  }
  if(/\b413\b|request too large|payload too large/i.test(input)){
    return 'Permintaan ini lebih besar dari batas '+label+' per menit. Coba permintaan yang lebih pendek, mulai chat baru, atau pilih model lain.'
  }
  if(/(?:HTTP|status|error)\D{0,4}429|rate.limit|quota.exceeded|usage.limit|out of (?:codex|credits)|insufficient.quota|too many requests|resource_exhausted/i.test(input)){
    return 'Batas pemakaian '+label+' tercapai. Pilih model lain atau tunggu kuota pulih. Tool lokal tetap tersedia.'
  }
  if(/resolved without credentials|no (?:api key|endpoint|credentials)|missing (?:credentials|api.key)|api.key (?:is )?(?:missing|required|not set)|no provider configured/i.test(input)){
    return label+' belum dikonfigurasi. Pilih model yang sudah terhubung atau atur koneksinya di Pengaturan.'
  }
  if(/(?:HTTP|status|error)\D{0,4}401|unauthori[sz]ed|invalid.api.key|invalid_grant|token_revoked|token.expired|invalidated oauth token|rejected your sign-in|not logged in|login required/i.test(input)){
    return label+' menolak autentikasi. Periksa akun atau kunci di Pengaturan → Akun & model.'
  }
  if(/model.not.found|unknown model|does not support.*model|unsupported model|not supported (?:when|with)|model.*(?:not available|does not exist|not supported)/i.test(input)){
    const name=typeof model==='string'&&/^[\w./:+-]{1,72}$/.test(model)?' '+model:''
    return 'Model'+name+' tidak tersedia untuk akun ini. Pilih model lain atau gunakan model bawaan.'
  }
  if(/ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|network error|connection (?:failed|refused)|timed? ?out|stream disconnected|fetch failed|(?:status|http)\D{0,4}50[0234]/i.test(input)){
    return 'Koneksi ke '+label+' terputus. Periksa jaringan dan coba lagi.'
  }
  if(/context.length|context.window|too many tokens|prompt is too long/i.test(input))return 'Konteks terlalu panjang. Mulai chat baru atau ringkas permintaan.'
  if(/reasoning.*(?:not supported|unsupported|invalid)|invalid.*reasoning/i.test(input))return 'Tingkat berpikir ini tidak didukung. Pilih Bawaan lalu coba lagi.'
  const reason=Number.isInteger(code)?' (kode '+code+')':''
  return runtime+' berhenti'+reason+'. Periksa koneksi model di Pengaturan lalu coba lagi.'
}
module.exports={providerFailure}
