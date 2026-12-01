use std::collections::BTreeMap;
use std::io::{BufRead, BufReader, Read};
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;

use crate::audio::{exact_local_median, median_slice, percentile, rolling_median, smooth, AudioAnalysis};
use crate::json::{round_n, Json};

const FRAME_W: usize = 32;
const FRAME_H: usize = 18;
const FRAME_BYTES: usize = FRAME_W * FRAME_H; // 576 bytes per keyframe

#[derive(Debug, Clone)]
pub struct VideoSignals {
    pub seconds: usize,
    pub action: Option<Vec<f64>>,
    pub raw_motion: Option<Vec<f64>>,
    pub scene_cuts: Vec<f64>,
}

#[derive(Debug, Clone)]
pub struct CrowdClip {
    pub start: f64,
    pub end: f64,
    pub views: f64,
}

#[derive(Debug, Clone)]
pub struct Region {
    pub start: f64,
    pub end: f64,
    pub score: f64,
}

pub fn parse_pts_time(line: &str) -> Option<f64> {
    if !line.contains("showinfo") {
        return None;
    }
    let idx = line.find("pts_time:")?;
    let rest = &line[idx + "pts_time:".len()..];
    let end = rest
        .find(|c: char| c.is_whitespace())
        .unwrap_or(rest.len());
    let val: f64 = rest[..end].parse().ok()?;
    if val.is_finite() {
        Some(val.max(0.0))
    } else {
        None
    }
}

pub fn parse_showinfo_frame(line: &str) -> Option<(Option<usize>, Option<f64>)> {
    if !line.contains("showinfo") || !line.contains("pts_time:") {
        return None;
    }
    let n_idx = line.find("n:").map(|idx| {
        let rest = line[idx + 2..].trim_start();
        let end = rest
            .find(|c: char| !c.is_ascii_digit())
            .unwrap_or(rest.len());
        rest[..end].parse::<usize>().ok()
    }).flatten();
    Some((n_idx, parse_pts_time(line)))
}

