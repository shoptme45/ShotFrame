mod audio;
mod json;
mod picker;
mod sfx;
mod video;
mod wav;

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::io::{self, Read, Write};
use std::path::PathBuf;
use std::process;

use audio::analyze_audio_file;
use json::Json;
use picker::pick_moments_json;
use sfx::mix_sfx_from_json;
use video::{analyze_video_keyframes, compute_hotspots, hotspots_to_json, CrowdClip, VideoSignals};

fn read_input(path_arg: Option<&str>) -> Result<String, String> {
    match path_arg {
        Some(p) => fs::read_to_string(p).map_err(|e| format!("Failed to read {}: {}", p, e)),
        None => {
            let mut s = String::new();
            io::stdin()
                .read_to_string(&mut s)
                .map_err(|e| format!("Failed to read stdin: {}", e))?;
            Ok(s)
        }
    }
}

fn write_output(path_arg: Option<&str>, content: &str) -> Result<(), String> {
    match path_arg {
        Some(p) => {
            let target = PathBuf::from(p);
            if let Some(parent) = target.parent() {
                if !parent.as_os_str().is_empty() {
                    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                }
            }
            let partial = PathBuf::from(format!("{}.partial", p));
            fs::write(&partial, content).map_err(|e| e.to_string())?;
            fs::rename(&partial, &target).map_err(|e| e.to_string())?;
            Ok(())
        }
        None => {
            let mut out = io::stdout().lock();
            out.write_all(content.as_bytes()).map_err(|e| e.to_string())?;
            out.write_all(b"\n").map_err(|e| e.to_string())
        }
    }
}

fn arg_val<'a>(args: &'a [String], flag: &str) -> Option<&'a str> {
    args.windows(2)
        .find(|w| w[0] == flag)
        .map(|w| w[1].as_str())
}

fn cmd_analyze_audio(args: &[String]) -> Result<(), String> {
    let wav_path = args
        .first()
        .ok_or("Usage: shotframe-core analyze-audio <audio.wav> [--out <file>] [--silence-db -35] [--silence-min 0.3]")?;
    let silence_db = arg_val(args, "--silence-db")
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(-35.0);
    let silence_min = arg_val(args, "--silence-min")
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(0.3);
    let out_path = arg_val(args, "--out");
    let analysis = analyze_audio_file(wav_path, silence_db, silence_min)?;
    write_output(out_path, &analysis.to_json().to_string_compact())
}

fn cmd_analyze_video(args: &[String]) -> Result<(), String> {
    let audio_path = args
        .first()
        .ok_or("Usage: shotframe-core analyze-video <audio.wav> <video> [--out-signals <file>] [--out-hotspots <file>] [--budget 1200] [--crowd <file>] [--before 75] [--after 45]")?;
    let video_path = args.get(1).ok_or("Missing <video> argument")?;
    let out_signals = arg_val(args, "--out-signals");
    let out_hotspots = arg_val(args, "--out-hotspots");
    let budget = arg_val(args, "--budget")
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(1200.0);
    let before = arg_val(args, "--before")
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(75.0);
    let after = arg_val(args, "--after")
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(45.0);
    let crowd_path = arg_val(args, "--crowd");

    let audio = analyze_audio_file(audio_path, -35.0, 0.3)?;
    let signals = if video_path == "-" || video_path.is_empty() {
        VideoSignals {
            seconds: audio.seconds,
            action: None,
            raw_motion: None,
            scene_cuts: Vec::new(),
        }
    } else {
        analyze_video_keyframes(video_path, audio.seconds)
    };

    if let Some(sig_path) = out_signals {
        write_output(Some(sig_path), &signals.to_json().to_string_compact())?;
    }

    if let Some(hot_path) = out_hotspots {
        let mut crowd = Vec::new();
        if let Some(cp) = crowd_path {
            if let Ok(raw) = fs::read_to_string(cp) {
                if let Ok(Json::Arr(arr)) = Json::parse(&raw) {
                    for item in arr {
                        if let (Some(start), Some(end)) = (
                            item.get("start").and_then(|v| v.as_f64()),
                            item.get("end").and_then(|v| v.as_f64()),
                        ) {
                            let views = item.get("views").and_then(|v| v.as_f64()).unwrap_or(0.0);
                            crowd.push(CrowdClip { start, end, views });
                        }
                    }
                }
            }
        }
        let regions = compute_hotspots(&audio, &signals, &crowd, budget, before, after);
        let hot_json = hotspots_to_json(
            &regions,
            budget,
            audio.seconds,
            signals.action.is_some(),
            crowd.len(),
            signals.scene_cuts.len(),
        );
        write_output(Some(hot_path), &hot_json.to_string_compact())?;
    }

    let mut summary = BTreeMap::new();
    summary.insert("ok".into(), Json::Bool(true));
    summary.insert("seconds".into(), Json::Num(audio.seconds as f64));
    summary.insert("silences".into(), Json::Num(audio.silences.len() as f64));
    summary.insert("sceneCuts".into(), Json::Num(signals.scene_cuts.len() as f64));
    summary.insert("hasMotion".into(), Json::Bool(signals.action.is_some()));
    println!("{}", Json::Obj(summary).to_string_compact());
    Ok(())
}

