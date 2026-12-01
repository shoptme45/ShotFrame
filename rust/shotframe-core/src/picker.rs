use std::collections::{BTreeMap, HashSet};

use crate::json::{round_n, Json};
use crate::video::CrowdClip;

const PLAY_MAX: f64 = 60.0;
const ACTION_KEEP: f64 = 2.5;

#[derive(Debug, Clone)]
pub struct Word {
    pub orig_idx: usize,
    pub start: f64,
    pub end: f64,
    pub text: String,
    pub lower: String,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct MomentShape {
    pub label: String,
    pub min: f64,
    pub max: f64,
    pub play_lo: f64,
    pub play_hi: f64,
    pub payoff_early: f64,
    pub payoff_late: f64,
    pub cut: bool,
    pub ending: bool,
    pub after: Option<f64>,
}

fn clamp(v: f64, lo: f64, hi: f64) -> f64 {
    v.max(lo).min(hi)
}

fn is_laugh(w: &str) -> bool {
    let b = w.trim_matches(|c: char| !c.is_alphanumeric() && c != '\'');
    if b.is_empty() {
        return false;
    }
    matches!(b, "lol" | "lmao" | "lmfao" | "hah" | "dying" | "i'm dead")
        || b.starts_with("haha")
        || b.starts_with("hehe")
        || b.starts_with("laugh")
        || w.contains("(laugh")
}

fn is_strong_single(w: &str) -> bool {
    let b = w.trim_matches(|c: char| !c.is_alphanumeric() && c != '\'');
    matches!(
        b,
        "omg" | "insane" | "holy" | "unbelievable" | "clutch"
    )
}

fn is_strong_pair(pair: &str, tri: &str) -> bool {
    pair.contains("let's go")
        || pair.contains("lets go")
        || pair.contains("no way")
        || pair.contains("what the")
        || tri.contains("oh my god")
        || tri.contains("oh my gosh")
        || tri.contains("we did it")
}

fn is_weak(w: &str) -> bool {
    let b = w.trim_matches(|c: char| !c.is_alphanumeric() && c != '\'');
    matches!(
        b,
        "crazy" | "wow" | "bro" | "dude" | "yo" | "wait" | "yes" | "nah"
    ) || (b.starts_with("yo") && b.chars().all(|c| c == 'y' || c == 'o'))
        || (b.starts_with("ye") && b.chars().all(|c| c == 'y' || c == 'e' || c == 's'))
}

fn is_clip_cue(pair: &str) -> bool {
    pair.contains("clip that")
        || pair.contains("clip it")
        || pair.contains("clip this")
        || pair.contains("clipped")
        || pair.contains("that's a clip")
}

fn is_hook_word(w: &str) -> bool {
    let b = w.trim_matches(|c: char| !c.is_alphanumeric() && c != '\'');
    matches!(
        b,
        "how"
            | "why"
            | "stop"
            | "mistake"
            | "secret"
            | "first"
            | "never"
            | "always"
            | "what"
            | "here"
            | "because"
            | "guess"
            | "watch"
    )
}

fn is_movie_dramatic(pair: &str, tri: &str, w: &str) -> bool {
    let b = w.trim_matches(|c: char| !c.is_alphanumeric() && c != '\'');
    matches!(
        b,
        "listen" | "promise" | "truth" | "dead" | "kill" | "run" | "escape" | "remember"
            | "swear" | "trust" | "betrayed" | "secret" | "impossible" | "stop" | "please"
    ) || pair.contains("the truth")
        || pair.contains("told you")
        || pair.contains("what happened")
        || pair.contains("don't go")
        || pair.contains("get out")
        || pair.contains("look at")
        || tri.contains("listen to me")
        || tri.contains("wait a minute")
}

fn is_filler_opening(opening: &str) -> bool {
    let first = opening.split_whitespace().next().unwrap_or("");
    let b = first.trim_matches(|c: char| !c.is_alphanumeric());
    matches!(
        b,
        "and" | "but" | "so" | "like" | "uh" | "um" | "or" | "because" | "cause" | "then" | "yeah" | "okay" | "ok"
    )
}

fn ends_sentence(text: &str) -> bool {
    matches!(text.chars().last(), Some('.' | '!' | '?'))
}

fn clip_count(count_json: Option<&Json>, duration: f64) -> usize {
    if let Some(n) = count_json.and_then(|v| v.as_i64()) {
        if n >= 1 {
            return n as usize;
        }
    }
    ((duration / 660.0).round() as usize).clamp(3, 12)
}

struct LoudnessIndex {
    rms: Vec<f64>,
    pref: Vec<f64>,
    bin: f64,
    median: f64,
    p90: f64,
    available: bool,
}

impl LoudnessIndex {
    fn from_json(arr: &[Json]) -> Self {
        let mut rms = Vec::with_capacity(arr.len());
        let mut t0 = None;
        let mut t1 = None;
        for item in arr {
            if let Some(r) = item.get("rms").and_then(|v| v.as_f64()) {
                rms.push(r.max(0.0));
                if t0.is_none() {
                    t0 = item.get("time").and_then(|v| v.as_f64());
                } else if t1.is_none() {
                    t1 = item.get("time").and_then(|v| v.as_f64());
                }
            }
        }
        let bin = match (t0, t1) {
            (Some(a), Some(b)) if b > a => b - a,
            _ => 0.5,
        };
        let mut sorted = rms.clone();
        sorted.sort_by(|a, b| a.total_cmp(b));
        let median = sorted.get(sorted.len() / 2).copied().unwrap_or(0.0);
        let p90 = sorted
            .get((sorted.len() as f64 * 0.9) as usize)
            .copied()
            .unwrap_or(0.0);
        let mut pref = Vec::with_capacity(rms.len() + 1);
        pref.push(0.0);
        for &v in &rms {
            pref.push(pref.last().unwrap() + v);
        }
        let available = !rms.is_empty() && median > 0.0;
        Self {
            rms,
            pref,
            bin,
            median,
            p90,
            available,
        }
    }

