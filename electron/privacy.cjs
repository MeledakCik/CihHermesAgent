// What may leave this device as text. Keep in step with backend/lib/privacy.ts;
// scripts/test-v8.cjs runs the same samples through both.
const secretWords=/(?:password|passwd|passcode|sandi|token|cookie|rahasia|secret|credential|api[ _-]?key|authorization|bearer|\botp\b|private key|kunci privat|\bpin\b|kode verifikasi|\bnik\b|\bnim\b|\bnpwp\b|rekening|kartu kredit|no(?:mor)? (?:hp|wa|telepon|ktp))/i
const secretShapes=/(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+|\bsk-|\bgh[pousr]_|\beyJ|\bAKIA|\bxox[abp]-|[a-z0-9_-]{32}|(?:\d[ .()-]?){8}|[a-z]:[\\/]|\\\\|(?:^|\s)[~/][\w.-]+\/)/i
const privateText=text=>secretWords.test(text)||secretShapes.test(text)
const noteText=text=>typeof text==='string'&&text.trim()===text&&text.length>=3&&text.length<=360&&
  // oxlint-disable-next-line no-control-regex
  !/[\u0000-\u001f\u007f‪-‮⁦-⁩]/.test(text)&&!privateText(text)
const requestText=text=>typeof text==='string'&&text.trim()===text&&text.length>=3&&text.length<=120&&
  /^[\p{L}\p{M}\d ,.()+'-]+$/u.test(text)&&!privateText(text)
module.exports={privateText,noteText,requestText}