pub fn analyze_video_keyframes<P: AsRef<Path>>(
    video_path: P,
    seconds: usize,
) -> VideoSignals {
    if seconds == 0 {
        return VideoSignals {
            seconds: 0,
            action: None,
            raw_motion: None,
            scene_cuts: Vec::new(),
        };
    }

    let mut cmd = Command::new("ffmpeg");
    cmd.args([
        "-hide_banner",
        "-nostdin",
        "-loglevel",
        "info",
        "-skip_frame",
        "nokey",
        "-i",
    ])
    .arg(video_path.as_ref())
    .args([
        "-vf",
        "scale=32:18:flags=fast_bilinear,format=gray,showinfo",
        "-fps_mode",
        "passthrough",
        "-an",
        "-sn",
        "-dn",
        "-f",
        "rawvideo",
        "pipe:1",
    ])
    .stdout(Stdio::piped())
    .stderr(Stdio::piped());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(_) => {
            return VideoSignals {
                seconds,
                action: None,
                raw_motion: None,
                scene_cuts: Vec::new(),
            }
        }
    };

    let stdout = child.stdout.take().unwrap();
    let stderr = child.stderr.take().unwrap();

    // Parse frame index + timestamps from stderr on a background thread so pipes never deadlock
    let pts_handle = thread::spawn(move || {
        let mut pts: Vec<Option<f64>> = Vec::new();
        let reader = BufReader::new(stderr);
        for line in reader.lines().map_while(Result::ok) {
            if let Some((frame_n, t_opt)) = parse_showinfo_frame(&line) {
                if let Some(n) = frame_n {
                    if n >= pts.len() {
                        pts.resize(n + 1, None);
                    }
                    pts[n] = t_opt;
                } else {
                    pts.push(t_opt);
                }
            }
        }
        pts
    });

    let mut out_reader = BufReader::with_capacity(64 * 1024, stdout);
    let mut buf = [0u8; FRAME_BYTES];

    // Stream frame-by-frame, computing diffs incrementally in O(1) memory.
    let mut prev_centered: Option<[f32; FRAME_BYTES]> = None;
    let mut prev_raw: Option<[u8; FRAME_BYTES]> = None;
    let mut prev_hist: Option<[u16; 16]> = None;
    let mut prev_std = 0.0f64;
    let mut frame_deltas: Vec<(usize, f64, f64, f64)> = Vec::new(); // (frame_idx, motion_centered, motion_raw, cut_score)
    let mut frame_idx = 0usize;

    loop {
        if out_reader.read_exact(&mut buf).is_err() {
            break;
        }
        let mut sum = 0.0f64;
        let mut hist = [0u16; 16];
        for &b in &buf {
            sum += b as f64;
            hist[(b >> 4) as usize] += 1;
        }
        let mean = sum / FRAME_BYTES as f64;
        let mut var = 0.0f64;
        let mut centered = [0.0f32; FRAME_BYTES];
        for (i, &b) in buf.iter().enumerate() {
            let d = b as f64 - mean;
            var += d * d;
            centered[i] = d as f32;
        }
        let std_dev = (var / FRAME_BYTES as f64).sqrt();

        if let (Some(pc), Some(pr), Some(ph)) = (prev_centered, prev_raw, prev_hist) {
            let mut abs_centered = 0.0f64;
            let mut abs_raw = 0.0f64;
            for i in 0..FRAME_BYTES {
                abs_centered += (centered[i] - pc[i]).abs() as f64;
                abs_raw += (buf[i] as f64 - pr[i] as f64).abs();
            }
            let diff_centered = if prev_std.min(std_dev) < 3.0 {
                0.0
            } else {
                abs_centered / FRAME_BYTES as f64
            };
            let diff_raw = abs_raw / FRAME_BYTES as f64;

            let mut hist_l1 = 0u32;
            for b in 0..16 {
                hist_l1 += hist[b].abs_diff(ph[b]) as u32;
            }
            let hist_norm = hist_l1 as f64 / (2.0 * FRAME_BYTES as f64);
            let cut_score = hist_norm * 60.0 + diff_centered * 0.6 + diff_raw * 0.35;
            frame_deltas.push((frame_idx, diff_centered, diff_raw, cut_score));
        }

        prev_centered = Some(centered);
        prev_raw = Some(buf);
        prev_hist = Some(hist);
        prev_std = std_dev;
        frame_idx += 1;
    }

    let _ = child.wait();
    let raw_pts = pts_handle.join().unwrap_or_default();
    let mut pts: Vec<f64> = Vec::with_capacity(raw_pts.len());
    let mut last_t = 0.0f64;
    for t_opt in raw_pts {
        if let Some(t) = t_opt {
            last_t = t;
            pts.push(t);
        } else {
            pts.push(last_t);
        }
    }

    if frame_deltas.is_empty() || pts.len() < 2 {
        return VideoSignals {
            seconds,
            action: None,
            raw_motion: None,
            scene_cuts: Vec::new(),
        };
    }

    let mut action_bins = vec![f64::NAN; seconds];
    let mut raw_bins = vec![f64::NAN; seconds];
    let mut scene_cuts = Vec::new();
    let mut cut_scores: Vec<(f64, f64)> = Vec::with_capacity(frame_deltas.len());

    for &(idx, diff_c, diff_r, cut_score) in &frame_deltas {
        if idx >= pts.len() || idx == 0 {
            continue;
        }
        let t_prev = pts[idx - 1];
        let t_curr = pts[idx];
        let a = (t_prev.floor() as isize).max(0) as usize;
        let b = (t_curr.ceil() as usize).min(seconds);
        for s in a..b {
            action_bins[s] = diff_c;
            raw_bins[s] = diff_r;
        }
        cut_scores.push((t_curr, cut_score));
    }

    if action_bins.iter().all(|v| v.is_nan()) {
        return VideoSignals {
            seconds,
            action: None,
            raw_motion: None,
            scene_cuts: Vec::new(),
        };
    }

    interpolate_nans(&mut action_bins);
    interpolate_nans(&mut raw_bins);

    // Compute sustained 7s action lift above rolling 5-min baseline (matching workers/signals.py)
    let sustained = exact_local_median(&action_bins, 7);
    let med_all = median_slice(&sustained);
    let roll = rolling_median(&sustained, 301);
    let mut action = Vec::with_capacity(seconds);
    for i in 0..seconds {
        let base = roll[i].max(med_all).max(1e-3);
        let val = (2.0 * (sustained[i] / base - 1.0)).clamp(0.0, 3.0);
        action.push(round_n(val, 2));
    }

    // Adaptive scene cut threshold: median + 2.5 * MAD (minimum 24.0)
    if !cut_scores.is_empty() {
        let just_scores: Vec<f64> = cut_scores.iter().map(|x| x.1).collect();
        let med = median_slice(&just_scores);
        let devs: Vec<f64> = just_scores.iter().map(|&s| (s - med).abs()).collect();
        let mad = median_slice(&devs).max(4.0);
        let thresh = (med + 2.5 * mad).max(24.0);
        let mut last_cut = -10.0f64;
        for (t, sc) in cut_scores {
            if sc >= thresh && t - last_cut >= 1.5 {
                scene_cuts.push(round_n(t, 3));
                last_cut = t;
            }
        }
    }

    VideoSignals {
        seconds,
        action: Some(action),
        raw_motion: Some(raw_bins),
        scene_cuts,
    }
}