    fn at(&self, a: f64, b: f64) -> (f64, f64) {
        if !self.available {
            return (1.0, 1.0);
        }
        let n = self.rms.len();
        let i = ((a / self.bin).floor() as isize).clamp(0, (n - 1) as isize) as usize;
        let j = ((b / self.bin).ceil() as isize).clamp((i + 1) as isize, n as isize) as usize;
        let mut max_v = 0.0f64;
        for &v in &self.rms[i..j] {
            if v > max_v {
                max_v = v;
            }
        }
        let ratio = (self.pref[j] - self.pref[i]) / (j - i) as f64 / self.median;
        let peak = if self.p90 > 0.0 {
            max_v / self.p90
        } else {
            1.0
        };
        (ratio, peak)
    }
}

pub fn pick_moments_json(req: &Json) -> Result<Json, String> {
    let words_arr = req
        .get("words")
        .and_then(|v| v.as_arr())
        .ok_or("Missing words array")?;

    let mut words = Vec::with_capacity(words_arr.len());
    for (orig_idx, item) in words_arr.iter().enumerate() {
        let start = item.get("start").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let end = item.get("end").and_then(|v| v.as_f64()).unwrap_or(start);
        let text = item
            .get("text")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if end > start && !text.trim().is_empty() {
            words.push(Word {
                orig_idx,
                start,
                end,
                lower: text.to_lowercase(),
                text,
            });
        }
    }

    let duration = req
        .get("duration")
        .and_then(|v| v.as_f64())
        .filter(|&d| d > 0.0)
        .unwrap_or_else(|| words.last().map(|w| w.end).unwrap_or(0.0));

    let shape = req.get("shape").and_then(|s| {
        if matches!(s, Json::Null) {
            return None;
        }
        let play = s.get("play").and_then(|v| v.as_arr())?;
        let payoff = s.get("payoff").and_then(|v| v.as_arr())?;
        Some(MomentShape {
            label: s
                .get("label")
                .and_then(|v| v.as_str())
                .unwrap_or("moment")
                .to_string(),
            min: s.get("min").and_then(|v| v.as_f64()).unwrap_or(15.0),
            max: s.get("max").and_then(|v| v.as_f64()).unwrap_or(60.0),
            play_lo: play.first().and_then(|v| v.as_f64()).unwrap_or(15.0),
            play_hi: play.get(1).and_then(|v| v.as_f64()).unwrap_or(45.0),
            payoff_early: payoff.first().and_then(|v| v.as_f64()).unwrap_or(0.35),
            payoff_late: payoff.get(1).and_then(|v| v.as_f64()).unwrap_or(0.85),
            cut: s.get("cut").and_then(|v| v.as_bool()).unwrap_or(false),
            ending: s.get("ending").and_then(|v| v.as_bool()).unwrap_or(false),
            after: s.get("after").and_then(|v| v.as_f64()),
        })
    });

    let min_dur = shape
        .as_ref()
        .map(|s| s.min)
        .or_else(|| req.get("minDuration").and_then(|v| v.as_f64()))
        .unwrap_or(45.0);
    let max_dur = shape
        .as_ref()
        .map(|s| s.max)
        .or_else(|| req.get("maxDuration").and_then(|v| v.as_f64()))
        .unwrap_or(90.0);

    if words.len() < 8 || duration < min_dur {
        return Ok(Json::Arr(Vec::new()));
    }

    let n = words.len();
    let wanted = clip_count(req.get("count"), duration);
    let threshold = req.get("threshold").and_then(|v| v.as_f64()).unwrap_or(0.6);
    let padding = req.get("padding").and_then(|v| v.as_f64()).unwrap_or(0.12);
    let category_focus = req
        .get("categoryFocus")
        .and_then(|v| v.as_str())
        .unwrap_or("all")
        .to_lowercase();
    let custom_terms: Vec<String> = category_focus
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| t.len() >= 3 && !matches!(*t, "all" | "funny" | "highlight" | "clippable" | "gaming" | "custom"))
        .map(|s| s.to_string())
        .collect();

