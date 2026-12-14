// Reports the kind of problem only. The text of the error stays on this device.
let reported=0
export function report(kind:'renderer'|'view',error:unknown){
  if(reported++<20&&error instanceof Error)void window.hermes?.recordProblem(kind,{name:error.name,stack:error.stack||''}).catch(()=>{})
}
