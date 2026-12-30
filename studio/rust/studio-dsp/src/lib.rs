//! BD316 Studio DSP hot paths, compiled to WebAssembly for the phone app.
//!
//! Only code that a measurement showed to be slow in JavaScript lives here (DIP's rule, 23 Dec 2026:
//! "port only on a measured case"). The JavaScript originals in `public/cut/dsp.js` stay as the fallback
//! and as the reference the parity test compares against.
//!
//! * [`features`]: per-frame spectral flux (all, low, high band), RMS and vocal-band share of a mono
//!   22 050 Hz signal. Same maths as `features()` in `dsp.js`; it was 90% of song analysis
//!   (0.9 s of 1.0 s for a 6-minute song in Node on a PC, several times that on a phone).
//!
//! The WebAssembly interface is plain `extern "C"` functions over linear memory (no wasm-bindgen), so the
//! module needs no glue code and no imports: see `public/cut/dspwasm.js`.

/// Sample rate the analysis expects (the app resamples songs to this before analysing).
pub const SR: f64 = 22_050.0;
/// FFT frame length in samples.
pub const FRAME: usize = 1024;
/// Hop between frames in samples (onset-envelope rate = SR / HOP, about 43 frames a second).
pub const HOP: usize = 512;
const BINS: usize = FRAME / 2 + 1;

/// Frame features of a song, one value per frame. `flux`, `low` and `high` are normalised to a peak of 1.
#[derive(Debug, Clone, PartialEq)]
pub struct Features {
    /// Positive spectral flux over all bins (onset strength).
    pub flux: Vec<f32>,
    /// Positive spectral flux, 30 to 150 Hz (kick drum).
    pub low: Vec<f32>,
    /// Positive spectral flux, 2 to 8 kHz (snare, hats).
    pub high: Vec<f32>,
    /// Root mean square level of the frame.
    pub rms: Vec<f32>,
    /// Share of the log spectrum in the 300 to 3 400 Hz voice band.
    pub vocal: Vec<f32>,
}

/// Number of whole frames in a signal of `len` samples.
pub fn frame_count(len: usize) -> usize {
    if len < FRAME {
        0
    } else {
        (len - FRAME) / HOP + 1
    }
}

/// Radix-2 FFT with its twiddle factors and bit-reversal table computed once, reused for every frame.
struct Fft {
    n: usize,
    rev: Vec<usize>,
    cos: Vec<f64>,
    sin: Vec<f64>,
}

impl Fft {
    fn new(n: usize) -> Self {
        let bits = n.trailing_zeros();
        let rev = (0..n).map(|i| i.reverse_bits() >> (usize::BITS - bits)).collect();
        let (cos, sin) = (0..n / 2)
            .map(|k| {
                let a = -2.0 * std::f64::consts::PI * k as f64 / n as f64;
                (a.cos(), a.sin())
            })
            .unzip();
        Self { n, rev, cos, sin }
    }

    fn run(&self, re: &mut [f64], im: &mut [f64]) {
        for i in 0..self.n {
            let j = self.rev[i];
            if i < j {
                re.swap(i, j);
                im.swap(i, j);
            }
        }
        let mut len = 2;
        while len <= self.n {
            let half = len / 2;
            let step = self.n / len;
            for start in (0..self.n).step_by(len) {
                for k in 0..half {
                    let (wr, wi) = (self.cos[k * step], self.sin[k * step]);
                    let (a, b) = (start + k, start + k + half);
                    let tr = re[b] * wr - im[b] * wi;
                    let ti = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - tr;
                    im[b] = im[a] - ti;
                    re[a] += tr;
                    im[a] += ti;
                }
            }
            len <<= 1;
        }
    }
}

/// Real-input FFT of length `2 * half.n`: packs even/odd samples into one half-length complex FFT and
/// splits the result, which halves the work of a full complex FFT on real audio.
struct RealFft {
    half: Fft,
    tw_cos: Vec<f64>,
    tw_sin: Vec<f64>,
    zr: Vec<f64>,
    zi: Vec<f64>,
}

impl RealFft {
    fn new(n: usize) -> Self {
        let (tw_cos, tw_sin) = (0..=n / 2)
            .map(|k| {
                let a = -2.0 * std::f64::consts::PI * k as f64 / n as f64;
                (a.cos(), a.sin())
            })
            .unzip();
        Self { half: Fft::new(n / 2), tw_cos, tw_sin, zr: vec![0.0; n / 2], zi: vec![0.0; n / 2] }
    }