    let energy_arr = req
        .get("energy")
        .and_then(|v| v.as_arr())
        .map(|a| a)
        .unwrap_or(&[]);
    let loud = LoudnessIndex::from_json(energy_arr);

    let secs = duration.ceil() as usize;
    let action_arr: Vec<f64> = req
        .get("action")
        .and_then(|v| v.as_arr())
        .map(|a| {
            a.iter()
                .map(|x| x.as_f64().unwrap_or(0.0))
                .collect()
        })
        .unwrap_or_default();

    let mut game = vec![0.0f64; secs + 1];
    if !action_arr.is_empty() {
        for t in 0..=secs {
            let mut m = 0.0f64;
            for d in -2isize..=2isize {
                let idx = t as isize + d;
                if idx >= 0 && (idx as usize) < action_arr.len() {
                    m = m.max(action_arr[idx as usize]);
                }
            }
            game[t] = m;
        }
    }

    let scene_cuts: Vec<f64> = req
        .get("sceneCuts")
        .and_then(|v| v.as_arr())
        .map(|a| a.iter().filter_map(|x| x.as_f64()).collect())
        .unwrap_or_default();

    let crowd: Vec<CrowdClip> = req
        .get("crowd")
        .and_then(|v| v.as_arr())
        .map(|a| {
            a.iter()
                .filter_map(|c| {
                    let start = c.get("start").and_then(|v| v.as_f64())?;
                    let end = c.get("end").and_then(|v| v.as_f64())?;
                    let views = c.get("views").and_then(|v| v.as_f64()).unwrap_or(0.0);
                    Some(CrowdClip { start, end, views })
                })
                .collect()
        })
        .unwrap_or_default();

    let chatty: Vec<f64> = req
        .get("chatSignal")
        .and_then(|v| v.as_arr())
        .map(|a| a.iter().map(|x| x.as_f64().unwrap_or(0.0)).collect())
        .unwrap_or_default();

    // Prefix sums
    let mut pref_laugh = vec![0usize; n + 1];
    let mut pref_strong = vec![0usize; n + 1];
    let mut pref_weak = vec![0usize; n + 1];
    let mut pref_clip = vec![0usize; n + 1];
    let mut pref_exclaim = vec![0usize; n + 1];
    let mut pref_drama = vec![0usize; n + 1];
    let mut pref_custom = vec![0usize; n + 1];

    let mut is_start = vec![false; n];
    let mut is_end = vec![false; n];

    let mut cue_sec = vec![0.0f64; secs + 1];
    let mut speech_sec = vec![0u8; secs + 1];

