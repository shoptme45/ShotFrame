use std::collections::HashMap;
use std::f64::consts::PI;
use std::fs;
use std::path::Path;

use crate::json::Json;
use crate::wav::{read_wav_i16_mono, write_wav_i16_mono};

pub fn mix_sfx_from_json(spec: &Json, output_path: &Path) -> Result<(), String> {
    let rate = 48000u32;
    let duration = spec
        .get("duration")
        .and_then(|v| v.as_f64())
        .ok_or("Missing duration")?
        .clamp(0.01, 7200.0);
    let count = (duration * rate as f64).ceil().max(1.0) as usize;
    let mut mix = vec![0.0f32; count];
    let mut cache: HashMap<String, Vec<i16>> = HashMap::new();

    let mut load_sound = |path_str: &str| -> Option<Vec<i16>> {
        if let Some(cached) = cache.get(path_str) {
            return Some(cached.clone());
        }
        let loaded = read_wav_i16_mono(path_str, rate).ok()?;
        cache.insert(path_str.to_string(), loaded.clone());
        Some(loaded)
    };

    let add_clip = |buf: &mut [f32], clip: &[i16], at_sec: f64, gain: f32| {
        let offset = (at_sec * rate as f64).round() as isize;
        for (i, &sample) in clip.iter().enumerate() {
            let pos = offset + i as isize;
            if pos < 0 {
                continue;
            }
            let pos = pos as usize;
            if pos >= buf.len() {
                break;
            }
            buf[pos] += (sample as f32 / 32768.0) * gain;
        }
    };

    // Automatic beat accents
    if let Some(beats) = spec.get("beats").and_then(|v| v.as_arr()) {
        for b in beats {
            if let (Some(at), Some(file), Some(gain_db)) = (
                b.get("at").and_then(|v| v.as_f64()),
                b.get("file").and_then(|v| v.as_str()),
                b.get("gainDb").and_then(|v| v.as_f64()),
            ) {
                if let Some(clip) = load_sound(file) {
                    let gain = 10f32.powf(gain_db as f32 / 20.0);
                    add_clip(&mut mix, &clip, at, gain);
                }
            }
        }
    }

    // Explicit cues
    if let Some(cues) = spec.get("cues").and_then(|v| v.as_arr()) {
        for c in cues {
            if let (Some(at), Some(file), Some(gain_db)) = (
                c.get("at").and_then(|v| v.as_f64()),
                c.get("file").and_then(|v| v.as_str()),
                c.get("gainDb").and_then(|v| v.as_f64()),
            ) {
                if let Some(clip) = load_sound(file) {
                    let gain = 10f32.powf(gain_db as f32 / 20.0);
                    add_clip(&mut mix, &clip, at, gain);
                }
            }
        }
    }

    // 1 kHz censor beeps
    if let Some(beeps) = spec.get("beeps").and_then(|v| v.as_arr()) {
        let beep_gain = 10f64.powf(-18.0 / 20.0);
        for b in beeps {
            if let (Some(start), Some(end)) = (
                b.get("start").and_then(|v| v.as_f64()),
                b.get("end").and_then(|v| v.as_f64()),
            ) {
                let a = ((start * rate as f64).round() as isize).max(0) as usize;
                let z = ((end * rate as f64).round() as usize).min(count);
                for i in a..z {
                    let env = ((i - a) as f64 / 240.0)
                        .min((z - i) as f64 / 240.0)
                        .min(1.0);
                    let val = (2.0 * PI * 1000.0 * i as f64 / rate as f64).sin() * beep_gain * env;
                    mix[i] += val as f32;
                }
            }
        }
    }

    // Soft-knee limiter above 0.88 FS so layered SFX never harshly clip
    let mut pcm = Vec::with_capacity(count);
    for &x in &mix {
        let limited = if x.abs() <= 0.88 {
            x
        } else {
            let sign = x.signum();
            let over = (x.abs() - 0.88) / 0.12;
            sign * (0.88 + 0.119 * over.tanh())
        };
        let s = (limited * 32767.0).round().clamp(-32767.0, 32767.0) as i16;
        pcm.push(s);
    }

    if let Some(parent) = output_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    write_wav_i16_mono(output_path, rate, &pcm).map_err(|e| format!("Write WAV failed: {}", e))
}
