// A token of the right shape for tests. The signature is not real; the pretend session service decides who it is.
const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
export const token=(sub='a76a2506-cda6-413e-b315-8715e934ce4a',exp=Math.floor(Date.now()/1000)+3600)=>
  part({alg:'ES256',typ:'JWT'})+'.'+part({sub,exp,role:'authenticated'})+'.c2ln'
