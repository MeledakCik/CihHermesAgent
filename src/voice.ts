// Records one spoken request from the microphone and turns it into text on this PC.
let worker: Worker | null = null
const waiting = new Map<string, { resolve: (text: string) => void; reject: (error: Error) => void }>()

function engine() {
  if (worker) return worker
  worker = new Worker(new URL('./voice-worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<{ id: string; text?: string; error?: string }>) => {
    const job = waiting.get(event.data.id)
    if (!job) return
    waiting.delete(event.data.id)
    if (event.data.error) job.reject(new Error(event.data.error))
    else job.resolve(event.data.text || '')
  }
  worker.onerror = () => {
    for (const job of waiting.values()) job.reject(new Error('Mesin suara berhenti. Coba lagi.'))
    waiting.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

let model: 'whisper-base' | 'whisper-small' = 'whisper-base'
// Follows the voice state: the more accurate model is used once it is downloaded.
export function setVoiceModel(next?: 'whisper-base' | 'whisper-small') { model = next === 'whisper-small' ? 'whisper-small' : 'whisper-base' }

function ask(audio?: Float32Array) {
  const id = crypto.randomUUID()
  return new Promise<string>((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    engine().postMessage({ id, audio, warm: !audio, model }, audio ? [audio.buffer] : [])
  })
}

export const warmVoice = () => ask().then(() => true)
export function stopVoiceEngine() { worker?.terminate(); worker = null }

type Listening = { stop: (cancel?: boolean) => void; result: Promise<string> }
// Stops by itself after a short pause once speech was heard, or after 15 seconds.
export function listen(onLevel?: (level: number) => void, onStage?: (stage: 'listening' | 'thinking') => void): Listening {
  let finish = () => {}, ended = false, canceled = false
  const result = (async () => {
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }) }
    catch { throw new Error('Mikrofon tidak bisa dipakai. Izinkan mikrofon untuk aplikasi desktop di Pengaturan Windows, Privasi, Mikrofon.') }
    // Stopped while Windows was still opening the microphone.
    if (ended) { for (const track of stream.getTracks()) track.stop(); throw new Error('Dikte dihentikan.') }
    const context = new AudioContext({ sampleRate: 16000 })
    const source = context.createMediaStreamSource(stream)
    const analyser = context.createAnalyser()
    analyser.fftSize = 2048
    source.connect(analyser)
    const recorder = new MediaRecorder(stream)
    const chunks: Blob[] = []
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    const stopped = new Promise<void>(resolve => { recorder.onstop = () => resolve() })
    recorder.start(250)
    onStage?.('listening')
    const samples = new Float32Array(analyser.fftSize)
    const started = Date.now()
    let heard = 0, quietSince = 0, loud = 0
    // Animation frames and timers stop or slow down while this window is in the tray or covered, which is the
    // usual case for the mini bar, and the microphone would then stay open. A worker's timer keeps its pace.
    const beat = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' }))
    const clock = new Worker(beat)
    await new Promise<void>(resolve => {
      finish = resolve
      const tick = () => {
        if (recorder.state !== 'recording') return resolve()
        analyser.getFloatTimeDomainData(samples)
        let sum = 0
        for (const value of samples) sum += value * value
        const level = Math.sqrt(sum / samples.length)
        onLevel?.(Math.min(1, level * 12))
        const now = Date.now()
        // A click or a short noise is not speech yet.
        if (level > 0.02) { loud++; if (loud >= 5) heard = heard || now; quietSince = 0 } else if (heard && !quietSince) quietSince = now
        if (now - started > 15000 || (heard && quietSince && now - quietSince > 1200) || (!heard && now - started > 6000)) return resolve()
      }
      clock.onmessage = tick
      clock.onerror = () => resolve()
    })
    clock.terminate()
    URL.revokeObjectURL(beat)
    if (recorder.state === 'recording') recorder.stop()
    await stopped
    for (const track of stream.getTracks()) track.stop()
    if (canceled) { await context.close(); throw new Error('Dikte dibatalkan.') }
    if (!heard) { await context.close(); throw new Error('Tidak terdengar suara. Coba bicara lebih dekat ke mikrofon.') }
    onStage?.('thinking')
    const decoded = await context.decodeAudioData(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer())
    await context.close()
    const audio = decoded.getChannelData(0).slice()
    const text = (await ask(audio)).replace(/^[\s.,!?-]+|[\s]+$/g, '')
    if (!text || /^\[.*\]$|^\(.*\)$/.test(text)) throw new Error('Suaranya belum jelas. Coba ulangi.')
    return text
  })()
  return { stop: (cancel = false) => { ended = true; canceled ||= cancel; finish() }, result }
}
