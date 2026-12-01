use std::collections::BTreeMap;
use std::io::Read;
use std::path::Path;

use crate::json::{round_n, Json};
use crate::wav::open_wav;

#[derive(Debug, Clone)]
pub struct AudioAnalysis {
    pub duration: f64,
    pub seconds: usize,
    pub energy: Vec<(f64, f64)>, // (time, rms) per 0.5s bin
    pub loudness_db: Vec<f64>,   // per-second dBFS
    pub silences: Vec<(f64, f64)>,
    pub dynamic_climax: Vec<f64>, // per-second quiet->loud dynamic jump score
}

pub fn analyze_audio_file<P: AsRef<Path>>(
    path: P,
    silence_db: f64,
    silence_min_sec: f64,
) -> Result<AudioAnalysis, String> {
    let (mut reader, info) = open_wav(path).map_err(|e| format!("Failed to open WAV: {}", e))?;
    if info.channels != 1 || info.sample_rate != 16000 {
        return Err(format!(
            "Expected 16 kHz mono WAV, got {} Hz {} ch",
            info.sample_rate, info.channels
        ));
    }

    let rate = info.sample_rate as usize; // 16000
    let half_bin = rate / 2; // 8000 samples = 0.5s
    let total_samples = (info.data_bytes / 2) as usize;
    let duration = total_samples as f64 / rate as f64;
    let silence_rms_thresh = 10f64.powf(silence_db / 20.0);

    // Silence detection uses 50ms sub-frames (800 samples) for crisp start/end alignment
    let sub_len = rate / 20; // 800 samples = 0.05s
    let mut sub_sq = 0.0f64;
    let mut sub_cnt = 0usize;
    let mut sub_idx = 0usize;
    let mut silence_start: Option<f64> = None;
    let mut silences = Vec::new();

    let mut half_sq = 0.0f64;
    let mut half_cnt = 0usize;
    let mut half_idx = 0usize;
    let mut energy = Vec::with_capacity(total_samples / half_bin + 2);

    let mut sec_sq = 0.0f64;
    let mut sec_cnt = 0usize;
    let mut loudness_db = Vec::with_capacity(total_samples / rate + 1);

    let mut buf = vec![0u8; 256 * 1024];
    let mut bytes_left = info.data_bytes as usize;

    while bytes_left > 0 {
        let to_read = buf.len().min(bytes_left);
        let n = reader
            .read(&mut buf[..to_read])
            .map_err(|e| format!("Read error: {}", e))?;
        if n == 0 {
            break;
        }
        bytes_left -= n;
        let usable = n - (n % 2);
        for pair in buf[..usable].chunks_exact(2) {
            let s = i16::from_le_bytes([pair[0], pair[1]]) as f64 / 32768.0;
            let sq = s * s;

            half_sq += sq;
            half_cnt += 1;
            if half_cnt == half_bin {
                let rms = (half_sq / half_bin as f64).sqrt();
                energy.push((round_n(half_idx as f64 * 0.5, 3), round_n(rms, 5)));
                half_idx += 1;
                half_sq = 0.0;
                half_cnt = 0;
            }

            sec_sq += sq;
            sec_cnt += 1;
            if sec_cnt == rate {
                let rms = (sec_sq / rate as f64).sqrt();
                loudness_db.push(20.0 * (rms + 1e-4).log10());
                sec_sq = 0.0;
                sec_cnt = 0;
            }

            sub_sq += sq;
            sub_cnt += 1;
            if sub_cnt == sub_len {
                let rms = (sub_sq / sub_len as f64).sqrt();
                let t = sub_idx as f64 * 0.05;
                if rms < silence_rms_thresh {
                    if silence_start.is_none() {
                        silence_start = Some(t);
                    }
                } else if let Some(start) = silence_start.take() {
                    if t - start >= silence_min_sec {
                        silences.push((round_n(start, 3), round_n(t, 3)));
                    }
                }
                sub_idx += 1;
                sub_sq = 0.0;
                sub_cnt = 0;
            }
        }
    }

    // Flush trailing partial 0.5s energy bin
    if half_cnt > 0 {
        let rms = (half_sq / half_cnt as f64).sqrt();
        energy.push((round_n(half_idx as f64 * 0.5, 3), round_n(rms, 5)));
    }
    // Flush trailing partial 1s loudness bin so short/fractional media always cover ceil(duration)
    if sec_cnt > 0 {
        let rms = (sec_sq / sec_cnt as f64).sqrt();
        loudness_db.push(20.0 * (rms + 1e-4).log10());
    }
    // Flush trailing silence
    if let Some(start) = silence_start {
        if duration - start >= silence_min_sec {
            silences.push((round_n(start, 3), round_n(duration, 3)));
        }
    }

    let seconds = loudness_db.len();
    let baseline = rolling_median(&loudness_db, 301);
    let mut dynamic_climax = vec![0.0f64; seconds];
    for t in 0..seconds {
        // Detect quiet-to-loud surge: compare current 3s peak against preceding 8s quiet floor
        let prev_a = t.saturating_sub(10);
        let prev_b = t.saturating_sub(2);
        let prev_mean = if prev_b > prev_a {
            loudness_db[prev_a..prev_b].iter().sum::<f64>() / (prev_b - prev_a) as f64
        } else {
            baseline[t]
        };
        let surge = (loudness_db[t] - prev_mean).max(0.0);
        let lift = (loudness_db[t] - baseline[t]).max(0.0);
        dynamic_climax[t] = round_n(((lift / 6.0).min(2.0) + (surge / 8.0).min(1.5)).min(3.0), 3);
    }

    Ok(AudioAnalysis {
        duration,
        seconds,
        energy,
        loudness_db,
        silences,
        dynamic_climax,
    })
}