    for i in 0..n {
        let prev2_lower = if i > 1 { words[i - 2].lower.as_str() } else { "" };
        let prev_lower = if i > 0 { words[i - 1].lower.as_str() } else { "" };
        let cur_lower = words[i].lower.as_str();
        let pair = format!("{} {}", prev_lower, cur_lower);
        let tri = format!("{} {} {}", prev2_lower, prev_lower, cur_lower);

        let l = if is_laugh(cur_lower) { 1 } else { 0 };
        let st = if is_strong_single(cur_lower) || is_strong_pair(&pair, &tri) {
            1
        } else {
            0
        };
        let wk = if is_weak(cur_lower) { 1 } else { 0 };
        let cl = if is_clip_cue(&pair) || tri.contains("that's a clip") {
            1
        } else {
            0
        };
        let ex = if matches!(words[i].text.chars().last(), Some('!' | '?')) {
            1
        } else {
            0
        };
        let dr = if is_movie_dramatic(&pair, &tri, cur_lower) {
            1
        } else {
            0
        };
        let cu = if !custom_terms.is_empty()
            && custom_terms
                .iter()
                .any(|term| cur_lower.contains(term.as_str()) || pair.contains(term.as_str()))
        {
            1
        } else {
            0
        };

        pref_laugh[i + 1] = pref_laugh[i] + l;
        pref_strong[i + 1] = pref_strong[i] + st;
        pref_weak[i + 1] = pref_weak[i] + wk;
        pref_clip[i + 1] = pref_clip[i] + cl;
        pref_exclaim[i + 1] = pref_exclaim[i] + ex;
        pref_drama[i + 1] = pref_drama[i] + dr;
        pref_custom[i + 1] = pref_custom[i] + cu;

        is_start[i] = i == 0
            || ends_sentence(&words[i - 1].text)
            || (words[i].start - words[i - 1].end) > 0.7;
        is_end[i] = i == n - 1
            || ends_sentence(&words[i].text)
            || (words[i + 1].start - words[i].end) > 0.6;

        let s_idx = (words[i].start.floor() as isize).clamp(0, secs as isize) as usize;
        speech_sec[s_idx] = 1;
        cue_sec[s_idx] += (l as f64) * 3.0
            + (st as f64) * 2.5
            + (cl as f64) * 4.0
            + (dr as f64) * 1.4
            + (cu as f64) * 5.0
            + if words[i].text.ends_with('!') { 0.6 } else { 0.0 }
            + if words[i].text.ends_with('?') { 0.3 } else { 0.0 };
    }

    for c in &crowd {
        let w = (1.0 + 0.75 * (1.0 + c.views.max(0.0)).log10()).min(4.0);
        let a = (c.start.max(c.end - 12.0).floor() as isize).clamp(0, secs as isize) as usize;
        let b = (c.end.ceil() as isize).clamp(0, secs as isize) as usize;
        for t in a..=b {
            cue_sec[t] += w;
            speech_sec[t] = 1;
        }
    }

    for t in 0..(secs + 1).min(chatty.len()) {
        if chatty[t] > 0.0 {
            cue_sec[t] += 1.5 * chatty[t];
            if chatty[t] >= 1.0 {
                speech_sec[t] = 1;
            }
        }
    }

    let mut live_pref = vec![0usize; secs + 2];
    for t in 0..=secs {
        live_pref[t + 1] = live_pref[t] + if game[t] >= ACTION_KEEP { 1 } else { 0 };
    }
    let live_in = |a: f64, b: f64| -> f64 {
        let i = (a.ceil() as isize).clamp(0, (secs + 1) as isize) as usize;
        let j = (b.floor() as isize).clamp(0, (secs + 1) as isize) as usize;
        if j > i {
            (live_pref[j] - live_pref[i]) as f64
        } else {
            0.0
        }
    };

    let mut long_gap = vec![0.0f64; n];
    let mut cut_pref = vec![0.0f64; n];
    for i in 1..n {
        let gap = words[i].start - words[i - 1].end;
        let keep_s = live_in(words[i - 1].end, words[i].start);
        long_gap[i] = long_gap[i - 1] + (gap - 1.5 - keep_s).max(0.0);
        cut_pref[i] = cut_pref[i - 1]
            + if gap > threshold {
                (gap - 2.0 * padding - keep_s).max(0.0)
            } else {
                0.0
            };
    }