fn cmd_pick_moments(args: &[String]) -> Result<(), String> {
    let in_path = arg_val(args, "--input");
    let out_path = arg_val(args, "--output");
    let raw = read_input(in_path)?;
    let req = Json::parse(&raw)?;
    let res = pick_moments_json(&req)?;
    write_output(out_path, &res.to_string_compact())
}

fn cmd_mix_sfx(args: &[String]) -> Result<(), String> {
    let in_path = arg_val(args, "--input");
    let out_path = arg_val(args, "--output").ok_or("Missing --output <file.wav>")?;
    let raw = read_input(in_path)?;
    let spec = Json::parse(&raw)?;
    mix_sfx_from_json(&spec, &PathBuf::from(out_path))
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let res = match args.first().map(|s| s.as_str()) {
        Some("info") | Some("--version") => {
            println!("{{\"engine\":\"shotframe-core\",\"version\":\"0.1.0\",\"rust\":true}}");
            Ok(())
        }
        Some("analyze-audio") => cmd_analyze_audio(&args[1..]),
        Some("analyze-video") => cmd_analyze_video(&args[1..]),
        Some("pick-moments") => cmd_pick_moments(&args[1..]),
        Some("mix-sfx") => cmd_mix_sfx(&args[1..]),
        _ => Err("Usage: shotframe-core <info|analyze-audio|analyze-video|pick-moments|mix-sfx> ...".to_string()),
    };
    if let Err(err) = res {
        eprintln!("shotframe-core error: {}", err);
        process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::audio::{exact_local_median, rolling_median};
    use crate::video::{choose_regions, parse_pts_time};
    use crate::wav::write_wav_i16_mono;
    use std::f64::consts::PI;

    fn temp_path(name: &str) -> PathBuf {
        let mut p = env::temp_dir();
        p.push(format!("shotframe-core-test-{}-{}", process::id(), name));
        p
    }

    #[test]
    fn json_roundtrip_handles_escapes_and_unicode() {
        let src = r#"{"a":12.5,"b":[true,false,null],"text":"hello \"world\"\n\u0041"}"#;
        let parsed = Json::parse(src).unwrap();
        assert_eq!(parsed.get("a").unwrap().as_f64(), Some(12.5));
        assert_eq!(parsed.get("text").unwrap().as_str(), Some("hello \"world\"\nA"));
        let re = Json::parse(&parsed.to_string_compact()).unwrap();
        assert_eq!(parsed, re);
    }

    #[test]
    fn streaming_audio_analysis_detects_silences_and_energy() {
        let wav = temp_path("audio.wav");
        let rate = 16000usize;
        let secs = 6usize;
        let mut samples = vec![0i16; rate * secs];
        // 0-2s: loud tone; 2-4s: silence; 4-6s: louder tone
        for i in 0..(rate * 2) {
            samples[i] = ((2.0 * PI * 440.0 * i as f64 / rate as f64).sin() * 8000.0) as i16;
        }
        for i in (rate * 4)..(rate * 6) {
            samples[i] = ((2.0 * PI * 440.0 * i as f64 / rate as f64).sin() * 18000.0) as i16;
        }
        write_wav_i16_mono(&wav, 16000, &samples).unwrap();
        let out = analyze_audio_file(&wav, -35.0, 0.3).unwrap();
        let _ = fs::remove_file(&wav);

        assert_eq!(out.seconds, 6);
        assert_eq!(out.energy.len(), 12);
        assert_eq!(out.silences.len(), 1);
        assert!((out.silences[0].0 - 2.0).abs() <= 0.1);
        assert!((out.silences[0].1 - 4.0).abs() <= 0.1);
        assert!(out.loudness_db[4] > out.loudness_db[0]);
    }

    #[test]
    fn rolling_median_and_pts_parsing() {
        let vals: Vec<f64> = (0..400).map(|i| if i == 200 { 99.0 } else { 10.0 }).collect();
        let med = rolling_median(&vals, 301);
        assert!((med[200] - 10.0).abs() < 1e-6);
        let loc = exact_local_median(&vals, 7);
        assert!((loc[200] - 10.0).abs() < 1e-6);

        let line = "[Parsed_showinfo_2 @ 0x123] n:  42 pts: 120000 pts_time:12.500 duration:100";
        assert_eq!(parse_pts_time(line), Some(12.5));
        assert_eq!(parse_pts_time("unrelated line"), None);
        assert_eq!(
            crate::video::parse_showinfo_frame("[Parsed_showinfo_2 @ 0x1] n:   0 pts: -100 pts_time:-0.033 duration:33"),
            Some((Some(0), Some(0.0)))
        );
    }

    #[test]
    fn audio_analysis_flushes_trailing_partial_second() {
        let wav = temp_path("partial.wav");
        let rate = 16000usize;
        let samples = vec![4000i16; rate * 9 + (rate * 7) / 10]; // 9.7s
        write_wav_i16_mono(&wav, 16000, &samples).unwrap();
        let out = analyze_audio_file(&wav, -35.0, 0.3).unwrap();
        let _ = fs::remove_file(&wav);
        assert_eq!(out.seconds, 10);
        assert_eq!(out.loudness_db.len(), 10);
    }

    #[test]
    fn picker_preserves_orig_indices_and_matches_3word_phrases() {
        let mut words = vec![
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(0.5)),
                ("end".into(), Json::Num(0.5)),
                ("text".into(), Json::Str("".into())),
            ])),
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(1.0)),
                ("end".into(), Json::Num(1.0)),
                ("text".into(), Json::Str("uh".into())),
            ])),
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(5.0)),
                ("end".into(), Json::Num(5.4)),
                ("text".into(), Json::Str("Watch".into())),
            ])),
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(6.0)),
                ("end".into(), Json::Num(6.4)),
                ("text".into(), Json::Str("this".into())),
            ])),
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(7.0)),
                ("end".into(), Json::Num(7.4)),
                ("text".into(), Json::Str("setup.".into())),
            ])),
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(10.0)),
                ("end".into(), Json::Num(10.4)),
                ("text".into(), Json::Str("Wait".into())),
            ])),
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(10.5)),
                ("end".into(), Json::Num(10.8)),
                ("text".into(), Json::Str("oh".into())),
            ])),
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(10.9)),
                ("end".into(), Json::Num(11.2)),
                ("text".into(), Json::Str("my".into())),
            ])),
            Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(11.3)),
                ("end".into(), Json::Num(11.7)),
                ("text".into(), Json::Str("god!".into())),
            ])),
        ];
        for k in 0..50 {
            let t = 12.0 + k as f64 * 0.5;
            words.push(Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(t)),
                ("end".into(), Json::Num(t + 0.3)),
                ("text".into(), Json::Str(if k == 49 { "end.".into() } else { "word".into() })),
            ])));
        }
        let energy: Vec<Json> = (0..100)
            .map(|k| {
                Json::Obj(BTreeMap::from([
                    ("time".into(), Json::Num(k as f64 * 0.5)),
                    ("rms".into(), Json::Num(if (20..=30).contains(&k) { 0.5 } else { 0.05 })),
                ]))
            })
            .collect();
        let req = Json::Obj(BTreeMap::from([
            ("words".into(), Json::Arr(words)),
            ("energy".into(), Json::Arr(energy)),
            ("duration".into(), Json::Num(60.0)),
            ("count".into(), Json::Num(1.0)),
            ("minDuration".into(), Json::Num(20.0)),
            ("maxDuration".into(), Json::Num(35.0)),
        ]));
        let res = pick_moments_json(&req).unwrap();
        let arr = res.as_arr().unwrap();
        assert_eq!(arr.len(), 1);
        assert_eq!(arr[0].get("i").unwrap().as_i64(), Some(2));
        assert!(arr[0].get("raw").unwrap().as_f64().unwrap() > 25.0);
    }

    #[test]
    fn picker_handles_long_transcript_and_scene_cuts() {
        let mut words = Vec::new();
        let mut energy = Vec::new();
        let mut t = 0.0f64;
        for idx in 0..1200 {
            let hot = idx >= 400 && idx <= 440;
            let text = if hot {
                if idx % 3 == 0 {
                    "Hahaha!"
                } else {
                    "insane!"
                }
            } else if idx % 10 == 9 {
                "today."
            } else {
                "talk"
            };
            words.push(Json::Obj(BTreeMap::from([
                ("start".into(), Json::Num(t)),
                ("end".into(), Json::Num(t + 0.3)),
                ("text".into(), Json::Str(text.into())),
            ])));
            energy.push(Json::Obj(BTreeMap::from([
                ("time".into(), Json::Num((t * 2.0).floor() / 2.0)),
                ("rms".into(), Json::Num(if hot { 0.4 } else { 0.05 })),
            ])));
            t += 0.5;
        }
        let req = Json::Obj(BTreeMap::from([
            ("words".into(), Json::Arr(words)),
            ("energy".into(), Json::Arr(energy)),
            ("duration".into(), Json::Num(t)),
            ("count".into(), Json::Num(3.0)),
            ("minDuration".into(), Json::Num(20.0)),
            ("maxDuration".into(), Json::Num(60.0)),
            ("sceneCuts".into(), Json::Arr(vec![Json::Num(185.0), Json::Num(235.0)])),
        ]));
        let res = pick_moments_json(&req).unwrap();
        let arr = res.as_arr().unwrap();
        assert!(!arr.is_empty());
        assert!(arr[0].get("start").unwrap().as_f64().unwrap() < 210.0);
        assert!(arr[0].get("end").unwrap().as_f64().unwrap() > 205.0);
    }

    #[test]
    fn choose_regions_spreads_across_movie_hours() {
        let mut score = vec![0.1; 7200];
        score[600] = 5.0;
        score[4500] = 4.5;
        let regions = choose_regions(&score, 400.0, 75.0, 45.0, 3600);
        assert!(regions.iter().any(|r| r.start < 600.0 && r.end > 600.0));
        assert!(regions.iter().any(|r| r.start < 4500.0 && r.end > 4500.0));
    }

    #[test]
    fn sfx_mixer_applies_soft_limiter_and_writes_wav() {
        let src = temp_path("beep-src.wav");
        let out = temp_path("mix-out.wav");
        let clip: Vec<i16> = vec![20000; 2400];
        write_wav_i16_mono(&src, 48000, &clip).unwrap();

        let spec = Json::Obj(BTreeMap::from([
            ("duration".into(), Json::Num(1.0)),
            (
                "cues".into(),
                Json::Arr(vec![Json::Obj(BTreeMap::from([
                    ("at".into(), Json::Num(0.2)),
                    ("file".into(), Json::Str(src.to_string_lossy().into_owned())),
                    ("gainDb".into(), Json::Num(0.0)),
                ]))]),
            ),
            (
                "beeps".into(),
                Json::Arr(vec![Json::Obj(BTreeMap::from([
                    ("start".into(), Json::Num(0.5)),
                    ("end".into(), Json::Num(0.7)),
                ]))]),
            ),
        ]));
        mix_sfx_from_json(&spec, &out).unwrap();
        let mixed = crate::wav::read_wav_i16_mono(&out, 48000).unwrap();
        let _ = fs::remove_file(&src);
        let _ = fs::remove_file(&out);
        assert_eq!(mixed.len(), 48000);
        assert!(mixed[(0.22 * 48000.0) as usize] > 15000);
        let beep_peak = mixed[((0.55 * 48000.0) as usize)..((0.65 * 48000.0) as usize)]
            .iter()
            .map(|&v| v.abs())
            .max()
            .unwrap();
        assert!(beep_peak > 3000);
    }
}
