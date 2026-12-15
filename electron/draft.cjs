// The answer as it is being written. The app's own control lines never reach the screen.
const held=/(?:^|\n)[ \t]*(?:CIK_(?:TOOL|CALL)\b[\s\S]*|C(?:I(?:K(?:_[A-Z]{0,4})?)?)?)$/
const visible=text=>String(text||'').replace(/(?:^|\n)[ \t]*CIK_(?:TOOL|CALL)\b[\s\S]*$/,'').replace(held,'').trimEnd()
// Sends at most one update per gap, with the latest text.
function createDraft(send,gap=80){
  let text='',shown='',timer
  function flush(){
    clearTimeout(timer)
    timer=undefined
    const next=visible(text)
    if(next&&next!==shown){shown=next;send(next)}
  }
  return {
    add(part){text+=part;timer??=setTimeout(flush,gap)},
    replace(next){text=next;timer??=setTimeout(flush,gap)},
    stop(){clearTimeout(timer);timer=undefined},
    get text(){return visible(text)},
  }
}
// What the user keeps when a run ends early: the text so far and a clear way to go on.
const unfinished=(text,reason)=>text+'\n\n---\n_Jawaban berhenti di sini. '+reason+' Ketik **lanjutkan** untuk meneruskan._'
module.exports={createDraft,visible,unfinished}