    let kept_len = |i: usize, j: usize| -> f64 {
        words[j].end - words[i].start - (cut_pref[j] - cut_pref[i]) + 2.0 * padding
    };

    let first_at = |t: f64| -> usize {
        words.partition_point(|w| w.start < t)
    };

    let mut excite = vec![0.0f64; secs + 1];
    for t in 0..=secs {
        let ka = t.saturating_sub(3);
        let kb = (t + 3).min(secs);
        let mut c = 0.0;
        let mut talk = 0u32;
        for k in ka..=kb {
            c += cue_sec[k];
            talk += speech_sec[k] as u32;
        }
        if talk == 0 && game[t] < ACTION_KEEP {
            continue;
        }
        let (ratio, peak) = loud.at((t as f64 - 1.5).max(0.0), t as f64 + 1.5);
        let loud_boost = if talk > 0 {
            2.5 * clamp(peak - 1.0, 0.0, 1.5) + 1.5 * clamp(ratio - 1.0, 0.0, 2.0)
        } else {
            0.0
        };
        excite[t] = c + loud_boost + 1.5 * game[t];
    }

    let mut order: Vec<usize> = (0..=secs)
        .filter(|&t| (t as f64) > 4.0 && (t as f64) < duration - 2.0)
        .collect();
    order.sort_by(|&a, &b| excite[b].total_cmp(&excite[a]));

    let spacing = shape
        .as_ref()
        .map(|s| (s.max * 0.6).max(12.0))
        .unwrap_or(25.0);
    let max_peaks = (wanted * 5).max(20);
    let mut peaks: Vec<usize> = Vec::with_capacity(max_peaks);
    for t in order {
        if peaks.len() >= max_peaks {
            break;
        }
        if peaks.iter().all(|&p| (p as f64 - t as f64).abs() >= spacing) {
            peaks.push(t);
        }
    }

    let hi = shape
        .as_ref()
        .map(|s| s.play_hi)
        .unwrap_or_else(|| (PLAY_MAX - 1.0).min(max_dur));
    let target = shape
        .as_ref()
        .map(|s| (s.play_lo + s.play_hi) * 0.5)
        .unwrap_or(hi - 2.0);
    let lo = shape
        .as_ref()
        .map(|s| s.play_lo)
        .unwrap_or(target - 10.0);
    let (early, late) = shape
        .as_ref()
        .map(|s| (s.payoff_early, s.payoff_late))
        .unwrap_or((0.35, 0.85));

    let near_scene_cut = |t: f64| -> bool {
        if scene_cuts.is_empty() {
            return false;
        }
        let idx = scene_cuts.partition_point(|&c| c < t - 1.2);
        (idx < scene_cuts.len() && (scene_cuts[idx] - t).abs() <= 1.2)
            || (idx > 0 && (scene_cuts[idx - 1] - t).abs() <= 1.2)
    };

    let game_at = |t: f64| -> f64 {
        let idx = (t.round() as isize).clamp(0, secs as isize) as usize;
        game[idx]
    };
    let chat_at = |t: f64| -> f64 {
        if chatty.is_empty() {
            return 0.0;
        }
        let base = t.round() as isize;
        (-2..=2)
            .filter_map(|d| {
                let idx = (base + d).clamp(0, secs as isize) as usize;
                chatty.get(idx).copied()
            })
            .fold(0.0, f64::max)
    };

    #[derive(Clone)]
    struct Cand {
        start: f64,
        end: f64,
        orig_i: usize,
        orig_j: usize,
        p: f64,
        raw: f64,
        category: &'static str,
        peak: f64,
        kept: f64,
        crowd: f64,
        scene_aligned: bool,
        lesson: Option<String>,
    }

    let lessons_traits = req.get("lessons").and_then(|l| l.get("traits")).and_then(|t| t.as_obj());
    fn trait_label(k: &str) -> &str {
        match k {
            "laugh" => "laughing moments",
            "hype" => "hype moments",
            "clipCue" => "\"clip that\" moments",
            "loud" => "loud reactions",
            "action" => "on-screen action",
            "chat" => "chat spikes",
            "crowd" => "moments viewers clipped",
            "category:funny" => "funny moments",
            "category:highlight" => "highlights",
            "category:clippable" => "talking moments",
            _ => k,
        }
    }

