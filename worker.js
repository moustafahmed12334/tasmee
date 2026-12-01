import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6';
env.allowLocalModels = false;
let asr = null;
self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      asr = await pipeline('automatic-speech-recognition', m.model, { dtype: 'q8', device: 'wasm', progress_callback: (p) => self.postMessage({ type: 'progress', p: { file: p.file, loaded: p.loaded, total: p.total } }) });
      self.postMessage({ type: 'ready' });
    } else if (m.type === 'run') {
      const out = await asr(m.pcm, { chunk_length_s: 30, stride_length_s: 5 });
      self.postMessage({ type: 'result', id: m.id, text: out.text || '' });
    }
  } catch (err) { self.postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) }); }
};
