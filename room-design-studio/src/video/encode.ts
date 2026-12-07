// Encodage MP4 local (WebCodecs H.264 + mp4-muxer) : rien n'est envoyé sur Internet.
// La musique est générée ici même (synthèse WebAudio) : elle est donc libre de droits par construction.
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import type { Director, VideoOptions } from './director';

export const FPS = 30;
export const canEncodeMp4 = () => typeof (window as any).VideoEncoder === 'function';

/** Nappe musicale douce (accords Cmaj7 – Am7 – Fmaj7 – G6, arpège léger), fondu d'entrée et de sortie. */
export async function makeMusic(duration: number, sampleRate = 48000): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const master = ctx.createGain(); master.gain.setValueAtTime(0, 0); master.gain.linearRampToValueAtTime(0.22, 2); master.gain.setValueAtTime(0.22, Math.max(2, duration - 2.5)); master.gain.linearRampToValueAtTime(0, duration);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; master.connect(lp); lp.connect(ctx.destination);
  const f = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
  const chords = [[48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 55, 59]], bar = 4;
  for (let t = 0, i = 0; t < duration; t += bar, i++) {
    const ch = chords[i % 4];
    for (const n of ch) for (const det of [-4, 4]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f(n); o.detune.value = det;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 1.2); g.gain.linearRampToValueAtTime(0.0, t + bar + 0.6);
      o.connect(g); g.connect(master); o.start(t); o.stop(Math.min(duration, t + bar + 0.7));
    }
    for (let k = 0; k < 8; k++) { // arpège
      const tt = t + k * (bar / 8); if (tt >= duration) break;
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f(ch[(k * 3) % 4] + 24);
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.045, tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, tt + 0.9);
      o.connect(g); g.connect(master); o.start(tt); o.stop(Math.min(duration, tt + 1));
    }
  }
  return ctx.startRendering();
}

async function pickAudio(sampleRate: number) {
  const AE = (window as any).AudioEncoder; if (!AE) return null;
  for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']] as const) {
    try { if ((await AE.isConfigSupported({ codec, sampleRate, numberOfChannels: 2, bitrate: 128000 })).supported) return { codec, mux }; } catch { /* */ }
  }
  return null;
}

export interface EncodeResult { blob: Blob; audio: string | null; frames: number; ms: number }
/** Rend chaque image du film avec le Director et l'encode en MP4. Cède la main au navigateur entre deux images (l'éditeur reste utilisable). */
export async function encodeMp4(d: Director, o: VideoOptions, onProgress: (p: number) => void, signal?: AbortSignal): Promise<EncodeResult> {
  const t0 = performance.now(), W = d.W, H = d.H, N = Math.round(d.total * FPS), sr = 48000;
  const audioCfg = o.music ? await pickAudio(sr) : null;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, fastStart: 'in-memory', video: { codec: 'avc', width: W, height: H, frameRate: FPS }, ...(audioCfg ? { audio: { codec: audioCfg.mux, sampleRate: sr, numberOfChannels: 2 } } : {}) });
  let err: any = null;
  const ve = new VideoEncoder({ output: (c, meta) => muxer.addVideoChunk(c, meta), error: (e) => { err = e; } });
  ve.configure({ codec: W * H > 921600 ? 'avc1.640032' : 'avc1.640028', width: W, height: H, bitrate: Math.round(W * H * 6.5), framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' } } as any);
  await d.ready;
  for (let i = 0; i < N; i++) {
    if (signal?.aborted) { ve.close(); throw new DOMException('Rendu annulé', 'AbortError'); }
    if (err) throw err;
    d.render(i / FPS);
    const fr = new VideoFrame(d.out, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    ve.encode(fr, { keyFrame: i % (FPS * 2) === 0 }); fr.close();
    while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
    if (i % 2 === 0) { onProgress((i + 1) / N * (audioCfg ? 0.95 : 1)); await new Promise((r) => setTimeout(r, 0)); }
  }
  await ve.flush(); ve.close(); if (err) throw err;
  if (audioCfg) {
    const buf = await makeMusic(N / FPS, sr), AE = (window as any).AudioEncoder, AD = (window as any).AudioData;
    const ae = new AE({ output: (c: any, meta: any) => muxer.addAudioChunk(c, meta), error: (e: any) => { err = e; } });
    ae.configure({ codec: audioCfg.codec, sampleRate: sr, numberOfChannels: 2, bitrate: 128000 });
    const L = buf.getChannelData(0), R = buf.getChannelData(1), step = 4800;
    for (let s = 0; s < buf.length; s += step) {
      const n = Math.min(step, buf.length - s), data = new Float32Array(n * 2); data.set(L.subarray(s, s + n), 0); data.set(R.subarray(s, s + n), n);
      const ad = new AD({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((s * 1e6) / sr), data }); ae.encode(ad); ad.close();
    }
    await ae.flush(); ae.close(); if (err) throw err;
  }
  muxer.finalize(); onProgress(1);
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), audio: audioCfg?.mux ?? null, frames: N, ms: performance.now() - t0 };
}

/** Repli pour les navigateurs sans WebCodecs : enregistrement en temps réel du canvas (MediaRecorder). */
export async function recordRealtime(d: Director, o: VideoOptions, onProgress: (p: number) => void, signal?: AbortSignal): Promise<EncodeResult> {
  const t0 = performance.now(); await d.ready;
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x)) ?? '';
  const stream = d.out.captureStream(FPS);
  if (o.music) { const ac = new AudioContext(), src = ac.createBufferSource(); src.buffer = await makeMusic(d.total); const dst = ac.createMediaStreamDestination(); src.connect(dst); dst.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr)); src.start(); }
  const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined), parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise<void>((r) => { rec.onstop = () => r(); }); rec.start(250);
  const start = performance.now();
  await new Promise<void>((res) => { const loop = () => { const t = (performance.now() - start) / 1000; if (signal?.aborted || t >= d.total) { res(); return; } d.render(t); onProgress(t / d.total); requestAnimationFrame(loop); }; loop(); });
  rec.stop(); await done; onProgress(1);
  return { blob: new Blob(parts, { type: type || 'video/webm' }), audio: o.music ? 'live' : null, frames: Math.round(d.total * FPS), ms: performance.now() - t0 };
}