    let mut candidates: Vec<Cand> = Vec::new();
    for p_sec in peaks {
        let p = p_sec as f64;
        let i_from = first_at(p - max_dur + 2.0);
        let i_to = first_at(p - 3.0).min(n);
        let j_from = first_at(p + 1.5);
        let j_to = first_at(
            shape
                .as_ref()
                .and_then(|s| s.after.map(|a| p + a))
                .unwrap_or(p + max_dur - 4.0),
        )
        .min(n);

        let gap_before = || -> f64 {
            let mut g = 0.0f64;
            let k0 = first_at(p - 1.5).max(1);
            for k in k0..n {
                if words[k].start > p + 0.5 {
                    break;
                }
                g = g.max(words[k].start - words[k - 1].end);
            }
            g
        };
        let reveal = if shape.as_ref().map(|s| s.cut).unwrap_or(false) {
            if gap_before() > threshold {
                6.0
            } else {
                -5.0
            }
        } else {
            0.0
        };

        let mut best: Option<Cand> = None;
        for i in i_from..i_to {
            if !is_start[i] {
                continue;
            }
            let start = (words[i].start - 0.08).max(0.0);
            let mut open_words = Vec::with_capacity(8);
            for k in i..(i + 8).min(n) {
                open_words.push(words[k].lower.as_str());
            }
            let opening = open_words.join(" ");
            let has_hook_open = open_words.iter().any(|w| is_hook_word(w));
            let setup = if i == 0 || words[i].start - words[i - 1].end > 0.7 {
                3.0
            } else {
                1.0
            } + if is_filler_opening(&opening) { -4.0 } else { 0.0 }
                + if opening.contains('?') { 2.0 } else { 0.0 };

            let cut_start = near_scene_cut(start);

            for j in j_from.saturating_sub(1).max(i + 1)..j_to {
                if !is_end[j] {
                    continue;
                }
                let end = (words[j].end + 0.1).min(duration);
                let len = end - start;
                if len < min_dur {
                    continue;
                }
                if len > max_dur {
                    break;
                }
                let k = kept_len(i, j);
                if k > hi {
                    break;
                }
                let (ratio, peak) = loud.at(start, end);
                let density = (j + 1 - i) as f64 / len;

                let laughs = (pref_laugh[j + 1] - pref_laugh[i]).min(3) as f64;
                let weaks = (pref_weak[j + 1] - pref_weak[i]).min(4) as f64;
                let strongs = (pref_strong[j + 1] - pref_strong[i]).min(3) as f64;
                let exclaims = (pref_exclaim[j + 1] - pref_exclaim[i]).min(4) as f64;
                let clips_c = (pref_clip[j + 1] - pref_clip[i]).min(1) as f64;
                let dramas = (pref_drama[j + 1] - pref_drama[i]).min(4) as f64;
                let customs = (pref_custom[j + 1] - pref_custom[i]).min(4) as f64;

                let mut funny = 22.0 * laughs + 5.0 * weaks + 8.0 * clamp(ratio - 1.0, 0.0, 2.0);
                let mut highlight = 14.0 * strongs
                    + 18.0 * clamp(peak - 1.0, 0.0, 1.5)
                    + 10.0 * clamp(ratio - 1.0, 0.0, 2.0)
                    + 3.0 * exclaims
                    + 3.5 * dramas;
                let mut clippable = 30.0 * clips_c
                    + if has_hook_open { 14.0 } else { 0.0 }
                    + if opening.contains('?') { 8.0 } else { 0.0 }
                    + (density * 4.0).min(12.0)
                    + 2.5 * dramas;

                // Apply category focus preference
                match category_focus.as_str() {
                    "funny" => funny *= 1.35,
                    "highlight" => highlight *= 1.35,
                    "clippable" => clippable *= 1.35,
                    "gaming" => {
                        highlight += 4.0 * game_at(p);
                    }
                    _ => {}
                }

                let (category, top_score) = if funny >= highlight && funny >= clippable {
                    ("funny", funny)
                } else if highlight >= clippable {
                    ("highlight", highlight)
                } else {
                    ("clippable", clippable)
                };
                let base = top_score + 0.2 * (funny + highlight + clippable - top_score);

                let pos = (p - start) / len;
                let payoff = if pos >= early && pos <= late {
                    6.0
                } else {
                    -12.0 * (pos - early).abs().min((pos - late).abs())
                };
                let settle = if loud.available {
                    let tail = loud.at((end - 1.5).max(start), end).0;
                    let mid = loud.at((p - 1.0).max(0.0), p + 1.0).0;
                    2.0 * clamp(mid - tail, 0.0, 2.0)
                } else {
                    0.0
                };
                let fit = (if k >= lo && k <= hi {
                    0.0
                } else {
                    -1.2 * if k < lo { lo - k } else { k - hi }
                }) - 0.25 * (k - target).abs();
                let dead = -0.8 * (long_gap[j] - long_gap[i]);
                let thin = if density < 1.0 { -4.0 } else { 0.0 };

                let ending_bonus = if shape.as_ref().map(|s| s.ending).unwrap_or(false) {
                    let e_idx = first_at(end - 3.0);
                    let l_tail = if pref_laugh[j + 1] > pref_laugh[e_idx] { 4.0 } else { 0.0 };
                    let s_tail = if pref_strong[j + 1] > pref_strong[e_idx] { 2.0 } else { 0.0 };
                    l_tail + s_tail
                } else {
                    0.0
                };

                let gap_after = if j + 1 < n {
                    words[j + 1].start - words[j].end
                } else {
                    9.0
                };
                let talk_on = if gap_after < 0.5 {
                    -5.0
                } else if gap_after < 1.0 {
                    -2.0
                } else if gap_after >= 1.5 {
                    2.0
                } else {
                    0.0
                };
                let action_on = if gap_after >= 1.0
                    && (1..=4).any(|d| game_at(words[j].end + d as f64) >= ACTION_KEEP)
                {
                    -6.0
                } else {
                    0.0
                };

                let cut_end = near_scene_cut(end);
                let scene_bonus = (if cut_start { 2.2 } else { 0.0 }) + (if cut_end { 2.2 } else { 0.0 });
                let custom_bonus = customs * 6.0;

                let raw = base
                    + setup
                    + payoff
                    + settle
                    + fit
                    + dead
                    + thin
                    + reveal
                    + ending_bonus
                    + talk_on
                    + action_on
                    + scene_bonus
                    + custom_bonus
                    + 2.0 * game_at(p)
                    + 2.0 * chat_at(p)
                    + if words[j].text.ends_with('!') || words[j].text.ends_with('?') {
                        1.0
                    } else {
                        0.0
                    };

                if best.as_ref().map(|b| raw > b.raw).unwrap_or(true) {
                    best = Some(Cand {
                        start: round_n(start, 3),
                        end: round_n(end, 3),
                        orig_i: words[i].orig_idx,
                        orig_j: words[j].orig_idx,
                        p,
                        raw,
                        category,
                        peak,
                        kept: k,
                        crowd: -1.0,
                        scene_aligned: cut_start || cut_end,
                        lesson: None,
                    });
                }
            }
        }

        if let Some(mut b) = best {
            let mut max_views = -1.0f64;
            for c in &crowd {
                let overlap = b.end.min(c.end) - b.start.max(c.end - 12.0);
                if overlap >= 6.0 && c.views > max_views {
                    max_views = c.views;
                }
            }
            if max_views >= 0.0 {
                b.crowd = max_views;
                b.raw += (3.0 + 3.0 * (1.0 + max_views).log10()).min(15.0);
            }
            if let Some(traits_map) = lessons_traits {
                // Find filtered indices matching b.orig_i / b.orig_j
                let fi = words.partition_point(|w| w.orig_idx < b.orig_i);
                let fj = words.partition_point(|w| w.orig_idx < b.orig_j);
                let mut cand_traits: Vec<String> = Vec::new();
                if fj < n && pref_laugh[fj + 1] > pref_laugh[fi] { cand_traits.push("laugh".into()); }
                if fj < n && pref_strong[fj + 1] > pref_strong[fi] { cand_traits.push("hype".into()); }
                if fj < n && pref_clip[fj + 1] > pref_clip[fi] { cand_traits.push("clipCue".into()); }
                if b.peak > 1.1 { cand_traits.push("loud".into()); }
                if game_at(p) >= 1.5 { cand_traits.push("action".into()); }
                if chat_at(p) >= 1.0 { cand_traits.push("chat".into()); }
                if max_views >= 0.0 { cand_traits.push("crowd".into()); }
                cand_traits.push(format!("category:{}", b.category));

                let mut bonus = 0.0f64;
                let mut best_trait: Option<(&str, f64)> = None;
                for t in &cand_traits {
                    if let Some(entry) = traits_map.get(t.as_str()) {
                        let n_obs = entry.get("n").and_then(|v| v.as_f64()).unwrap_or(0.0);
                        let lift = entry.get("lift").and_then(|v| v.as_f64()).unwrap_or(0.0);
                        if n_obs >= 2.0 {
                            bonus += 8.0 * lift;
                            if best_trait.map(|(_, bl)| lift.abs() > bl.abs()).unwrap_or(true) {
                                best_trait = Some((t.as_str(), lift));
                            }
                        }
                    }
                }
                b.raw += clamp(bonus, -6.0, 6.0);
                if let Some((bt, bl)) = best_trait {
                    let pct = ((10f64.powf(bl) - 1.0) * 100.0).round() as i64;
                    if pct.abs() >= 15 {
                        let dir = if pct > 0 {
                            format!("{}% more", pct)
                        } else {
                            format!("{}% fewer", -pct)
                        };
                        b.lesson = Some(format!("Your channel: {} get {} views", trait_label(bt), dir));
                    }
                }
            }
            candidates.push(b);
        }
    }