    /// Writes the squared magnitude of bins 0..=n/2 of the real signal `x` into `pow`.
    fn power(&mut self, x: &[f64], pow: &mut [f64]) {
        let m = self.half.n;
        for (k, pair) in x.chunks_exact(2).enumerate() {
            self.zr[k] = pair[0];
            self.zi[k] = pair[1];
        }
        self.half.run(&mut self.zr, &mut self.zi);
        for k in 0..=m {
            let (ar, ai) = (self.zr[k % m], self.zi[k % m]);
            let j = (m - k) % m;
            let (br, bi) = (self.zr[j], -self.zi[j]);
            let (er, ei) = (0.5 * (ar + br), 0.5 * (ai + bi));
            let (dr, di) = (0.5 * (ar - br), 0.5 * (ai - bi));
            // odd part = (Z[k] - conj Z[m-k]) / 2i, then times the twiddle
            let (or, oi) = (di, -dr);
            let (wr, wi) = (self.tw_cos[k], self.tw_sin[k]);
            let xr = er + or * wr - oi * wi;
            let xi = ei + or * wi + oi * wr;
            pow[k] = xr * xr + xi * xi;
        }
    }
}

fn band(lo_hz: f64, hi_hz: f64) -> (usize, usize) {
    let bin_hz = SR / FRAME as f64;
    let lo = ((lo_hz / bin_hz).floor() as usize).max(1);
    let hi = ((hi_hz / bin_hz).ceil() as usize).min(FRAME / 2);
    (lo, hi)
}

fn normalize(v: &mut [f32]) {
    let mx = v.iter().copied().fold(0.0_f32, f32::max);
    if mx > 0.0 {
        let mx = f64::from(mx);
        for x in v.iter_mut() {
            *x = (f64::from(*x) / mx) as f32;
        }
    }
}

/// Frame features of a mono signal at [`SR`]. Mirrors `features()` in `public/cut/dsp.js`
/// (same window, bands and precision choices), so the two agree to float rounding.
///
/// ```
/// let silence = vec![0.0_f32; 22_050];
/// let f = studio_dsp::features(&silence);
/// assert_eq!(f.flux.len(), studio_dsp::frame_count(silence.len()));
/// assert!(f.rms.iter().all(|&r| r == 0.0));
/// ```
pub fn features(pcm: &[f32]) -> Features {
    let n_frames = frame_count(pcm.len());
    // Float32 window, exactly as the JS builds it (Float32Array.map), so both sides window the same numbers.
    let win: Vec<f32> = (0..FRAME)
        .map(|i| (0.5 - 0.5 * (2.0 * std::f64::consts::PI * i as f64 / FRAME as f64).cos()) as f32)
        .collect();
    let (l0, l1) = band(30.0, 150.0);
    let (h0, h1) = band(2000.0, 8000.0);
    let (v0, v1) = band(300.0, 3400.0);
    let mut fft = RealFft::new(FRAME);
    let mut pow = vec![0.0_f64; BINS];
    let mut out = Features {
        flux: vec![0.0; n_frames],
        low: vec![0.0; n_frames],
        high: vec![0.0; n_frames],
        rms: vec![0.0; n_frames],
        vocal: vec![0.0; n_frames],
    };
    let mut re = vec![0.0_f64; FRAME];
    let (mut prev, mut mag) = (vec![0.0_f32; BINS], vec![0.0_f32; BINS]);
    for f in 0..n_frames {
        let frame = &pcm[f * HOP..f * HOP + FRAME];
        let mut e = 0.0_f64;
        for ((s, w), r) in frame.iter().zip(&win).zip(re.iter_mut()) {
            let s = f64::from(*s);
            e += s * s;
            *r = s * f64::from(*w);
        }
        out.rms[f] = (e / FRAME as f64).sqrt() as f32;
        fft.power(&re, &mut pow);
        let (mut fl, mut lo, mut hi, mut vs, mut tot) = (0.0_f64, 0.0_f64, 0.0_f64, 0.0_f64, 0.0_f64);
        for k in 1..=FRAME / 2 {
            let m = (100.0 * pow[k].sqrt()).ln_1p();
            mag[k] = m as f32;
            let d = m - f64::from(prev[k]);
            tot += m;
            if (v0..=v1).contains(&k) {
                vs += m;
            }
            if d > 0.0 {
                fl += d;
                if (l0..=l1).contains(&k) {
                    lo += d;
                }
                if (h0..=h1).contains(&k) {
                    hi += d;
                }
            }
        }
        out.flux[f] = fl as f32;
        out.low[f] = lo as f32;
        out.high[f] = hi as f32;
        out.vocal[f] = if tot > 0.0 { (vs / tot) as f32 } else { 0.0 };
        std::mem::swap(&mut prev, &mut mag);
    }
    normalize(&mut out.flux);
    normalize(&mut out.low);
    normalize(&mut out.high);
    out
}

