// Weather from Open-Meteo, which needs no account or key. Only the city the person typed, and then its position, is sent.
const codes=[[0,'cerah'],[2,'cerah berawan'],[3,'berawan'],[48,'berkabut'],[57,'gerimis'],[65,'hujan'],[67,'hujan beku'],[77,'salju'],[82,'hujan deras sesaat'],[86,'hujan salju'],[99,'hujan petir']]
const sky=code=>codes.find(([max])=>code<=max)?.[1]||'berawan'
const plain=text=>String(text||'').replace(/[*_`[\]<>\r\n]/g,'').slice(0,60)
async function load(url,request,signal){
  const response=await request(url,{redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)}).catch(()=>{signal?.throwIfAborted();throw Error('Data cuaca tidak dapat diambil. Periksa koneksi internet.')})
  if(!response.ok)throw Error('Layanan cuaca sedang tidak menjawab.')
  return response.json()
}
async function findCity(name,{request=globalThis.fetch,signal}={}){
  const data=await load('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:String(name).slice(0,60),count:'5',language:'id',format:'json'}),request,signal)
  const rows=data.results||[],row=rows.find(r=>r.country_code==='ID')||rows[0]
  if(!row||!Number.isFinite(row.latitude)||!Number.isFinite(row.longitude))return null
  return {name:plain(row.name),region:plain(row.admin1||row.country),lat:row.latitude,lon:row.longitude}
}
async function forecast(city,{day=0,span=1,request=globalThis.fetch,signal}={}){
  const data=await load('https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:city.lat.toFixed(2),longitude:city.lon.toFixed(2),current:'temperature_2m,weather_code',daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',timezone:'auto',forecast_days:'7'}),request,signal)
  const d=data.daily,n=value=>Math.round(value)
  if(!d||!Number.isFinite(d.temperature_2m_max?.[day]))throw Error('Data cuaca belum lengkap.')
  if(span>1)return d.weather_code.slice(day,day+span).map((code,i)=>{
    const at=new Date();at.setDate(at.getDate()+day+i)
    const chance=d.precipitation_probability_max?.[day+i]
    return '- '+(day+i===0?'Hari ini':at.toLocaleDateString('id-ID',{weekday:'long'}))+': '+sky(code)+', '+n(d.temperature_2m_min[day+i])+' sampai '+n(d.temperature_2m_max[day+i])+'°'+(Number.isFinite(chance)?', hujan '+chance+'%':'')
  }).join('\n')
  const rain=d.precipitation_probability_max?.[day]
  return (day===0&&Number.isFinite(data.current?.temperature_2m)?'Sekarang '+n(data.current.temperature_2m)+'°, '+sky(data.current.weather_code)+'. ':'')+
    (day===0?'Hari ini ':day===1?'Besok ':day===2?'Lusa ':new Date(Date.now()+day*86400000).toLocaleDateString('id-ID',{weekday:'long'})+' ')+sky(d.weather_code[day])+', '+n(d.temperature_2m_min[day])+' sampai '+n(d.temperature_2m_max[day])+'°'+(Number.isFinite(rain)?', peluang hujan '+rain+'%':'')+'.'
}
module.exports={findCity,forecast,sky}