    candidates.sort_by(|a, b| b.raw.total_cmp(&a.raw));

    // Spread-aware selection for long movies (>60m) while strictly keeping top peaks
    let mut selected: Vec<Cand> = Vec::with_capacity(wanted);
    let mut used_acts: HashSet<usize> = HashSet::new();
    let act_len = if duration >= 3600.0 && wanted >= 4 {
        duration / wanted.min(6) as f64
    } else {
        0.0
    };

    let overlaps = |c: &Cand, list: &[Cand]| -> bool {
        list.iter().any(|s| {
            let ov = c.end.min(s.end) - c.start.max(s.start);
            ov > 3.0f64.min((c.end - c.start) * 0.1)
        })
    };

    let top_raw = candidates.first().map(|c| c.raw).unwrap_or(0.0);
    let quality_floor = (top_raw * 0.45).max(8.0);
    if act_len > 0.0 {
        for c in &candidates {
            if selected.len() >= wanted.min(6) {
                break;
            }
            if c.raw < quality_floor {
                continue;
            }
            let act = (c.start / act_len).floor() as usize;
            if !used_acts.contains(&act) && !overlaps(c, &selected) {
                used_acts.insert(act);
                selected.push(c.clone());
            }
        }
    }

    for c in candidates {
        if selected.len() >= wanted {
            break;
        }
        if !overlaps(&c, &selected) {
            selected.push(c);
        }
    }

