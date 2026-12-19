//! Fieldwork wind and terrain reference for Rust. Standard library only.
//!
//! Copy this file into your crate or port the few functions into your own
//! maths module. `docs/SPEC.md` is the contract.

pub fn fract(x: f64) -> f64 {
    x - x.floor()
}

pub fn clamp(x: f64, lo: f64, hi: f64) -> f64 {
    if x < lo { lo } else if x > hi { hi } else { x }
}

pub fn smoothstep(e0: f64, e1: f64, x: f64) -> f64 {
    let t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

pub fn hash2(x: f64, y: f64) -> f64 {
    let mut ax = fract(x * 0.1031);
    let mut ay = fract(y * 0.1030);
    let mut az = fract(x * 0.0973);
    let dot = ax * (ay + 33.33) + ay * (az + 33.33) + az * (ax + 33.33);
    ax += dot;
    ay += dot;
    az += dot;
    fract((ax + ay) * az)
}

pub fn noise2(x: f64, y: f64) -> f64 {
    let ix = x.floor();
    let iy = y.floor();
    let mut fx = fract(x);
    let mut fy = fract(y);
    fx = fx * fx * (3.0 - 2.0 * fx);
    fy = fy * fy * (3.0 - 2.0 * fy);
    let a = hash2(ix, iy);
    let b = hash2(ix + 1.0, iy);
    let c = hash2(ix, iy + 1.0);
    let d = hash2(ix + 1.0, iy + 1.0);
    let top = a + (b - a) * fx;
    let bottom = c + (d - c) * fx;
    top + (bottom - top) * fy
}

#[derive(Clone, Copy, Debug)]
pub struct Terrain {
    pub hills: f64,
    pub roughness: f64,
}

impl Default for Terrain {
    fn default() -> Self {
        Self { hills: 1.0, roughness: 1.0 }
    }
}

pub fn terrain_height(x: f64, z: f64, seed: f64, terrain: Terrain) -> f64 {
    let mut h = terrain.hills * (
        0.10 * (x * 1.15 + z * 0.5 + seed).sin()
            + 0.14 * (0.47 * x - 0.59 * z).sin()
            + z * (
                0.049 * (0.28 * x + 0.106 * z + seed).sin()
                    + 0.032 * (0.19 * x - 0.24 * z + seed).cos()
            )
    );
    h += (terrain.roughness - 1.0) * 0.035 * (x * 2.7 + z * 3.1 + seed).sin();
    h
}

#[derive(Clone, Copy, Debug)]
pub struct WindSample {
    pub phase: f64,
    pub gust: f64,
}

/// Global travelling wave, matching `wind.json` samples.
pub fn wind_sample(wind: f64, t: f64) -> WindSample {
    let phase = -t * (1.65 + 0.63 * wind);
    WindSample {
        phase,
        gust: phase.sin() + 0.42 * (phase * 1.85 + t).sin(),
    }
}

pub fn blade_phase(wind: f64, t: f64, x: f64, z: f64, patchiness: f64) -> f64 {
    x * 1.52 + z * 0.97 - t * (1.65 + 0.63 * wind) + patchiness * 2.7
}

pub fn blade_gust(wind: f64, t: f64, x: f64, z: f64, patchiness: f64) -> f64 {
    let phase = blade_phase(wind, t, x, z, patchiness);
    phase.sin() + 0.42 * (phase * 1.85 + z * 0.5 + t).sin()
}

pub fn blade_bend(wind: f64, t: f64, x: f64, a: f64, b: f64, gust: f64) -> f64 {
    (b - 0.48) * 0.95
        + wind * (0.34 + 0.24 * gust + 0.09 * (t * 5.0 + a * 15.0 + x * 4.0).sin())
}

fn main() {
    let wind = 0.45;
    for step in 0..5 {
        let t = step as f64 * 0.5;
        let sample = wind_sample(wind, t);
        let local = blade_gust(wind, t, 0.0, 4.0, 0.5);
        println!("t={:.1} global gust={:+.3} blade gust={:+.3}", t, sample.gust, local);
    }
    println!("terrain at origin: {:.3}", terrain_height(0.0, 4.0, 18.0, Terrain::default()));
    println!("smoothstep 0..1 at 0.4: {:.3}", smoothstep(0.0, 1.0, 0.4));
}