/// Fast O(N * step_median) rolling median matching `workers/hotspots.py` (step=5, window=301).
pub fn rolling_median(x: &[f64], window: usize) -> Vec<f64> {
    let n = x.len();
    if n == 0 {
        return Vec::new();
    }
    if n < window || window < 3 {
        let m = median_slice(x);
        return vec![m; n];
    }
    let half = window / 2;
    let step = 5usize;
    let mut scratch = Vec::with_capacity(window);
    let mut centers = Vec::with_capacity(n / step + 2);
    let mut meds = Vec::with_capacity(n / step + 2);

    let mut c = 0usize;
    while c < n {
        scratch.clear();
        for offset in 0..window {
            let idx = (c + offset).saturating_sub(half).min(n - 1);
            scratch.push(x[idx]);
        }
        centers.push(c);
        meds.push(median_mut(&mut scratch));
        c += step;
    }

    // Linear interpolation between step centers
    let mut out = vec![0.0f64; n];
    if centers.len() == 1 {
        out.fill(meds[0]);
        return out;
    }
    for k in 0..centers.len() - 1 {
        let c0 = centers[k];
        let c1 = centers[k + 1];
        let v0 = meds[k];
        let v1 = meds[k + 1];
        let span = (c1 - c0) as f64;
        for i in c0..=c1 {
            let frac = (i - c0) as f64 / span;
            out[i] = v0 + (v1 - v0) * frac;
        }
    }
    let last_c = *centers.last().unwrap();
    let last_v = *meds.last().unwrap();
    for v in &mut out[last_c..] {
        *v = last_v;
    }
    out
}

pub fn exact_local_median(x: &[f64], window: usize) -> Vec<f64> {
    let n = x.len();
    if n == 0 || window <= 1 {
        return x.to_vec();
    }
    let half = window / 2;
    let mut out = Vec::with_capacity(n);
    let mut scratch = Vec::with_capacity(window);
    for i in 0..n {
        scratch.clear();
        for off in 0..window {
            let idx = (i + off).saturating_sub(half).min(n - 1);
            scratch.push(x[idx]);
        }
        out.push(median_mut(&mut scratch));
    }
    out
}

pub fn median_slice(x: &[f64]) -> f64 {
    if x.is_empty() {
        return 0.0;
    }
    let mut copy = x.to_vec();
    median_mut(&mut copy)
}

pub fn median_mut(v: &mut [f64]) -> f64 {
    if v.is_empty() {
        return 0.0;
    }
    let mid = v.len() / 2;
    v.select_nth_unstable_by(mid, |a, b| a.total_cmp(b));
    if v.len() % 2 == 1 {
        v[mid]
    } else {
        let upper = v[mid];
        let lower = v[..mid]
            .iter()
            .copied()
            .max_by(|a, b| a.total_cmp(b))
            .unwrap_or(upper);
        (lower + upper) * 0.5
    }
}

pub fn smooth(x: &[f64], width: usize) -> Vec<f64> {
    let n = x.len();
    if width <= 1 || n == 0 {
        return x.to_vec();
    }
    let mut pref = Vec::with_capacity(n + 1);
    pref.push(0.0);
    for &v in x {
        pref.push(pref.last().unwrap() + v);
    }
    let half_l = (width - 1) / 2;
    let half_r = width - 1 - half_l;
    let mut out = Vec::with_capacity(n);
    let inv = 1.0 / width as f64;
    for i in 0..n {
        let lo = i.saturating_sub(half_l);
        let hi = (i + half_r + 1).min(n);
        out.push((pref[hi] - pref[lo]) * inv);
    }
    out
}

pub fn percentile(x: &[f64], pct: f64) -> f64 {
    if x.is_empty() {
        return 0.0;
    }
    let mut sorted = x.to_vec();
    sorted.sort_by(|a, b| a.total_cmp(b));
    let pos = (pct / 100.0) * (sorted.len() - 1) as f64;
    let lo = pos.floor() as usize;
    let hi = pos.ceil() as usize;
    if lo == hi {
        sorted[lo]
    } else {
        sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo as f64)
    }
}

impl AudioAnalysis {
    pub fn to_json(&self) -> Json {
        let mut root = BTreeMap::new();
        root.insert("version".into(), Json::Num(1.0));
        root.insert("duration".into(), Json::Num(round_n(self.duration, 4)));
        root.insert("seconds".into(), Json::Num(self.seconds as f64));
        root.insert(
            "energy".into(),
            Json::Arr(
                self.energy
                    .iter()
                    .map(|&(t, rms)| {
                        let mut o = BTreeMap::new();
                        o.insert("time".into(), Json::Num(t));
                        o.insert("rms".into(), Json::Num(rms));
                        Json::Obj(o)
                    })
                    .collect(),
            ),
        );
        root.insert(
            "silences".into(),
            Json::Arr(
                self.silences
                    .iter()
                    .map(|&(start, end)| {
                        let mut o = BTreeMap::new();
                        o.insert("start".into(), Json::Num(start));
                        o.insert("end".into(), Json::Num(end));
                        Json::Obj(o)
                    })
                    .collect(),
            ),
        );
        root.insert(
            "loudnessDb".into(),
            Json::Arr(
                self.loudness_db
                    .iter()
                    .map(|&v| Json::Num(round_n(v, 3)))
                    .collect(),
            ),
        );
        root.insert(
            "dynamicClimax".into(),
            Json::Arr(self.dynamic_climax.iter().map(|&v| Json::Num(v)).collect()),
        );
        Json::Obj(root)
    }
}
