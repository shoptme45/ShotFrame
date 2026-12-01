// ShotFrame UI Sketches 05–08: Auteur Light-Table, Hara Quiet Cut, Modular Session Matrix, Vertical Feed Lab
window.SHOTFRAME_SKETCHES_5_8 = [
  {
    id: '05',
    name: 'Auteur Light-Table',
    school: 'Spatial Storyboard Pinboard',
    tags: ['spatial', 'dark', 'visual'],
    pitch: 'Full-movie filmstrip pinned across the top with Rust hotspot markers; discovered moments drop onto a tactile light-table you arrange freely.',
    palette: ['#181715', '#23211e', '#d4623b', '#5a9367'],
    typography: 'Plus Jakarta Sans + IBM Plex Mono',
    strengths: 'Makes 2–3 hour movies immediately tangible; great for grouping scenes into Countdown Compilations or narrative summaries.',
    screens: {
      ingest: () => `
        <div class="sk-05">
          <div class="sk-05-strip">
            <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:10px;color:#a8a298">
              <span>LIGHT-TABLE · EMPTY FILMSTRIP</span><span>ZERO-COPY MOVIE IMPORT</span>
            </div>
            <div class="sk-05-film">${Array.from({ length: 12 }, () => '<div class="sk-05-cell"></div>').join('')}</div>
          </div>
          <div class="sk-05-board" style="grid-template-columns:1fr;place-items:center;min-height:320px">
            <div class="sk-05-pin featured" style="max-width:440px;width:100%;padding:20px">
              <span class="sk-05-pin-tag">PIN A SOURCE FILM OR STREAM</span>
              <strong style="font-size:16px">Drop a movie MKV/MP4 or paste a stream link</strong>
              <div style="background:#151412;border:1px solid #38342e;padding:10px;font-family:var(--font-mono);font-size:11px;color:#b8b2a6">D:\\Movies\\SpiderVerse.2023.mkv · 19.6 GB</div>
              <div style="display:flex;gap:8px">
                <button type="button" style="flex:1;background:#d4623b;color:#fff;border:0;padding:9px;border-radius:4px;font-weight:600">Pin to Table &amp; Scan</button>
              </div>
            </div>
          </div>
        </div>
      `,
      moments: () => `
        <div class="sk-05">
          <div class="sk-05-strip">
            <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:10px;color:#d4623b">
              <span>SPIDER-VERSE (2023) · 02:20:00 · 6 HOTSPOTS PINNED</span><span>CLICK FILMSTRIP TO SCRUB</span>
            </div>
            <div class="sk-05-film">
              ${[0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0].map((h) => `<div class="sk-05-cell ${h ? 'hot' : ''}"></div>`).join('')}
            </div>
          </div>
          <div class="sk-05-board">
            <div class="sk-05-pin featured">
              <span class="sk-05-pin-tag">ACT I · 00:24:10 · SCORE 97</span>
              <strong>Gwen Drum Intro &amp; Vulture Fight</strong>
              <span style="font-size:11px;color:#b0aaa0">Scene-cut snapped · 47s played</span>
            </div>
            <div class="sk-05-pin">
              <span class="sk-05-pin-tag">ACT II · 01:02:44 · SCORE 94</span>
              <strong>Mumbattan Bridge Collapse</strong>
              <span style="font-size:11px;color:#b0aaa0">Audio surge +15 dB · 53s played</span>
            </div>
            <div class="sk-05-pin">
              <span class="sk-05-pin-tag">ACT II · 01:28:15 · SCORE 92</span>
              <strong>Nueva York Train Chase</strong>
              <span style="font-size:11px;color:#b0aaa0">High action + dialogue · 58s played</span>
            </div>
            <div class="sk-05-pin">
              <span class="sk-05-pin-tag">ACT III · 01:58:02 · SCORE 90</span>
              <strong>Earth-42 Twist Reveal</strong>
              <span style="font-size:11px;color:#b0aaa0">Quiet-to-loud climax · 44s played</span>
            </div>
            <div class="sk-05-pin" style="border-style:dashed;justify-content:center;align-items:center;color:#9b958b">
              <span>+ Scrub filmstrip to pin custom moment</span>
            </div>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-05">
          <div class="sk-05-strip">
            <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:10px"><span>PINNED CARD EDITOR · GWEN DRUM INTRO</span><span>47.0s / 60s</span></div>
            <div class="sk-05-film">${[0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0].map((h) => `<div class="sk-05-cell ${h ? 'hot' : ''}"></div>`).join('')}</div>
          </div>
          <div style="padding:18px;display:grid;grid-template-columns:190px 1fr;gap:16px">
            <div style="background:#111;border:1px solid #38342e;border-radius:8px;aspect-ratio:9/16;display:grid;place-items:center;padding:12px;text-align:center">
              <span style="color:#d4623b;font-weight:700">"LET'S DO THIS ONE LAST TIME"</span>
            </div>
            <div class="sk-05-pin">
              <span class="sk-05-pin-tag">STORYBOARD CUT &amp; STYLE</span>
              <div>Template: <b>Context Hit</b> · Framing: <b>Face Follow</b></div>
              <div style="background:#181715;padding:10px;border-radius:4px;font-size:11px;line-height:1.6">Click any word on the pin to cut dead air or insert a freeze/pop accent.</div>
              <button type="button" style="margin-top:auto;background:#d4623b;color:#fff;border:0;padding:9px;border-radius:4px;font-weight:600">Render Pin MP4</button>
            </div>
          </div>
        </div>
      `,
      queue: () => `
        <div class="sk-05">
          <div class="sk-05-strip"><span style="font-family:var(--font-mono);font-size:10px">STACKED FOR RELEASE · 4 PINS</span></div>
          <div class="sk-05-board">
            <div class="sk-05-pin featured"><span class="sk-05-pin-tag">DEC 02</span><strong>Gwen Drum Intro</strong></div>
            <div class="sk-05-pin"><span class="sk-05-pin-tag">DEC 03</span><strong>Mumbattan Collapse</strong></div>
            <div class="sk-05-pin"><span class="sk-05-pin-tag">COUNTDOWN</span><strong>Top 3 Spider-Verse Scenes</strong></div>
          </div>
        </div>
      `,
    },
  },
  {
    id: '06',
    name: 'Hara Quiet Cut',
    school: 'Kenya Hara Quiet Minimalism',
    tags: ['minimal', 'light', 'calm'],
    pitch: 'Radical reduction with 75% negative space, archival rice-paper canvas, serif headings, and a calm three-beat progression with zero NLE clutter.',
    palette: ['#faf8f3', '#fffefb', '#262522', '#8a6c52'],
    typography: 'Instrument Serif + Plus Jakarta Sans',
    strengths: 'Zero cognitive overload — feels effortless for solo creators who just want great clips without staring at 40 sliders.',
    screens: {
      ingest: () => `
        <div class="sk-06">
          <div class="sk-06-steps"><span class="on">I. Source</span><span>II. Moments</span><span>III. Ready</span></div>
          <div class="sk-06-center">
            <h2>Begin with a film or stream.</h2>
            <div class="sk-06-drop">
              <div style="font-size:13px;margin-bottom:8px">Oppenheimer.2023.2160p.mkv</div>
              <div style="font-size:11px;color:#8a847a">3h 00m · Linked locally in place</div>
            </div>
            <button class="sk-06-cta" type="button">Find Quiet &amp; Loud Moments</button>
          </div>
          <div style="font-size:11px;color:#9c978d">Local Rust analysis · Nothing leaves your computer</div>
        </div>
      `,
      moments: () => `
        <div class="sk-06">
          <div class="sk-06-steps"><span>I. Source</span><span class="on">II. Moments</span><span>III. Ready</span></div>
          <div class="sk-06-center" style="max-width:520px;text-align:left">
            <h2 style="text-align:center">Six moments surfaced.</h2>
            <div style="border-top:1px solid #e4dfd4;padding:12px 0;display:flex;justify-content:space-between">
              <div><strong>Trinity Test Silence &amp; Shockwave</strong><div style="font-size:11px;color:#8a847a">01:54:12 · 52 seconds</div></div>
              <span style="color:#8a6c52;font-size:12px">Refine</span>
            </div>
            <div style="border-top:1px solid #e4dfd4;padding:12px 0;display:flex;justify-content:space-between">
              <div><strong>Strauss Senate Confirmation Twist</strong><div style="font-size:11px;color:#8a847a">02:38:04 · 48 seconds</div></div>
              <span style="color:#8a6c52;font-size:12px">Refine</span>
            </div>
            <div style="border-top:1px solid #e4dfd4;border-bottom:1px solid #e4dfd4;padding:12px 0;display:flex;justify-content:space-between">
              <div><strong>Einstein by the Pond</strong><div style="font-size:11px;color:#8a847a">02:51:18 · 44 seconds</div></div>
              <span style="color:#8a6c52;font-size:12px">Refine</span>
            </div>
            <button class="sk-06-cta" type="button" style="align-self:center">Export All Six</button>
          </div>
          <div style="font-size:11px;color:#9c978d">9:16 Editorial · Natural pauses preserved</div>
        </div>
      `,
      editor: () => `
        <div class="sk-06">
          <div class="sk-06-steps"><span>I. Source</span><span class="on">II. Refine Moment</span><span>III. Ready</span></div>
          <div style="display:flex;gap:28px;align-items:center;max-width:560px">
            <div style="width:140px;height:248px;background:#1f1e1b;color:#faf8f3;display:grid;place-items:center;padding:12px;text-align:center;flex-shrink:0">
              <span style="font-family:var(--font-serif);font-size:18px;font-style:italic">Can you hear the music?</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;font-size:12px">
              <h2 style="font-family:var(--font-serif);font-size:24px;margin:0;font-weight:400">Trinity Test Shockwave</h2>
              <p style="margin:0;color:#6e6a61;line-height:1.6">Silence preserved intentionally before the blast; captions enter softly after the shockwave.</p>
              <button class="sk-06-cta" type="button" style="align-self:flex-start">Save &amp; Render</button>
            </div>
          </div>
          <div style="font-size:11px;color:#9c978d">01:54:12 – 01:55:04</div>
        </div>
      `,
      queue: () => `
        <div class="sk-06">
          <div class="sk-06-steps"><span>I. Source</span><span>II. Moments</span><span class="on">III. Ready</span></div>
          <div class="sk-06-center">
            <h2>All six films are ready.</h2>
            <p style="margin:0;font-size:13px;color:#6e6a61">Saved to your local library, or schedule them quietly to YouTube Shorts.</p>
            <button class="sk-06-cta" type="button">Schedule Daily at 18:00</button>
          </div>
          <div style="font-size:11px;color:#9c978d">Zero duplicate uploads</div>
        </div>
      `,
    },
  },
  {
    id: '07',
    name: 'Modular Session Matrix',
    school: 'DAW Clip-Launcher Grid',
    tags: ['daw', 'dark', 'matrix'],
    pitch: 'Ableton-inspired Session Matrix mapping Movie Acts/Hours (rows) against Moment Categories (columns), docked above a live caption & SFX lane.',
    palette: ['#13161b', '#1c212b', '#34d399', '#fb7185'],
    typography: 'Plus Jakarta Sans + IBM Plex Mono',
    strengths: 'Guarantees balanced coverage across a 3-hour movie or 8-hour stream; instant auditioning of any act/category cell.',
    screens: {
      ingest: () => `
        <div class="sk-07">
          <div class="sk-07-top"><strong>SESSION MATRIX · NEW WORKSPACE</strong><span style="color:#34d399;font-family:var(--font-mono);font-size:10px">RUST DSP READY</span></div>
          <div style="display:grid;place-items:center;padding:24px">
            <div style="border:1px solid #2b3240;background:#1c212b;padding:20px;border-radius:6px;max-width:460px;width:100%">
              <div style="font-family:var(--font-mono);font-size:10px;color:#34d399;margin-bottom:8px">LOAD SESSION SOURCE</div>
              <div style="font-size:15px;font-weight:600;margin-bottom:10px">Everything.Everywhere.All.At.Once.mkv</div>
              <div style="font-size:11px;color:#8c96a8;margin-bottom:14px">2h 19m · Auto-splits into 3 Acts × 4 Signal Lanes</div>
              <button type="button" style="background:#34d399;color:#0b1110;border:0;padding:9px 14px;border-radius:4px;font-weight:700;width:100%">Populate Matrix</button>
            </div>
          </div>
          <div class="sk-07-dock"><div>SESSION BUS</div><div>Waiting for audio &amp; keyframe matrix...</div></div>
        </div>
      `,
      moments: () => `
        <div class="sk-07">
          <div class="sk-07-top"><strong>SESSION MATRIX · EEAAO (2H 19M)</strong><span style="font-family:var(--font-mono);font-size:10px;color:#34d399">8 SLOTS ARMED FOR RENDER</span></div>
          <div class="sk-07-matrix">
            <div></div><div class="sk-07-colh">COMEDY</div><div class="sk-07-colh">CLIMAX / ACTION</div><div class="sk-07-colh">STORY HOOK</div><div class="sk-07-colh">SCENE CUTS</div>
            <div class="sk-07-rowh">ACT I<br>00:00–00:45</div>
            <div class="sk-07-slot live"><b>Auditors Desk</b><span>94 · 44s</span></div>
            <div class="sk-07-slot hot"><b>Fanny Pack Fight</b><span>97 · 52s</span></div>
            <div class="sk-07-slot"><b>Verse Jump Rules</b><span>88 · 49s</span></div>
            <div class="sk-07-slot"><b>62 Cuts</b><span>Auto-snap</span></div>
            <div class="sk-07-rowh">ACT II<br>00:45–01:35</div>
            <div class="sk-07-slot"><b>Raccacoonie</b><span>91 · 41s</span></div>
            <div class="sk-07-slot hot"><b>Bagel Reveal</b><span>96 · 55s</span></div>
            <div class="sk-07-slot live"><b>Hotdog Hands</b><span>89 · 46s</span></div>
            <div class="sk-07-slot"><b>88 Cuts</b><span>Auto-snap</span></div>
          </div>
          <div class="sk-07-dock">
            <div style="border-right:1px solid #262b36;padding-right:10px"><b>ARMED:</b><br>Fanny Pack Fight<br><span style="color:#34d399">Score 97 · 52s</span></div>
            <div style="display:flex;flex-direction:column;justify-content:center;gap:6px">
              <div style="height:18px;background:#1c212b;border:1px solid #34d399;padding:0 8px;display:flex;align-items:center">AUDIO PEAK +13 dB · SOFT LIMITER ON</div>
              <div style="height:18px;background:#1c212b;border:1px solid #2b3240;padding:0 8px;display:flex;align-items:center">CAPTIONS: WORD PUNCH · ACCENT #34D399</div>
            </div>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-07">
          <div class="sk-07-top"><strong>DETAIL VIEW · FANNY PACK FIGHT</strong><span style="color:#fb7185;font-family:var(--font-mono);font-size:10px">SOLO TRACK</span></div>
          <div style="padding:14px;display:grid;grid-template-columns:150px 1fr;gap:14px">
            <div style="background:#0a0c0f;border:1px solid #34d399;border-radius:6px;display:grid;place-items:center;text-align:center;padding:10px"><b>"BE KIND."</b></div>
            <div style="background:#1c212b;border:1px solid #2b3240;border-radius:6px;padding:12px">
              <div style="font-family:var(--font-mono);font-size:10px;color:#34d399;margin-bottom:6px">TIMELINE LANES</div>
              <div>V1: 1080×1920 Lanczos Crop · C1: Anton Captions · A1: -14 LUFS</div>
            </div>
          </div>
          <div class="sk-07-dock"><div>EXPORT TARGET</div><div style="display:flex;align-items:center;justify-content:space-between"><span>MP4 CRF 18 + SRT + THUMB</span><button type="button" style="background:#34d399;color:#08100d;border:0;padding:7px 14px;border-radius:4px;font-weight:700">Render Slot</button></div></div>
        </div>
      `,
      queue: () => `
        <div class="sk-07">
          <div class="sk-07-top"><strong>MASTER EXPORT QUEUE</strong><span>3 SLOTS QUEUED</span></div>
          <div style="padding:14px;display:flex;flex-direction:column;gap:8px">
            <div class="sk-07-slot live"><b>Fanny Pack Fight</b> · Ready for YouTube Shorts (Dec 02)</div>
            <div class="sk-07-slot live"><b>Bagel Reveal</b> · Ready for YouTube Shorts (Dec 03)</div>
          </div>
          <div class="sk-07-dock"><div>STATUS</div><div>Batch ready</div></div>
        </div>
      `,
    },
  },
  {
    id: '08',
    name: 'Vertical Feed Lab',
    school: 'Mobile-Native Creator Deck',
    tags: ['mobile-preview', 'dark', 'social'],
    pitch: 'Built around how Shorts/Reels/TikTok actually look on phones: live swipeable 9:16 phone stack with platform UI occlusion masks.',
    palette: ['#0d0e12', '#161820', '#f2f3f7', '#4f6ef7'],
    typography: 'Plus Jakarta Sans + IBM Plex Mono',
    strengths: 'Guarantees hooks and captions never hide behind TikTok/Shorts like/comment buttons; ultra-fast swipe triage.',
    screens: {
      ingest: () => `
        <div class="sk-08">
          <div class="sk-08-side">
            <strong>FEED LAB</strong>
            <div style="font-size:11px;color:#9398a8">Upload or link a 64 GB movie, stream VOD, or podcast.</div>
            <div style="margin-top:auto;font-family:var(--font-mono);font-size:10px;color:#4f6ef7">RUST CORE: ACTIVE</div>
          </div>
          <div class="sk-08-stage">
            <div style="width:100%;max-width:360px;background:#161820;border:1px solid #292d3b;border-radius:14px;padding:20px;text-align:center">
              <div style="font-size:16px;font-weight:700;margin-bottom:8px">Drop Movie or Paste Link</div>
              <div style="font-size:11px;color:#9398a8;margin-bottom:14px">D:\\Movies\\John.Wick.4.mkv · 2h 49m · Zero-copy</div>
              <button class="sk-08-pill" type="button">Generate Vertical Feed</button>
            </div>
          </div>
          <div class="sk-08-side right">
            <strong>SAFE OVERLAYS</strong>
            <div style="font-size:11px;color:#9398a8">Auto-checks TikTok, Shorts &amp; Reels UI margins before render.</div>
          </div>
        </div>
      `,
      moments: () => `
        <div class="sk-08">
          <div class="sk-08-side">
            <strong>CANDIDATE FEED (8)</strong>
            <div style="background:#1c202c;border:1px solid #4f6ef7;padding:8px;border-radius:6px"><b>01 · Dragon's Breath</b><div style="font-size:10px;color:#9398a8">Score 98 · 48s</div></div>
            <div style="background:#161820;border:1px solid #242836;padding:8px;border-radius:6px"><b>02 · Arc de Triomphe</b><div style="font-size:10px;color:#9398a8">Score 95 · 54s</div></div>
            <div style="background:#161820;border:1px solid #242836;padding:8px;border-radius:6px"><b>03 · Stairs Fight</b><div style="font-size:10px;color:#9398a8">Score 92 · 57s</div></div>
          </div>
          <div class="sk-08-stage">
            <div class="sk-08-phone">
              <div style="font-family:var(--font-mono);font-size:9px;color:#9398a8;text-align:center">YOUTUBE SHORTS OVERLAY ON</div>
              <div style="text-align:center;font-weight:700;font-size:14px">"THOSE WHO SEEK PEACE..."</div>
              <div style="font-size:10px;color:#cfd4e2"><b>@channel</b><br>John Wick 4 Dragon's Breath Scene</div>
              <div class="sk-08-hud-right">
                <div class="sk-08-dot"></div><span>12K</span>
                <div class="sk-08-dot"></div><span>410</span>
                <div class="sk-08-dot"></div><span>Share</span>
              </div>
            </div>
          </div>
          <div class="sk-08-side right">
            <strong>SWIPE TRIAGE</strong>
            <div style="font-size:11px;color:#9398a8">Hook &amp; captions sit clear of all right-side &amp; bottom UI zones.</div>
            <button class="sk-08-pill" type="button" style="margin-top:auto">Keep &amp; Queue</button>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-08">
          <div class="sk-08-side"><strong>SAFE-ZONE TOOLS</strong><div style="font-size:11px;color:#9398a8">Toggle Shorts / TikTok / Reels mask while editing captions.</div></div>
          <div class="sk-08-stage">
            <div class="sk-08-phone" style="border-color:#4f6ef7">
              <div style="background:rgba(79,110,247,0.2);padding:4px 8px;border-radius:4px;font-size:10px;text-align:center">TOP SAFE MARGIN OK</div>
              <div style="text-align:center;font-weight:700;font-size:15px">ONE SHOT.</div>
              <div style="background:rgba(52,211,153,0.18);padding:4px 8px;border-radius:4px;font-size:10px;text-align:center">CAPTION ZONE CLEAR</div>
            </div>
          </div>
          <div class="sk-08-side right"><strong>QUICK TWEAKS</strong><div>Font: Anton<br>Position: Lower Safe<br>Loudness: -14 LUFS</div><button class="sk-08-pill" type="button" style="margin-top:auto">Render MP4</button></div>
        </div>
      `,
      queue: () => `
        <div class="sk-08">
          <div class="sk-08-side"><strong>CALENDAR SLOTS</strong><div>YouTube Shorts<br>TikTok Drafts<br>Instagram Reels</div></div>
          <div class="sk-08-stage">
            <div style="width:100%;max-width:340px;background:#161820;border:1px solid #292d3b;border-radius:10px;padding:16px">
              <strong>3 Clips Queued for Release</strong>
              <div style="font-size:11px;color:#9398a8;margin-top:8px">Dec 02 · Dragon's Breath (Shorts)<br>Dec 03 · Arc de Triomphe (Shorts)</div>
            </div>
          </div>
          <div class="sk-08-side right"><button class="sk-08-pill" type="button" style="margin-top:auto">Publish Batch</button></div>
        </div>
      `,
    },
  },
];
