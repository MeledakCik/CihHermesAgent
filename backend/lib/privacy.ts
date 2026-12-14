// Keep in step with electron/privacy.cjs. scripts/test-v8.cjs runs the same samples through both.
const secretWords=/(?:password|passwd|passcode|sandi|token|cookie|rahasia|secret|credential|api[ _-]?key|authorization|bearer|\botp\b|private key|kunci privat|\bpin\b|kode verifikasi|\bnik\b|\bnim\b|\bnpwp\b|rekening|kartu kredit|no(?:mor)? (?:hp|wa|telepon|ktp))/i
const secretShapes=/(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+|\bsk-|\bgh[pousr]_|\beyJ|\bAKIA|\bxox[abp]-|[a-z0-9_-]{32}|(?:\d[ .()-]?){8}|[a-z]:[\\/]|\\\\|(?:^|\s)[~/][\w.-]+\/)/i
export const privateText=(text:string)=>secretWords.test(text)||secretShapes.test(text)
export const noteText=(text:unknown):text is string=>typeof text==='string'&&text.trim()===text&&text.length>=3&&text.length<=360&&
  // oxlint-disable-next-line no-control-regex
  !/[\u0000-\u001f\u007f‪-‮⁦-⁩]/.test(text)&&!privateText(text)
export const requestText=(text:unknown):text is string=>typeof text==='string'&&text.trim()===text&&text.length>=3&&text.length<=120&&
  /^[\p{L}\p{M}\d ,.()+'-]+$/u.test(text)&&!privateText(text)
