//! Native timing of `features` on a 6-minute synthetic song: `cargo run --release --example bench`.
use std::time::Instant;
fn main() {
    let n = 22_050 * 360;
    let mut s: u32 = 1;
    let pcm: Vec<f32> = (0..n).map(|i| { s = s.wrapping_mul(1_103_515_245).wrapping_add(12_345); let t = i as f64 / 22_050.0;
        (0.3 * (2.0 * std::f64::consts::PI * 110.0 * t).sin() * (-(t % 0.5) * 12.0).exp() + 0.05 * (f64::from(s) / 4_294_967_296.0 - 0.5)) as f32 }).collect();
    let t0 = Instant::now();
    let f = studio_dsp::features(&pcm);
    println!("native features: {:.0} ms for {} frames", t0.elapsed().as_secs_f64() * 1000.0, f.flux.len());
    let t1 = Instant::now();
    let mut acc = 0.0_f64; for i in 0..(f.flux.len() * 512) { let x = i as f64 * 1e-6; acc += (100.0 * x.hypot(x * 0.5)).ln_1p(); }
    println!("hypot+ln_1p alone: {:.0} ms ({acc:.1})", t1.elapsed().as_secs_f64() * 1000.0);
}