// ---------------------------------------------------------------------------------------------
// WebAssembly interface: the host allocates buffers in this module's memory, fills them, calls in.
// ---------------------------------------------------------------------------------------------

/// Allocates room for `len` f32 values in linear memory and returns its address (0 when `len` is 0).
#[no_mangle]
pub extern "C" fn dsp_alloc(len: usize) -> *mut f32 {
    let mut v = vec![0.0_f32; len].into_boxed_slice();
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// Frees a buffer from [`dsp_alloc`].
///
/// # Safety
/// `ptr` and `len` must come from one earlier `dsp_alloc(len)` call, and the buffer must not be used after.
#[no_mangle]
pub unsafe extern "C" fn dsp_free(ptr: *mut f32, len: usize) {
    if !ptr.is_null() && len > 0 {
        // SAFETY: the caller guarantees (ptr, len) is one boxed slice made by dsp_alloc and not yet freed.
        drop(unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) });
    }
}

/// Number of frames [`dsp_features`] writes for `len` samples (the host sizes `out` as 5 x this).
#[no_mangle]
pub extern "C" fn dsp_frame_count(len: usize) -> usize {
    frame_count(len)
}

/// Runs [`features`] on `len` samples at `pcm` and writes flux, low, high, rms, vocal back to back at
/// `out` (5 x `dsp_frame_count(len)` values). Returns the frame count.
///
/// # Safety
/// `pcm` must point to `len` readable f32 values and `out` to `5 * dsp_frame_count(len)` writable ones,
/// both from [`dsp_alloc`], not overlapping.
#[no_mangle]
pub unsafe extern "C" fn dsp_features(pcm: *const f32, len: usize, out: *mut f32) -> usize {
    if pcm.is_null() || out.is_null() {
        return 0;
    }
    // SAFETY: the caller guarantees pcm holds len readable values.
    let input = unsafe { std::slice::from_raw_parts(pcm, len) };
    let f = features(input);
    let n = f.flux.len();
    // SAFETY: the caller guarantees out holds 5 * n writable values that do not overlap pcm.
    let dst = unsafe { std::slice::from_raw_parts_mut(out, 5 * n) };
    for (i, part) in [&f.flux, &f.low, &f.high, &f.rms, &f.vocal].into_iter().enumerate() {
        dst[i * n..(i + 1) * n].copy_from_slice(part);
    }
    n
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone_bursts(secs: f64) -> Vec<f32> {
        let n = (SR * secs) as usize;
        (0..n)
            .map(|i| {
                let t = i as f64 / SR;
                (0.5 * (2.0 * std::f64::consts::PI * 110.0 * t).sin() * (-(t % 0.5) * 12.0).exp()) as f32
            })
            .collect()
    }

    #[test]
    fn frame_count_matches_the_js_formula() {
        assert_eq!(frame_count(1023), 0);
        assert_eq!(frame_count(1024), 1);
        assert_eq!(frame_count(1024 + 512 * 3), 4);
    }

    #[test]
    fn fft_of_a_pure_bin_tone_peaks_in_that_bin() {
        let fft = Fft::new(64);
        let mut re: Vec<f64> = (0..64).map(|i| (2.0 * std::f64::consts::PI * 5.0 * i as f64 / 64.0).cos()).collect();
        let mut im = vec![0.0; 64];
        fft.run(&mut re, &mut im);
        let peak = (0..32).max_by(|&a, &b| re[a].hypot(im[a]).total_cmp(&re[b].hypot(im[b]))).unwrap_or(0);
        assert_eq!(peak, 5);
    }

    #[test]
    fn features_normalises_flux_to_a_peak_of_one() {
        let f = features(&tone_bursts(4.0));
        let mx = f.flux.iter().copied().fold(0.0, f32::max);
        assert!((mx - 1.0).abs() < 1e-6, "peak {mx}");
    }

    #[test]
    fn features_finds_a_flux_peak_at_each_burst() {
        let f = features(&tone_bursts(4.0));
        let fps = SR / HOP as f64;
        let strong = f.low.iter().enumerate().filter(|(_, &v)| v > 0.5).map(|(i, _)| i as f64 / fps).collect::<Vec<_>>();
        // bursts every 0.5 s: every strong low-band frame sits within 60 ms after a burst start
        assert!(!strong.is_empty() && strong.iter().all(|t| (t % 0.5) < 0.06 || (t % 0.5) > 0.45), "{strong:?}");
    }

    #[test]
    fn short_input_gives_no_frames_and_no_panic() {
        let f = features(&[0.1; 100]);
        assert!(f.flux.is_empty() && f.vocal.is_empty());
    }
}
