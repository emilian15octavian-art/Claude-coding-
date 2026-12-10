// Pitch detection worker: McLeod pitch method via pitchy 4.1.0 (MIT, src/vendor/pitchy.min.js).
// Receives {buf: Float32Array, sr}, replies {pitch, clarity, rms, buf} and hands the buffer back for reuse.
self.window = self;
/*@INCLUDE:vendor/pitchy.min.js*/
let detector = null, size = 0;
self.onmessage = (e) => {
  const { buf, sr } = e.data;
  if (!detector || size !== buf.length) {
    detector = self.Pitchy.PitchDetector.forFloat32Array(buf.length);
    detector.minVolumeDecibels = -48;
    size = buf.length;
  }
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  const [pitch, clarity] = detector.findPitch(buf, sr);
  self.postMessage({ pitch, clarity, rms, buf }, [buf.buffer]);
};
