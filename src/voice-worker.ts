// Speech to text with Whisper, inside a worker so the window stays smooth. The model is served by the app
// itself (cikvoice://), and the runtime files come with the app, so nothing here reaches the network.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
import wasm from '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url'
import factory from '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url'

env.allowRemoteModels = false
env.allowLocalModels = true
env.localModelPath = 'cikvoice://models/'
env.useBrowserCache = false
env.useWasmCache = false
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } }
if (onnx.wasm) {
  onnx.wasm.wasmPaths = { mjs: new URL(factory, self.location.href).href, wasm: new URL(wasm, self.location.href).href }
  onnx.wasm.numThreads = 1
}

// whisper-small is the optional, more accurate model; both are served only when downloaded and hash-checked.
type Model = 'whisper-base' | 'whisper-small'
let recognizer: Promise<AutomaticSpeechRecognitionPipeline> | null = null
let loaded: Model = 'whisper-base'
const load = (model: Model) => {
  if (recognizer && loaded !== model) { const old = recognizer; recognizer = null; void old.then(asr => asr.dispose()).catch(() => {}) }
  loaded = model
  return recognizer ??= pipeline('automatic-speech-recognition', model, {
    device: 'wasm',
    dtype: model === 'whisper-small' ? { encoder_model: 'q8', decoder_model_merged: 'q8' } : { encoder_model: 'fp32', decoder_model_merged: 'q8' },
  }) as Promise<AutomaticSpeechRecognitionPipeline>
}

self.onmessage = async (event: MessageEvent<{ id: string; audio?: Float32Array; warm?: boolean; model?: Model }>) => {
  const { id, audio, warm } = event.data
  const model: Model = event.data.model === 'whisper-small' ? 'whisper-small' : 'whisper-base'
  try {
    const asr = await load(model)
    if (warm || !audio) { self.postMessage({ id, text: '' }); return }
    const output = await asr(audio, { language: 'indonesian', task: 'transcribe' }) as { text: string }
    self.postMessage({ id, text: output.text.trim() })
  } catch (error) {
    recognizer = null
    self.postMessage({ id, error: error instanceof Error ? error.message : 'Pengenalan suara gagal.' })
  }
}
