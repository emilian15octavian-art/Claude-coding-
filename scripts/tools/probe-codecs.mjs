// Prints which WebCodecs encoders/decoders this machine's test browser has (H.264, AAC…).
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage(); await p.route('http://localhost/', (r) => r.fulfill({ contentType: 'text/html', body: '<p>probe</p>' })); await p.goto('http://localhost/'); // WebCodecs only exists in a secure context (localhost counts)
console.log(await p.evaluate(async () => {
  const out = { VideoEncoder: typeof VideoEncoder, AudioEncoder: typeof AudioEncoder, OffscreenCanvas: typeof OffscreenCanvas };
  const v = async (codec) => { try { return (await VideoEncoder.isConfigSupported({ codec, width: 720, height: 1280, bitrate: 3e6, framerate: 30 })).supported; } catch (e) { return String(e.message).slice(0, 60); } };
  const a = async (codec) => { try { return (await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 })).supported; } catch (e) { return String(e.message).slice(0, 60); } };
  const d = async (codec) => { try { return (await VideoDecoder.isConfigSupported({ codec })).supported; } catch (e) { return String(e.message).slice(0, 60); } };
  out.encH264 = await v('avc1.640028'); out.encH264b = await v('avc1.42001f'); out.encVP9 = await v('vp09.00.31.08'); out.encAAC = await a('mp4a.40.2'); out.encOpus = await a('opus'); out.decH264 = await d('avc1.640028');
  return out;
}));
await b.close();
