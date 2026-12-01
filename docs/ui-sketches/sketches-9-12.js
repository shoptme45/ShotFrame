// ShotFrame UI Sketches 09–12: Kiosk Dual-Monitor Switcher, Tape & Waveform Console, Folio Magazine Deck, Tactile Node Pipeline
window.SHOTFRAME_SKETCHES_9_12 = [
  {
    id: '09',
    name: 'Kiosk Dual-Monitor Switcher',
    school: 'Broadcast Live-Switcher Deck',
    tags: ['broadcast', 'dark', 'timeline'],
    pitch: 'ATEM-inspired split Preview/Program switcher: original movie widescreen on the left, live 9:16 cropped program on the right, and a scrollable clip strip underneath.',
    palette: ['#0e131a', '#141c26', '#06b6d4', '#f59e0b'],
    typography: 'Plus Jakarta Sans + IBM Plex Mono',
    strengths: 'Instant side-by-side verification of 16:9 movie framing vs 9:16 vertical output before queuing renders.',
    screens: {
      ingest: () => `
        <div class="sk-09">
          <div class="sk-09-top"><strong>SWITCHER 09 · INPUT MOUNT</strong><span style="color:#22d3ee;font-family:var(--font-mono);font-size:10px">RUST CORE · ZERO-COPY</span></div>
          <div class="sk-09-body">
            <div class="sk-09-deck">
              <span style="font-family:var(--font-mono);font-size:10px;color:#7c8ea6">PREVIEW · LOCAL FILE</span>
              <div style="font-size:14px;font-weight:600">D:\\Movies\\Mad.Max.Fury.Road.mkv</div>
              <div style="font-family:var(--font-mono);font-size:10px;color:#93a5bc">2h 00m · 19.2 GB · Mounted directly</div>
            </div>
            <div class="sk-09-deck pgm">
              <span style="font-family:var(--font-mono);font-size:10px;color:#22d3ee">PROGRAM TARGET</span>
              <div>9:16 Shorts · Face Follow · CRF 18 · -14 LUFS</div>
              <button type="button" style="background:#06b6d4;color:#061217;border:0;padding:8px;font-weight:700;border-radius:4px">Analyze &amp; Populate Strip</button>
            </div>
          </div>
          <div class="sk-09-strip"><span class="sk-09-pill on">READY FOR SCAN</span><span class="sk-09-pill">MAX 64 GB</span><span class="sk-09-pill">SCENE CUTS ON</span></div>
        </div>
      `,
      moments: () => `
        <div class="sk-09">
          <div class="sk-09-top"><strong>MAD MAX: FURY ROAD (2H 00M)</strong><span style="color:#22d3ee;font-family:var(--font-mono);font-size:10px">9 CLIPS · 164 SCENE CUTS</span></div>
          <div class="sk-09-body">
            <div class="sk-09-deck">
              <span style="font-family:var(--font-mono);font-size:10px;color:#7c8ea6">PREVIEW · 16:9 SOURCE</span>
              <div style="border:1px solid #2b3a4f;height:130px;display:grid;place-items:center;color:#8fa4bd">[Doof Wagon Chase · 00:41:12]</div>
              <span style="font-family:var(--font-mono);font-size:10px;color:#f59e0b">SHOT CUT @ 00:41:11.8</span>
            </div>
            <div class="sk-09-deck pgm">
              <span style="font-family:var(--font-mono);font-size:10px;color:#22d3ee">PROGRAM · 9:16 CROP</span>
              <div style="border:1px solid #06b6d4;width:84px;height:142px;margin:0 auto;display:grid;place-items:center;text-align:center;font-size:11px;padding:6px"><strong>WHAT A LOVELY DAY</strong></div>
              <span style="font-family:var(--font-mono);font-size:10px;color:#93a5bc">46.8s PLAYED · SCORE 97</span>
            </div>
          </div>
          <div class="sk-09-strip">
            <span class="sk-09-pill on">01 Doof Wagon (97)</span>
            <span class="sk-09-pill">02 Sandstorm (95)</span>
            <span class="sk-09-pill">03 Canyon Trap (92)</span>
            <span class="sk-09-pill">04 Citadel Return (89)</span>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-09">
          <div class="sk-09-top"><strong>CUT DECK · DOOF WAGON CHASE</strong><span style="color:#f59e0b;font-family:var(--font-mono);font-size:10px">46.8s / 60s</span></div>
          <div class="sk-09-body">
            <div class="sk-09-deck">
              <span style="font-family:var(--font-mono);font-size:10px;color:#7c8ea6">TRANSCRIPT CUTS</span>
              <div style="line-height:1.6">"Oh what a day! <mark style="background:#06b6d4;color:#051014;padding:0 3px">What a lovely day!</mark>"<br><span style="color:#7c8ea6">[1.8s engine roar preserved as action]</span></div>
            </div>
            <div class="sk-09-deck pgm">
              <span style="font-family:var(--font-mono);font-size:10px;color:#22d3ee">OUTPUT BUS</span>
              <div>Scale: Lanczos · CRF 18 · -14 LUFS</div>
              <button type="button" style="background:#06b6d4;color:#061217;border:0;padding:8px;font-weight:700;border-radius:4px">Take &amp; Render MP4</button>
            </div>
          </div>
          <div class="sk-09-strip"><span class="sk-09-pill on">FACE FOLLOW</span><span class="sk-09-pill">ANTON CAPTIONS</span><span class="sk-09-pill">SOFT LIMITER</span></div>
        </div>
      `,
      queue: () => `
        <div class="sk-09">
          <div class="sk-09-top"><strong>PLAYOUT QUEUE</strong><span style="color:#34d399;font-family:var(--font-mono);font-size:10px">4 READY</span></div>
          <div class="sk-09-body" style="grid-template-columns:1fr">
            <div class="sk-09-deck pgm">
              <div><strong>01 · Doof Wagon Chase</strong> — Scheduled Dec 02 · 18:00</div>
              <div><strong>02 · Sandstorm Entry</strong> — Scheduled Dec 03 · 18:00</div>
              <div><strong>03 · Canyon Ambush</strong> — Scheduled Dec 04 · 18:00</div>
            </div>
          </div>
          <div class="sk-09-strip"><span class="sk-09-pill on">UPLOAD BATCH</span><span class="sk-09-pill">DEDUPE ACTIVE</span></div>
        </div>
      `,
    },
  },
  {
    id: '10',
    name: 'Tape & Waveform Console',
    school: 'Analog Mastering Studio',
    tags: ['daw', 'dark', 'timeline'],
    pitch: 'Warm mastering-desk aesthetic built around Rust audio dynamics: rolling loudness baseline, quiet-to-loud surge peaks, and silence-cut markers.',
    palette: ['#1c1915', '#14120f', '#f59e0b', '#f3ede2'],
    typography: 'Plus Jakarta Sans + IBM Plex Mono',
    strengths: 'Makes audio climax and dead-air trimming visible at a glance — ideal for podcasts, standup, and dramatic cinema dialogue.',
    screens: {
      ingest: () => `
        <div class="sk-10">
          <div class="sk-10-top"><strong>TAPE CONSOLE 10 · REEL LOAD</strong><span style="font-family:var(--font-mono);font-size:10px;color:#f59e0b">16KHZ STREAMING DSP</span></div>
          <div class="sk-10-wavebox" style="justify-content:center;align-items:center;text-align:center">
            <div style="font-size:15px;font-weight:600">Mount Movie or Long Podcast</div>
            <div style="font-family:var(--font-mono);font-size:11px;color:#b8ad9d">D:\\Movies\\Whiplash.2014.mkv · 1h 47m · 12.6 GB</div>
            <button type="button" style="background:#f59e0b;color:#1c1915;border:0;padding:8px 18px;font-weight:700;border-radius:3px">Scan Audio Surges</button>
          </div>
          <div style="padding:12px 16px;font-family:var(--font-mono);font-size:10.5px;color:#b8ad9d">SINGLE-PASS RUST LOUDNESS + SILENCE DETECTION · CONSTANT RAM</div>
        </div>
      `,
      moments: () => `
        <div class="sk-10">
          <div class="sk-10-top"><strong>WHIPLASH (1H 47M) · DYNAMIC SURGES</strong><span style="font-family:var(--font-mono);font-size:10px;color:#f59e0b">6 CLIMAX PEAKS</span></div>
          <div class="sk-10-wavebox">
            <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:10px;color:#b8ad9d">
              <span>RUST DYNAMIC CLIMAX CURVE (00:00 → 01:47)</span><span>+18.4 dB PEAK</span>
            </div>
            <div class="sk-10-bars">
              ${[22,30,18,65,28,24,84,96,40,22,78,34,19,92,100,45,25,60,88,32].map((h, idx) => `<i class="${h >= 75 ? 'hot' : ''}" style="height:${h}%"></i>`).join('')}
            </div>
            <div style="display:flex;justify-content:space-between;font-size:11px">
              <span><b>01 · Rushing or Dragging</b> (00:28:14 · Score 98)</span>
              <span style="color:#f59e0b">Silence trimmed: 3.4s</span>
            </div>
          </div>
          <div style="padding:10px 16px;display:flex;gap:10px;align-items:center;border-top:1px solid #352f27;font-family:var(--font-mono);font-size:10.5px">
            <span>02 · Chair Throw (95)</span><span>·</span><span>03 · Car Crash Walk-In (93)</span><span>·</span><span>04 · Caravan Solo (99)</span>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-10">
          <div class="sk-10-top"><strong>MASTERING CUT · CARAVAN SOLO</strong><span style="color:#f59e0b;font-family:var(--font-mono);font-size:10px">SOFT-KNEE LIMITER</span></div>
          <div class="sk-10-wavebox">
            <div style="line-height:1.7">"Not quite my tempo." <span style="color:#9a8e7e">[0.8s silence cut]</span> <strong style="color:#f59e0b">"Are you rushing or are you dragging?!"</strong></div>
            <div style="font-family:var(--font-mono);font-size:10.5px;color:#b8ad9d">VOICE: -14 LUFS · SFX LIMITER: 0.88 FS · CAPTIONS: PROGRESSIVE</div>
          </div>
          <div style="padding:12px 16px;display:flex;justify-content:flex-end"><button type="button" style="background:#f59e0b;color:#1c1915;border:0;padding:8px 16px;font-weight:700">Bounce MP4</button></div>
        </div>
      `,
      queue: () => `
        <div class="sk-10">
          <div class="sk-10-top"><strong>MASTER TAPE ARCHIVE</strong><span style="color:#34d399;font-family:var(--font-mono);font-size:10px">QC PASSED</span></div>
          <div class="sk-10-wavebox">
            <div>01 · Caravan Solo (9:16 · 54s · -14.0 LUFS)</div>
            <div>02 · Rushing or Dragging (9:16 · 49s · -14.1 LUFS)</div>
          </div>
          <div style="padding:12px 16px;font-family:var(--font-mono);font-size:10.5px">READY FOR YOUTUBE SCHEDULE</div>
        </div>
      `,
    },
  },
  {
    id: '11',
    name: 'Folio Magazine Deck',
    school: 'Editorial Print Spread',
    tags: ['editorial', 'light', 'calm'],
    pitch: 'Crisp ivory and deep pine editorial cards that foreground the story quote, narrative act, and viewer hook over technical dials.',
    palette: ['#fdfcf9', '#17332a', '#c2410c', '#d6dcd7'],
    typography: 'Instrument Serif + Plus Jakarta Sans',
    strengths: 'Designed for storytellers and movie-recap creators who select clips by quote and dramatic arc.',
    screens: {
      ingest: () => `
        <div class="sk-11">
          <div class="sk-11-head"><h3>ShotFrame Folio</h3><span style="font-family:var(--font-mono);font-size:10px;color:#c2410c">ISSUE 11 · FILM INGEST</span></div>
          <div style="padding:24px 20px;display:flex;flex-direction:column;gap:14px;justify-content:center">
            <div style="border:1px solid #d6dcd7;background:#fff;padding:18px">
              <div style="font-family:var(--font-mono);font-size:10px;color:#c2410c;margin-bottom:6px">DIRECT MOVIE MOUNT</div>
              <strong style="font-size:16px">The.Prestige.2006.1080p.mkv</strong>
              <p style="margin:6px 0 0;font-size:12px;color:#4a6158">2h 10m · 14.2 GB · Zero-copy link ready</p>
            </div>
            <button type="button" style="background:#17332a;color:#fdfcf9;border:0;padding:10px 18px;font-weight:600;align-self:flex-start">Extract Story Moments →</button>
          </div>
        </div>
      `,
      moments: () => `
        <div class="sk-11">
          <div class="sk-11-head"><h3>The Prestige · 6 Quotes</h3><span style="font-family:var(--font-mono);font-size:10px">ACT-BALANCED SPREAD</span></div>
          <div class="sk-11-grid">
            <div class="sk-11-card">
              <span style="font-family:var(--font-mono);font-size:10px;color:#c2410c">ACT I · 00:02:14 · SCORE 96</span>
              <strong>"Are you watching closely?"</strong>
              <span style="font-size:11px;color:#4a6158">Scene-cut aligned · 44s played</span>
            </div>
            <div class="sk-11-card">
              <span style="font-family:var(--font-mono);font-size:10px;color:#c2410c">ACT II · 01:08:40 · SCORE 93</span>
              <strong>"You want to be fooled."</strong>
              <span style="font-size:11px;color:#4a6158">Dramatic surge · 51s played</span>
            </div>
            <div class="sk-11-card">
              <span style="font-family:var(--font-mono);font-size:10px;color:#c2410c">ACT III · 01:58:10 · SCORE 98</span>
              <strong>"Now you're looking for the secret."</strong>
              <span style="font-size:11px;color:#4a6158">Climax peak · 56s played</span>
            </div>
            <div class="sk-11-card">
              <span style="font-family:var(--font-mono);font-size:10px;color:#17332a">SUMMARY · 16:9</span>
              <strong>Build 8m Film Recap</strong>
              <span style="font-size:11px;color:#4a6158">Chapters &amp; hooks ready</span>
            </div>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-11">
          <div class="sk-11-head"><h3>"Are you watching closely?"</h3><span style="font-family:var(--font-mono);font-size:10px;color:#c2410c">EDITORIAL CUT</span></div>
          <div style="padding:18px 20px;display:grid;grid-template-columns:130px 1fr;gap:16px">
            <div style="background:#17332a;color:#fdfcf9;aspect-ratio:9/16;display:grid;place-items:center;padding:10px;text-align:center;font-family:var(--font-serif);font-size:16px">"Every magic trick consists of three parts."</div>
            <div style="display:flex;flex-direction:column;gap:10px">
              <div>Style: <b>Editorial Serif</b> · Crop: <b>Face Follow</b></div>
              <div style="border-top:1px solid #d6dcd7;padding-top:8px">The Pledge, The Turn, The Prestige — pauses trimmed cleanly.</div>
              <button type="button" style="margin-top:auto;background:#c2410c;color:#fff;border:0;padding:9px 16px;font-weight:600;align-self:flex-start">Export Spread MP4</button>
            </div>
          </div>
        </div>
      `,
      queue: () => `
        <div class="sk-11">
          <div class="sk-11-head"><h3>Publication Edition</h3><span style="font-family:var(--font-mono);font-size:10px">3 SCHEDULED</span></div>
          <div class="sk-11-grid" style="grid-template-columns:1fr">
            <div class="sk-11-card"><strong>01 · Are You Watching Closely?</strong><span>Dec 02 · 18:00 · YouTube Shorts</span></div>
            <div class="sk-11-card"><strong>02 · You Want To Be Fooled</strong><span>Dec 03 · 18:00 · YouTube Shorts</span></div>
          </div>
        </div>
      `,
    },
  },
  {
    id: '12',
    name: 'Tactile Node Pipeline',
    school: 'Visual Graph Automator',
    tags: ['dark', 'matrix', 'keyboard'],
    pitch: 'Node-based visual pipeline showing exactly how your whole movie flows through Zero-Copy Mount → Rust Audio/Video DSP → Moment Picker → Render & YouTube.',
    palette: ['#0c1017', '#151d2c', '#6366f1', '#10b981'],
    typography: 'Plus Jakarta Sans + IBM Plex Mono',
    strengths: 'Transparent, debuggable architecture for creators building repeatable movie-clipping and automation recipes.',
    screens: {
      ingest: () => `
        <div class="sk-12">
          <div class="sk-12-top"><strong>PIPELINE GRAPH 12 · LIVE TOPOLOGY</strong><span style="color:#10b981;font-family:var(--font-mono);font-size:10px">ALL NODES LOCAL</span></div>
          <div class="sk-12-canvas">
            <div class="sk-12-node active">
              <div class="sk-12-port"><span>01 SOURCE</span><span>ZERO-COPY</span></div>
              <strong>Movie.4K.mkv (28 GB)</strong>
              <span style="font-size:11px;color:#94a3b8">Direct disk handle</span>
            </div>
            <div class="sk-12-node active">
              <div class="sk-12-port"><span>02 RUST DSP</span><span>&lt;150MB RAM</span></div>
              <strong>Audio + Keyframe Cuts</strong>
              <span style="font-size:11px;color:#94a3b8">shotframe-core.exe</span>
            </div>
            <div class="sk-12-node">
              <div class="sk-12-port"><span>03 WHISPER</span><span>ADAPTIVE</span></div>
              <strong>Hotspot Transcribe</strong>
              <span style="font-size:11px;color:#94a3b8">2 workers · fast scan</span>
            </div>
          </div>
        </div>
      `,
      moments: () => `
        <div class="sk-12">
          <div class="sk-12-top"><strong>PIPELINE GRAPH · 8 NODES ARMED</strong><span style="color:#6366f1;font-family:var(--font-mono);font-size:10px">PICKED IN 5.4ms</span></div>
          <div class="sk-12-canvas">
            <div class="sk-12-node active">
              <div class="sk-12-port"><span>CLIP #01</span><span>98 PTS</span></div>
              <strong>Opening Heist Vault</strong>
              <span style="font-size:11px;color:#10b981">Scene-cut snapped</span>
            </div>
            <div class="sk-12-node active">
              <div class="sk-12-port"><span>CLIP #02</span><span>95 PTS</span></div>
              <strong>Highway Convoy Flip</strong>
              <span style="font-size:11px;color:#10b981">+15 dB surge</span>
            </div>
            <div class="sk-12-node">
              <div class="sk-12-port"><span>CLIP #03</span><span>91 PTS</span></div>
              <strong>Interrogation Twist</strong>
              <span style="font-size:11px;color:#94a3b8">48.2s played</span>
            </div>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-12">
          <div class="sk-12-top"><strong>FILTER GRAPH · CLIP #01</strong><span style="color:#10b981;font-family:var(--font-mono);font-size:10px">CRF 18 · LANCZOS</span></div>
          <div class="sk-12-canvas">
            <div class="sk-12-node active"><div class="sk-12-port"><span>CROP</span><span>9:16</span></div><strong>Face Follow</strong></div>
            <div class="sk-12-node active"><div class="sk-12-port"><span>CAPTIONS</span><span>ASS</span></div><strong>Word Punch</strong></div>
            <div class="sk-12-node active"><div class="sk-12-port"><span>AUDIO</span><span>-14 LUFS</span></div><strong>Rust SFX + Limiter</strong></div>
          </div>
        </div>
      `,
      queue: () => `
        <div class="sk-12">
          <div class="sk-12-top"><strong>AUTOMATION SINK · YOUTUBE</strong><span style="color:#10b981;font-family:var(--font-mono);font-size:10px">CONNECTED</span></div>
          <div class="sk-12-canvas">
            <div class="sk-12-node active"><div class="sk-12-port"><span>LEDGER</span><span>DEDUPE</span></div><strong>0 Repeats</strong></div>
            <div class="sk-12-node active"><div class="sk-12-port"><span>SHORTS</span><span>DAILY</span></div><strong>3 Scheduled</strong></div>
            <div class="sk-12-node"><div class="sk-12-port"><span>RECAP</span><span>16:9</span></div><strong>1 Draft Ready</strong></div>
          </div>
        </div>
      `,
    },
  },
];