fn interpolate_nans(arr: &mut [f64]) {
    let n = arr.len();
    let valid: Vec<(usize, f64)> = arr
        .iter()
        .enumerate()
        .filter(|(_, v)| !v.is_nan())
        .map(|(i, &v)| (i, v))
        .collect();
    if valid.is_empty() {
        arr.fill(0.0);
        return;
    }
    // Leading NaNs
    for i in 0..valid[0].0 {
        arr[i] = valid[0].1;
    }
    // Interior gaps
    for k in 0..valid.len() - 1 {
        let (i0, v0) = valid[k];
        let (i1, v1) = valid[k + 1];
        if i1 > i0 + 1 {
            let span = (i1 - i0) as f64;
            for i in (i0 + 1)..i1 {
                arr[i] = v0 + (v1 - v0) * ((i - i0) as f64 / span);
            }
        }
    }
    // Trailing NaNs
    let (last_i, last_v) = *valid.last().unwrap();
    for i in (last_i + 1)..n {
        arr[i] = last_v;
    }
}

pub fn compute_hotspots(
    audio: &AudioAnalysis,
    video: &VideoSignals,
    crowd: &[CrowdClip],
    budget: f64,
    before: f64,
    after: f64,
) -> Vec<Region> {
    let seconds = audio.seconds;
    if seconds == 0 {
        return Vec::new();
    }

    let loud_roll = rolling_median(&audio.loudness_db, 301);
    let loud_p90 = percentile(&audio.loudness_db, 90.0);

    let mut lift = vec![0.0f64; seconds];
    let mut peak = vec![0.0f64; seconds];
    for t in 0..seconds {
        lift[t] = (audio.loudness_db[t] - loud_roll[t]).clamp(0.0, 18.0) / 6.0;
        peak[t] = (audio.loudness_db[t] - loud_p90).clamp(0.0, 12.0) / 6.0;
    }
    let s_lift = smooth(&lift, 3);
    let s_peak = smooth(&peak, 3);
    let mut score = vec![0.0f64; seconds];
    for t in 0..seconds {
        score[t] = s_lift[t] + 0.5 * s_peak[t] + 0.35 * audio.dynamic_climax[t];
    }

    if let Some(raw_m) = &video.raw_motion {
        let n = raw_m.len().min(seconds);
        let m_roll = rolling_median(&raw_m[..n], 301);
        let mut m_lift = vec![0.0f64; n];
        for t in 0..n {
            m_lift[t] = (raw_m[t] / m_roll[t].max(1e-3) - 1.0).clamp(0.0, 3.0);
        }
        let s_m = smooth(&m_lift, 3);
        for t in 0..n {
            score[t] += 0.6 * s_m[t];
        }
    }

    // Scene cut density bonus (fast action / montage in movies)
    for &cut_t in &video.scene_cuts {
        let s = cut_t.round() as usize;
        if s < seconds {
            score[s] += 0.25;
        }
    }

    for c in crowd {
        let a = (c.start.max(c.end - 12.0).floor() as isize).max(0) as usize;
        let b = (c.end.ceil() as usize).min(seconds);
        let bonus = (1.0 + 0.75 * (1.0 + c.views.max(0.0)).log10()).min(4.0);
        for s in a..b {
            score[s] += bonus;
        }
    }

    let final_score = smooth(&score, 5);
    choose_regions(&final_score, budget.min(seconds as f64), before, after, 3600)
}

pub fn merge_regions(mut regions: Vec<Region>, gap: f64) -> Vec<Region> {
    regions.sort_by(|a, b| a.start.total_cmp(&b.start));
    let mut out: Vec<Region> = Vec::new();
    for r in regions {
        if let Some(last) = out.last_mut() {
            if r.start <= last.end + gap {
                last.end = last.end.max(r.end);
                last.score = last.score.max(r.score);
                continue;
            }
        }
        out.push(r);
    }
    out
}

