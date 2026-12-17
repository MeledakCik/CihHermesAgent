// A chat's name in the sidebar. It comes from the first message that says what the chat is about: a greeting such as
// "yo" or "bro" waits for a real topic, and fillers ("tolong", "dong", "bro") are left out. Nothing is sent anywhere.
const {smallTalk}=require('./recipes.cjs')

const filler=new Set(('tolong dong donk ya yah yuk ayo nih sih deh kok lah bro bang bos gan cuy coy sis kak min cik hermes woi oi hai halo hi hey '+
  'mohon please pls plis coba boleh bisa bisakah kamu kau lu lo gue gw aku saya mau ingin pengen pengin minta bantu bantuin '+
  'eh hmm oke ok sip nah jadi terus trus abis itu engga enggak nggak ngga ga gak nanya aja doang cuma iseng gapapa gpp tes test gini begini gitu').split(' '))
const lead=/^(?:(?:aku|saya|gue|gw)\s+(?:mau|ingin|pengen|pengin)\s+|(?:bisa|boleh|bisakah|tolong|coba)\s+(?:kamu\s+|bantu\s+)?|minta\s+(?:tolong\s+)?)+/i

// True when a message carries no topic of its own: a greeting, a reaction, or two words of filler.
function empty(text){
  const value=String(text||'').trim()
  if(!value)return true
  if(smallTalk(value,[],'',''))return true
  const words=value.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(Boolean)
  return words.filter(w=>!filler.has(w)).length===0||words.length<=2&&/^(?:engga|enggak|nggak|ga|gak|tidak|iya|ya|ok|oke|nanya|tes|test|coba)/i.test(value)
}

function shorten(text){
  let value=String(text||'').replace(/```[\s\S]*?```/g,' ').replace(/https?:\/\/\S+/g,' ').replace(/[*_`#>]/g,'').replace(/\s+/g,' ').trim()
  value=value.split(/(?<=[.?!])\s|\n/)[0]||value
  value=value.replace(lead,'')
  const words=value.split(' ')
  while(words.length>1&&filler.has(words[0].toLowerCase().replace(/[^\p{L}]/gu,'')))words.shift()
  while(words.length>1&&filler.has(words.at(-1).toLowerCase().replace(/[^\p{L}]/gu,'')))words.pop()
  // "bikinin puisi tentang laut" is named by what is made: "Puisi tentang laut".
  if(words.length>2&&/^(?:bikin(?:in|kan)?|buat(?:in|kan)?|tuliskan|tulisin|carikan|cariin)$/i.test(words[0]))words.shift()
  let title=''
  for(const word of words){if((title+' '+word).trim().length>48)break;title=(title+' '+word).trim()}
  title=(title||words.join(' ').slice(0,48)).replace(/[\s,;:.!?-]+$/,'')
  // A cut never ends on a word that leads somewhere ("… tentang sendirian di").
  title=title.replace(/(?:\s+(?:di|ke|dari|dan|atau|dengan|yang|untuk|buat|tentang|soal|pakai|pada|the|of|to|and|for|with))+$/i,'')
  return title.charAt(0).toUpperCase()+title.slice(1)
}

// messages: [{role,text}]. Falls back to the first message when nothing has a topic yet.
function chatTitle(messages){
  const asked=(messages||[]).filter(m=>m?.role==='user'&&typeof m.text==='string'&&m.text.trim())
  const topic=asked.find(m=>!empty(m.text))
  const text=(topic||asked[0])?.text||''
  const title=shorten(text)
  // One word left from a longer question ("kamu siapa?" → "Siapa") reads worse than the question itself.
  if(!title.includes(' ')&&text.trim().includes(' ')){const plain=text.replace(/\s+/g,' ').trim().replace(/[\s.!]+$/,'').slice(0,48);return plain.charAt(0).toUpperCase()+plain.slice(1)}
  return title||'Percakapan baru'
}

module.exports={chatTitle,empty,shorten}