    // Re-sort selected by score descending
    selected.sort_by(|a, b| b.raw.total_cmp(&a.raw));

    let out: Vec<Json> = selected
        .into_iter()
        .map(|c| {
            let mut o = BTreeMap::new();
            o.insert("start".into(), Json::Num(c.start));
            o.insert("end".into(), Json::Num(c.end));
            o.insert("i".into(), Json::Num(c.orig_i as f64));
            o.insert("j".into(), Json::Num(c.orig_j as f64));
            o.insert("p".into(), Json::Num(round_n(c.p, 3)));
            o.insert("raw".into(), Json::Num(round_n(c.raw, 4)));
            o.insert("category".into(), Json::Str(c.category.to_string()));
            o.insert("peak".into(), Json::Num(round_n(c.peak, 4)));
            o.insert("kept".into(), Json::Num(round_n(c.kept, 3)));
            o.insert("crowd".into(), Json::Num(c.crowd));
            o.insert("sceneAligned".into(), Json::Bool(c.scene_aligned));
            if let Some(lesson) = c.lesson {
                o.insert("lesson".into(), Json::Str(lesson));
            }
            o.insert(
                "score".into(),
                Json::Num(
                    clamp(99.0 * (1.0 - (-c.raw.max(0.0) / 40.0).exp()), 1.0, 99.0).round(),
                ),
            );
            Json::Obj(o)
        })
        .collect();

    Ok(Json::Arr(out))
}