pub fn choose_regions(
    score: &[f64],
    budget: f64,
    before: f64,
    after: f64,
    spread: usize,
) -> Vec<Region> {
    let seconds = score.len();
    if seconds == 0 || budget <= 0.0 {
        return Vec::new();
    }
    let mut s = score.to_vec();
    let mut chosen: Vec<Region> = Vec::new();
    let before_i = before.round() as usize;
    let after_i = after.round() as usize;

    let covered_fn = |list: &[Region]| -> f64 {
        merge_regions(list.to_vec(), 1.0)
            .iter()
            .map(|r| r.end - r.start)
            .sum()
    };

    let take = |t: usize, chosen: &mut Vec<Region>, s: &mut Vec<f64>| {
        let st = (t as f64 - before).max(0.0);
        let en = (t as f64 + after).min(seconds as f64);
        chosen.push(Region {
            start: round_n(st, 3),
            end: round_n(en, 3),
            score: round_n(score[t], 3),
        });
        let clear_a = t.saturating_sub(before_i + after_i);
        let clear_b = (t + before_i + after_i).min(seconds);
        for v in &mut s[clear_a..clear_b] {
            *v = f64::NEG_INFINITY;
        }
    };

    // Pass 1: best moment per spread block (1h blocks), best blocks first
    let mut blocks = Vec::new();
    let mut a = 0usize;
    while a < seconds {
        if seconds - a >= 60 {
            let end = (a + spread).min(seconds);
            let max_v = score[a..end]
                .iter()
                .copied()
                .fold(f64::NEG_INFINITY, f64::max);
            blocks.push((max_v, a));
        }
        a += spread;
    }
    blocks.sort_by(|x, y| y.0.total_cmp(&x.0));

    for (_, blk_a) in blocks {
        if covered_fn(&chosen) >= budget * 0.5 {
            break;
        }
        let end = (blk_a + spread).min(seconds);
        if let Some((offset, _)) = s[blk_a..end]
            .iter()
            .enumerate()
            .filter(|(_, v)| v.is_finite())
            .max_by(|x, y| x.1.total_cmp(y.1))
        {
            take(blk_a + offset, &mut chosen, &mut s);
        }
    }

    // Pass 2: best remaining peaks anywhere
    while covered_fn(&chosen) < budget {
        if let Some((idx, _)) = s
            .iter()
            .enumerate()
            .filter(|(_, v)| v.is_finite())
            .max_by(|x, y| x.1.total_cmp(y.1))
        {
            take(idx, &mut chosen, &mut s);
        } else {
            break;
        }
    }

    merge_regions(chosen, 1.0)
}

impl VideoSignals {
    pub fn to_json(&self) -> Json {
        let mut root = BTreeMap::new();
        root.insert("version".into(), Json::Num(2.0));
        root.insert("seconds".into(), Json::Num(self.seconds as f64));
        root.insert(
            "action".into(),
            match &self.action {
                Some(a) => Json::Arr(a.iter().map(|&v| Json::Num(v)).collect()),
                None => Json::Null,
            },
        );
        root.insert(
            "sceneCuts".into(),
            Json::Arr(self.scene_cuts.iter().map(|&t| Json::Num(t)).collect()),
        );
        Json::Obj(root)
    }
}

pub fn hotspots_to_json(
    regions: &[Region],
    budget: f64,
    seconds: usize,
    has_motion: bool,
    crowd_len: usize,
    scene_cuts: usize,
) -> Json {
    let covered: f64 = regions.iter().map(|r| r.end - r.start).sum();
    let mut root = BTreeMap::new();
    root.insert(
        "regions".into(),
        Json::Arr(
            regions
                .iter()
                .map(|r| {
                    let mut o = BTreeMap::new();
                    o.insert("start".into(), Json::Num(r.start));
                    o.insert("end".into(), Json::Num(r.end));
                    o.insert("score".into(), Json::Num(r.score));
                    Json::Obj(o)
                })
                .collect(),
        ),
    );
    root.insert("budget".into(), Json::Num(budget));
    root.insert("covered".into(), Json::Num(round_n(covered, 1)));
    root.insert("duration".into(), Json::Num(seconds as f64));

    let mut sig = BTreeMap::new();
    sig.insert("loudness".into(), Json::Bool(true));
    sig.insert("motion".into(), Json::Bool(has_motion));
    sig.insert("crowdClips".into(), Json::Num(crowd_len as f64));
    sig.insert("sceneCuts".into(), Json::Num(scene_cuts as f64));
    root.insert("signals".into(), Json::Obj(sig));
    Json::Obj(root)
}
