// ShotFrame UI Sketches 01–04: Braun Broadcast Console, Vignelli Screening Room, Nocturne Grading Suite, Operator Command Deck
window.SHOTFRAME_SKETCHES_1_4 = [
  {
    id: '01',
    name: 'Braun Broadcast Console',
    school: 'Dieter Rams Industrial',
    tags: ['hardware', 'tactile', 'light'],
    pitch: 'Hardware-grade NLE deck inspired by Dieter Rams: matte warm stone aluminum, hairline dividers, monospace timecodes, and one signal-orange action color.',
    palette: ['#e9e6de', '#1c1c1a', '#dedad0', '#e04e18'],
    typography: 'Plus Jakarta Sans + IBM Plex Mono',
    strengths: 'Zero visual noise, unmistakable status hierarchy, feels like a physical broadcast recorder built for long movie sessions.',
    screens: {
      ingest: () => `
        <div class="sk-01">
          <div class="sk-01-top">
            <div class="sk-01-logo"><span class="sk-01-led"></span>SHOTFRAME · CONSOLE 01</div>
            <div class="sk-01-nav">
              <span class="on">01 Ingest</span><span>02 Moments</span><span>03 Cut</span><span>04 Queue</span>
            </div>
            <span style="font-family:var(--font-mono);font-size:10px;color:#5f5d56">RUST CORE READY · 64GB MAX</span>
          </div>
          <div class="sk-01-body">
            <div class="sk-01-bay">
              <span class="sk-01-label">Engine &amp; Memory</span>
              <div class="sk-01-module">
                <div style="display:flex;justify-content:space-between;font-weight:600"><span>shotframe-core</span><span>0.1.0</span></div>
                <div style="font-size:11px;color:#5f5d56;margin-top:4px">Zero-copy local MKV/MP4 mount enabled</div>
                <div class="sk-01-meter"><i style="width:18%"></i></div>
                <div style="font-family:var(--font-mono);font-size:10px;margin-top:4px;color:#5f5d56">EST RAM: 140 MB · STREAMING</div>
              </div>
              <span class="sk-01-label">Scan Mode</span>
              <div class="sk-01-row"><span>Strategy</span><strong>FAST MOVIE</strong></div>
              <div class="sk-01-row"><span>Scene Cuts</span><strong>ENABLED</strong></div>
              <div class="sk-01-row"><span>Output</span><strong>9:16 · CRF 18</strong></div>
            </div>
            <div class="sk-01-stage">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span style="font-family:var(--font-mono);font-size:10px;letter-spacing:0.08em;color:#9d998e">INPUT DECK · DIRECT LOCAL LINK OR URL</span>
                <span style="font-family:var(--font-mono);font-size:10px;color:#e04e18">ZERO-COPY</span>
              </div>
              <div class="sk-01-monitor" style="padding:24px;flex-direction:column;gap:14px">
                <div style="width:100%;max-width:340px;border:1px solid #42403a;padding:12px;background:#1a1917">
                  <div style="font-family:var(--font-mono);font-size:10px;color:#9d998e;margin-bottom:6px">LOCAL MOVIE PATH OR STREAM URL</div>
                  <div style="font-size:12px;color:#f2efe8">D:\\Movies\\Interstellar.2014.2160p.mkv</div>
                </div>
                <div style="display:flex;gap:10px;font-family:var(--font-mono);font-size:10px;color:#b8b4a8">
                  <span style="border:1px solid #3c3a34;padding:4px 8px">2h 49m</span>
                  <span style="border:1px solid #3c3a34;padding:4px 8px">18.4 GB</span>
                  <span style="border:1px solid #3c3a34;padding:4px 8px">MKV · HEVC</span>
                </div>
              </div>
              <button class="sk-01-btn" type="button">Mount Movie &amp; Scan Moments →</button>
            </div>
            <div class="sk-01-bay">
              <span class="sk-01-label">Target Output Preset</span>
              <div class="sk-01-row"><span>Clip Count</span><strong>8 CLIPS</strong></div>
              <div class="sk-01-row"><span>Focus</span><strong>CLIMAX + DRAMA</strong></div>
              <div class="sk-01-row"><span>Captions</span><strong>ANTON · PROGRESSIVE</strong></div>
              <div class="sk-01-row"><span>Audio Master</span><strong>-14 LUFS · 192K</strong></div>
              <div class="sk-01-module" style="margin-top:auto">
                <span class="sk-01-label">Recent Mounts</span>
                <div style="font-size:11px;line-height:1.6">• Dune.Part.Two.mkv (24 GB)<br>• GTA6.Stream.mp4 (4h 12m)</div>
              </div>
            </div>
          </div>
          <div class="sk-01-foot">
            <span>HOST: LOCAL WORKSTATION</span><span>NO CLOUD FEES · ALL ASSETS ON DISK</span>
          </div>
        </div>
      `,
      moments: () => `
        <div class="sk-01">
          <div class="sk-01-top">
            <div class="sk-01-logo"><span class="sk-01-led"></span>INTERSTELLAR (2014) · 02:49:00</div>
            <div class="sk-01-nav">
              <span>01 Ingest</span><span class="on">02 Moments</span><span>03 Cut</span><span>04 Queue</span>
            </div>
            <span style="font-family:var(--font-mono);font-size:10px;color:#e04e18">8 CLIPS · 142 SCENE CUTS</span>
          </div>
          <div class="sk-01-body">
            <div class="sk-01-bay">
              <span class="sk-01-label">Discovered Cue Sheet</span>
              <div class="sk-01-row" style="background:#d6d1c6;padding:7px 6px"><span>01 · Docking Spin</span><strong>97</strong></div>
              <div class="sk-01-row"><span>02 · Miller Wave</span><strong>94</strong></div>
              <div class="sk-01-row"><span>03 · Bookshelf Code</span><strong>91</strong></div>
              <div class="sk-01-row"><span>04 · 23 Years Logs</span><strong>89</strong></div>
              <div class="sk-01-row"><span>05 · Mann Airlock</span><strong>86</strong></div>
              <button class="sk-01-btn" type="button" style="margin-top:auto">Render Kept (5)</button>
            </div>
            <div class="sk-01-stage">
              <div class="sk-01-monitor">
                <div class="sk-01-frame-916">
                  <span style="font-family:var(--font-mono);font-size:9px;color:#b8b4a8">01:42:18 → 01:43:06</span>
                  <span style="font-size:11px;color:#9d998e">[9:16 SAFE CROP · SCENE-CUT SNAPPED]</span>
                  <div class="sk-01-frame-cap">NO TIME FOR CAUTION</div>
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:10px;color:#b8b4a8">
                <span>ACT II · PEAK +32.4s</span><span>PLAYED 46.2s (PAUSES TRIMMED)</span>
              </div>
            </div>
            <div class="sk-01-bay">
              <span class="sk-01-label">Clip Telemetry</span>
              <div class="sk-01-row"><span>Shot Boundary</span><strong>±0.08s EXACT</strong></div>
              <div class="sk-01-row"><span>Loudness Surge</span><strong>+14.2 dB</strong></div>
              <div class="sk-01-row"><span>Format</span><strong>1080×1920</strong></div>
              <div class="sk-01-row"><span>Status</span><strong style="color:#1b6e41">READY</strong></div>
              <div class="sk-01-module" style="margin-top:auto">
                <span class="sk-01-label">Generated Hook</span>
                <div>"Cooper Attempts Impossible Dock"</div>
              </div>
            </div>
          </div>
          <div class="sk-01-foot">
            <span>RUST PICKER: 4.1ms</span><span>LANCZOS + CRF 18 · AAC 192K</span>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-01">
          <div class="sk-01-top">
            <div class="sk-01-logo"><span class="sk-01-led"></span>CUT DECK · 01 DOCKING SPIN</div>
            <div class="sk-01-nav"><span>01 Ingest</span><span>02 Moments</span><span class="on">03 Cut</span><span>04 Queue</span></div>
            <span style="font-family:var(--font-mono);font-size:10px">46.2s / 60.0s MAX</span>
          </div>
          <div class="sk-01-body">
            <div class="sk-01-bay">
              <span class="sk-01-label">Word Cut Script</span>
              <div class="sk-01-module" style="font-size:11px;line-height:1.65">
                <b>01:42:18</b> Cooper, it's not possible.<br>
                <span style="text-decoration:line-through;color:#827e75">[2.1s engine hum cut]</span><br>
                <b>01:42:24</b> <mark style="background:#e04e18;color:#fff;padding:0 3px">No. It's necessary.</mark><br>
                <b>01:42:31</b> Initiate spin.
              </div>
            </div>
            <div class="sk-01-stage">
              <div class="sk-01-monitor">
                <div class="sk-01-frame-916">
                  <span style="font-family:var(--font-mono);font-size:9px;color:#e04e18">FACE TRACK ACTIVE</span>
                  <span style="font-size:13px;font-weight:700">NO. IT'S NECESSARY.</span>
                  <span style="font-family:var(--font-mono);font-size:9px;color:#9d998e">00:06.14</span>
                </div>
              </div>
              <div style="height:26px;background:#262522;border:1px solid #3c3a34;display:flex;align-items:center;padding:0 8px;gap:6px">
                <span style="width:14px;height:14px;background:#e04e18;display:inline-block"></span>
                <div style="flex:1;height:4px;background:#444"><div style="width:42%;height:100%;background:#e04e18"></div></div>
                <span style="font-family:var(--font-mono);font-size:10px">00:19.4 / 00:46.2</span>
              </div>
            </div>
            <div class="sk-01-bay">
              <span class="sk-01-label">Tactile Parameters</span>
              <div class="sk-01-row"><span>Framing</span><strong>FACE FOLLOW</strong></div>
              <div class="sk-01-row"><span>Captions</span><strong>WORD PUNCH</strong></div>
              <div class="sk-01-row"><span>SFX Limiter</span><strong>SOFT KNEE</strong></div>
              <button class="sk-01-btn" type="button" style="margin-top:auto">Apply &amp; Render MP4</button>
            </div>
          </div>
          <div class="sk-01-foot"><span>SPACE: PLAY · I/O: TRIM · X: CUT</span><span>EXACT 30FPS CLOCK</span></div>
        </div>
      `,
      queue: () => `
        <div class="sk-01">
          <div class="sk-01-top">
            <div class="sk-01-logo"><span class="sk-01-led"></span>RELEASE RACK</div>
            <div class="sk-01-nav"><span>01 Ingest</span><span>02 Moments</span><span>03 Cut</span><span class="on">04 Queue</span></div>
            <span style="font-family:var(--font-mono);font-size:10px">YOUTUBE OAUTH: CONNECTED</span>
          </div>
          <div class="sk-01-body" style="grid-template-columns:1fr 280px">
            <div class="sk-01-bay" style="border-right:1px solid #c9c5ba">
              <span class="sk-01-label">Scheduled Output Log</span>
              <div class="sk-01-row"><span>01 · Docking Spin (9:16)</span><span>TODAY 18:00 · PUBLIC</span></div>
              <div class="sk-01-row"><span>02 · Miller Wave (9:16)</span><span>TOMORROW 18:00 · SCHEDULED</span></div>
              <div class="sk-01-row"><span>03 · Bookshelf Code (9:16)</span><span>DEC 03 18:00 · SCHEDULED</span></div>
              <div class="sk-01-row"><span>04 · 10m Movie Recap (16:9)</span><span>DRAFT · THUMB READY</span></div>
            </div>
            <div class="sk-01-bay">
              <span class="sk-01-label">Batch Controls</span>
              <div class="sk-01-module">Deduplication active against local upload ledger. Zero repeat uploads.</div>
              <button class="sk-01-btn" type="button" style="margin-top:auto">Start Upload Batch</button>
            </div>
          </div>
          <div class="sk-01-foot"><span>4 EXPORTS VERIFIED</span><span>QC: PASS (0 BLACK / 0 CLIPPING)</span></div>
        </div>
      `,
    },
  },
  {
    id: '02',
    name: 'Vignelli Screening Room',
    school: 'Swiss Editorial Modernism',
    tags: ['editorial', 'light', 'grid'],
    pitch: 'Archival paper, ink-black typography, strict 1px hairline grids, oversized vermilion folio numbers, and zero rounded pill clutter.',
    palette: ['#f6f4ee', '#111110', '#d5d1c6', '#ff3300'],
    typography: 'Space Grotesk + IBM Plex Mono',
    strengths: 'Readable at a glance even with 12+ movie clips, elevates titles and narrative structure above chrome.',
    screens: {
      ingest: () => `
        <div class="sk-02">
          <header class="sk-02-head">
            <div>
              <div class="sk-02-kicker">SHOTFRAME / WORKSPACE 02</div>
              <h2 class="sk-02-title">New Screening Project</h2>
            </div>
            <nav class="sk-02-menu"><span class="on">Import</span><span>Moments</span><span>Cut</span><span>Publish</span></nav>
          </header>
          <div class="sk-02-grid">
            <aside class="sk-02-rail">
              <div class="sk-02-act"><strong>01</strong><span>Paste URL or Link Local Movie (up to 64 GB, zero copy)</span></div>
              <div class="sk-02-act"><strong>02</strong><span>Rust Core analyzes audio surges &amp; shot cuts</span></div>
              <div class="sk-02-act"><strong>03</strong><span>Export 9:16 Shorts or 16:9 Recaps</span></div>
            </aside>
            <section class="sk-02-main">
              <div style="border:1px solid #111110;padding:18px;background:#fff">
                <div class="sk-02-kicker">SOURCE FILE OR STREAM</div>
                <div style="font-size:18px;font-weight:600;margin-bottom:8px">D:\\Films\\Blade.Runner.2049.mkv</div>
                <div style="font-family:var(--font-mono);font-size:11px;color:#57554e">2h 44m · 22.1 GB · Linked directly without disk duplication</div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid #111110;border-bottom:1px solid #111110">
                <div style="padding:12px;border-right:1px solid #d5d1c6"><div class="sk-02-kicker">FORMAT</div><strong>9:16 Vertical</strong></div>
                <div style="padding:12px;border-right:1px solid #d5d1c6"><div class="sk-02-kicker">MOMENTS</div><strong>8 Auto-Spread</strong></div>
                <div style="padding:12px"><div class="sk-02-kicker">SCAN</div><strong>Rust Fast-Movie</strong></div>
              </div>
              <div style="display:flex;justify-content:flex-end">
                <button type="button" style="background:#ff3300;color:#fff;border:0;padding:12px 24px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em">Analyze Film →</button>
              </div>
            </section>
          </div>
        </div>
      `,
      moments: () => `
        <div class="sk-02">
          <header class="sk-02-head">
            <div><div class="sk-02-kicker">BLADE RUNNER 2049 · 2H 44M</div><h2 class="sk-02-title">Eight Selected Moments</h2></div>
            <nav class="sk-02-menu"><span>Import</span><span class="on">Moments</span><span>Cut</span><span>Publish</span></nav>
          </header>
          <div class="sk-02-grid">
            <aside class="sk-02-rail">
              <div class="sk-02-kicker">ACT INDEX</div>
              <div class="sk-02-act"><strong>ACT I</strong><span>00:00 – 00:54 · 3 clips</span></div>
              <div class="sk-02-act"><strong>ACT II</strong><span>00:54 – 01:55 · 3 clips</span></div>
              <div class="sk-02-act"><strong>ACT III</strong><span>01:55 – 02:44 · 2 clips</span></div>
            </aside>
            <section class="sk-02-main">
              <div class="sk-02-folio-row">
                <span class="sk-02-num">01</span>
                <div class="sk-02-thumb">00:14:22</div>
                <div><strong>Baseline Test Interrogation</strong><div style="font-size:11px;color:#57554e">Scene-cut aligned · Score 96 · 44s played</div></div>
                <span class="sk-02-tag">Open Cut</span>
              </div>
              <div class="sk-02-folio-row">
                <span class="sk-02-num">02</span>
                <div class="sk-02-thumb">01:18:04</div>
                <div><strong>Vegas Casino Hologram Fight</strong><div style="font-size:11px;color:#57554e">Audio climax +16 dB · Score 94 · 52s played</div></div>
                <span class="sk-02-tag">Open Cut</span>
              </div>
              <div class="sk-02-folio-row">
                <span class="sk-02-num">03</span>
                <div class="sk-02-thumb">02:21:40</div>
                <div><strong>Sea Wall Finale Confrontation</strong><div style="font-size:11px;color:#57554e">Dramatic surge · Score 92 · 58s played</div></div>
                <span class="sk-02-tag">Open Cut</span>
              </div>
            </section>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-02">
          <header class="sk-02-head">
            <div><div class="sk-02-kicker">FOLIO 01 / CUT SHEET</div><h2 class="sk-02-title">Baseline Test Interrogation</h2></div>
            <nav class="sk-02-menu"><span>Import</span><span>Moments</span><span class="on">Cut</span><span>Publish</span></nav>
          </header>
          <div class="sk-02-grid" style="grid-template-columns:280px 1fr">
            <div class="sk-02-rail" style="background:#111110;color:#f6f4ee;align-items:center;justify-content:center">
              <div style="width:140px;height:248px;border:1px solid #444;display:flex;flex-direction:column;justify-content:space-between;padding:14px;text-align:center">
                <span style="font-family:var(--font-mono);font-size:10px;color:#ff3300">9:16 EDITORIAL</span>
                <strong style="font-size:15px">CELLS INTERLINKED</strong>
                <span style="font-family:var(--font-mono);font-size:10px;color:#999">00:14:22.40</span>
              </div>
            </div>
            <div class="sk-02-main">
              <div style="font-size:14px;line-height:1.7;border-bottom:1px solid #d5d1c6;padding-bottom:12px">
                "And blood-black nothingness began to spin... <mark style="background:#ff3300;color:#fff;padding:0 4px">Cells interlinked within cells interlinked.</mark> Within one stem."
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-family:var(--font-mono);font-size:11px">
                <div style="border:1px solid #111;padding:10px">CAPTION STYLE: EDITORIAL</div>
                <div style="border:1px solid #111;padding:10px">FRAMING: FACE FOLLOW</div>
              </div>
              <button type="button" style="background:#111110;color:#f6f4ee;border:0;padding:11px 18px;font-weight:700;align-self:flex-start">EXPORT MP4 (CRF 18)</button>
            </div>
          </div>
        </div>
      `,
      queue: () => `
        <div class="sk-02">
          <header class="sk-02-head">
            <div><div class="sk-02-kicker">DISTRIBUTION LEDGER</div><h2 class="sk-02-title">Release Schedule</h2></div>
            <nav class="sk-02-menu"><span>Import</span><span>Moments</span><span>Cut</span><span class="on">Publish</span></nav>
          </header>
          <div class="sk-02-main">
            <div class="sk-02-folio-row"><span class="sk-02-num">01</span><div class="sk-02-thumb">YOUTUBE</div><div><strong>Baseline Test Interrogation</strong><div>Dec 02 · 18:00 +08:00</div></div><span class="sk-02-tag">QUEUED</span></div>
            <div class="sk-02-folio-row"><span class="sk-02-num">02</span><div class="sk-02-thumb">SHORTS</div><div><strong>Vegas Hologram Fight</strong><div>Dec 03 · 18:00 +08:00</div></div><span class="sk-02-tag">DRAFT</span></div>
          </div>
        </div>
      `,
    },
  },
  {
    id: '03',
    name: 'Nocturne Grading Suite',
    school: 'Cinema Darkroom NLE',
    tags: ['cinema', 'dark', 'timeline'],
    pitch: 'DaVinci-inspired true-black cinema workspace: dual source/vertical monitors, collapsible movie bin, and magnetic loudness + scene-cut tracks.',
    palette: ['#08090c', '#12141a', '#f59e0b', '#22d3ee'],
    typography: 'Plus Jakarta Sans + IBM Plex Mono',
    strengths: 'Best for editors & movie clippers who want dual-screen safe-zone verification and a real multi-track timeline.',
    screens: {
      ingest: () => `
        <div class="sk-03">
          <div class="sk-03-bar"><strong>NOCTURNE SUITE · NEW BIN</strong><span style="color:#22d3ee;font-family:var(--font-mono);font-size:10px">RUST ENGINE ONLINE</span></div>
          <div class="sk-03-mid" style="grid-template-columns:1fr">
            <div style="display:grid;place-items:center;padding:28px;background:#050608">
              <div style="width:100%;max-width:540px;border:1px solid #222836;background:#0f1117;padding:22px;border-radius:6px">
                <div style="color:#f59e0b;font-family:var(--font-mono);font-size:10px;margin-bottom:8px">MEDIA BIN IMPORT · ZERO-COPY UP TO 64 GB</div>
                <div style="font-size:18px;font-weight:600;margin-bottom:12px">Drop whole film, VOD, or paste link</div>
                <div style="border:1px dashed #2e364a;padding:16px;font-family:var(--font-mono);font-size:11px;color:#939db4">D:\\Cinema\\Dune.Part.Two.2024.1080p.mkv · 14.8 GB · 2h 46m</div>
                <div style="display:flex;gap:8px;margin-top:14px">
                  <button type="button" style="flex:1;background:#f59e0b;color:#08090c;border:0;padding:10px;font-weight:700;border-radius:4px">Analyze Film &amp; Detect Cuts</button>
                </div>
              </div>
            </div>
          </div>
          <div class="sk-03-tl">
            <div class="sk-03-track">VIDEO BIN: READY <div class="sk-03-clip-seg" style="left:110px;width:240px"></div></div>
            <div class="sk-03-track">AUDIO TRACK: 48KHZ MASTER</div>
          </div>
        </div>
      `,
      moments: () => `
        <div class="sk-03">
          <div class="sk-03-bar">
            <span><strong>DUNE PART TWO.MKV</strong> · 02:46:10</span>
            <span style="font-family:var(--font-mono);font-size:10px;color:#f59e0b">12 CLIPS · 198 SCENE CUTS</span>
          </div>
          <div class="sk-03-mid">
            <div class="sk-03-bin">
              <span style="font-family:var(--font-mono);font-size:10px;color:#7e879c">MOVIE BIN</span>
              <div class="sk-03-bin-item on"><strong>01 · Sandworm Ride</strong><div style="font-size:10px;color:#f59e0b">Score 98 · 01:04:12</div></div>
              <div class="sk-03-bin-item"><strong>02 · Arena Duel</strong><div style="font-size:10px;color:#7e879c">Score 95 · 01:41:08</div></div>
              <div class="sk-03-bin-item"><strong>03 · South Council</strong><div style="font-size:10px;color:#7e879c">Score 91 · 02:11:30</div></div>
            </div>
            <div class="sk-03-monitors">
              <div class="sk-03-scope">
                <span style="font-family:var(--font-mono);font-size:10px;color:#7e879c">SOURCE 16:9 · 01:04:12</span>
                <div style="flex:1;display:grid;place-items:center;color:#9aa3b8;font-size:11px">[Original Widescreen Frame + Face Box]</div>
                <span style="font-family:var(--font-mono);font-size:10px;color:#22d3ee">SHOT CUT @ 01:04:11.92</span>
              </div>
              <div class="sk-03-scope">
                <span style="font-family:var(--font-mono);font-size:10px;color:#f59e0b">PROGRAM 9:16</span>
                <div class="sk-03-safe">SHORTS SAFE ZONE<br><strong style="color:#fff">RIDE THE MAKER</strong></div>
                <span style="font-family:var(--font-mono);font-size:10px;color:#7e879c">48.5s TRIMMED</span>
              </div>
            </div>
            <div class="sk-03-insp">
              <span style="font-family:var(--font-mono);font-size:10px;color:#7e879c">INSPECTOR</span>
              <div style="font-size:11px;display:flex;flex-direction:column;gap:6px">
                <div>Crop: <b>Face Track</b></div>
                <div>Grade: <b>Vivid</b></div>
                <div>Audio: <b>-14 LUFS</b></div>
                <div>Encode: <b>NVENC / CRF 18</b></div>
              </div>
              <button type="button" style="margin-top:auto;background:#f59e0b;color:#08090c;border:0;padding:8px;font-weight:700;border-radius:4px">Queue Render</button>
            </div>
          </div>
          <div class="sk-03-tl">
            <div class="sk-03-track">V1 MOVIE <div class="sk-03-clip-seg" style="left:16%;width:18%"></div><div class="sk-03-clip-seg" style="left:52%;width:22%"></div></div>
            <div class="sk-03-track">A1 LOUD <div class="sk-03-wave-seg" style="left:16%;width:18%"></div><div class="sk-03-wave-seg" style="left:52%;width:22%"></div></div>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-03">
          <div class="sk-03-bar"><span><strong>CUT MODE</strong> · SANDWORM RIDE</span><span style="color:#22d3ee;font-family:var(--font-mono);font-size:10px">WASM + RUST TIMELINE</span></div>
          <div class="sk-03-mid" style="grid-template-columns:1fr 260px">
            <div class="sk-03-monitors">
              <div class="sk-03-scope" style="grid-column:1/-1;height:210px">
                <span style="font-family:var(--font-mono);font-size:10px;color:#f59e0b">9:16 MASTER MONITOR</span>
                <div class="sk-03-safe" style="border-color:#f59e0b;color:#fff"><strong>AS LONG AS I BREATHE</strong></div>
                <span style="font-family:var(--font-mono);font-size:10px">00:22.14 / 00:48.50</span>
              </div>
            </div>
            <div class="sk-03-insp">
              <span style="font-family:var(--font-mono);font-size:10px;color:#7e879c">CAPTIONS &amp; FX</span>
              <div style="font-size:11px">• Word Punch (Anton)<br>• Boom SFX @ 00:18.4<br>• Flash Tint #F59E0B</div>
            </div>
          </div>
          <div class="sk-03-tl">
            <div class="sk-03-track">C1 CAPTIONS <div class="sk-03-clip-seg" style="left:20%;width:60%"></div></div>
            <div class="sk-03-track">S1 SFX / BGM <div class="sk-03-wave-seg" style="left:25%;width:50%"></div></div>
          </div>
        </div>
      `,
      queue: () => `
        <div class="sk-03">
          <div class="sk-03-bar"><strong>EXPORT &amp; PUBLISH BIN</strong><span style="color:#34d399;font-family:var(--font-mono);font-size:10px">3/3 READY</span></div>
          <div style="padding:18px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px">
            <div class="sk-03-bin-item on"><strong>Sandworm Ride</strong><div style="font-size:10px;color:#22d3ee">9:16 · 48.5s · 38 MB</div></div>
            <div class="sk-03-bin-item"><strong>Arena Duel</strong><div style="font-size:10px;color:#22d3ee">9:16 · 54.0s · 44 MB</div></div>
            <div class="sk-03-bin-item"><strong>Full Recap</strong><div style="font-size:10px;color:#f59e0b">16:9 · 10:00 · 312 MB</div></div>
          </div>
          <div class="sk-03-tl"><div class="sk-03-track">EXPORT PIPE: IDLE · ALL QC CHECKS PASSED</div></div>
        </div>
      `,
    },
  },
  {
    id: '04',
    name: 'Operator Command Deck',
    school: 'Brutalist Terminal Batcher',
    tags: ['brutalist', 'keyboard', 'dark'],
    pitch: 'Zero-fluff Bloomberg/terminal power UI built for speed: command palette, live Rust telemetry bar, and keyboard-first clip matrix.',
    palette: ['#050505', '#0b0b0b', '#262626', '#a8ff00'],
    typography: 'IBM Plex Mono',
    strengths: 'Fastest possible workflow for power users batch-clipping multi-hour movies and streams with hotkeys.',
    screens: {
      ingest: () => `
        <div class="sk-04">
          <div class="sk-04-cmd"><span class="sk-04-prompt">SF&gt;</span><span>ingest --local "D:\\Movies\\Heat.1995.4K.mkv" --scan fast --clips 10</span></div>
          <div class="sk-04-telem"><span>ENGINE: <b>RUST 0.1.0</b></span><span>MOUNT: <b>ZERO-COPY</b></span><span>SIZE: <b>38.2 GB</b></span><span>RAM CAP: <b>&lt; 180 MB</b></span></div>
          <div style="padding:16px;display:flex;flex-direction:column;gap:10px">
            <div style="border:1px solid #262626;padding:12px">
              [OK] Probed Heat.1995.4K.mkv (170m 14s, 3840x2160, 23.976fps)<br>
              [OK] Streaming audio RMS + silence pass complete in <b>0.31s</b><br>
              [OK] Keyframe + scene-cut scan detected <b>412 shot boundaries</b><br>
              [RUN] Transcribing 14 hotspot regions (2 whisper workers @ 4 GB free RAM)
            </div>
          </div>
        </div>
      `,
      moments: () => `
        <div class="sk-04">
          <div class="sk-04-cmd"><span class="sk-04-prompt">SF&gt;</span><span>filter --focus climax --sort score | [J/K] move [SPACE] preview [X] keep [E] edit</span></div>
          <div class="sk-04-telem"><span>PROJECT: <b>HEAT.1995.4K.MKV</b></span><span>PICK TIME: <b>6.2ms</b></span><span>KEPT: <b>6 / 10</b></span></div>
          <div>
            <table class="sk-04-table">
              <thead><tr><th>#</th><th>Timecode</th><th>Played</th><th>Score</th><th>Cut Snap</th><th>Title</th><th>State</th></tr></thead>
              <tbody>
                <tr class="sel"><td>01</td><td>01:12:04–01:12:58</td><td>49.2s</td><td><b>98</b></td><td>EXACT</td><td>Diner Coffee Confrontation</td><td><span class="sk-04-badge">READY</span></td></tr>
                <tr><td>02</td><td>01:46:10–01:47:06</td><td>54.0s</td><td><b>96</b></td><td>EXACT</td><td>Downtown Bank Shootout</td><td><span class="sk-04-badge">READY</span></td></tr>
                <tr><td>03</td><td>00:34:18–00:35:02</td><td>41.5s</td><td><b>89</b></td><td>+0.2s</td><td>30 Seconds Flat Rule</td><td><span class="sk-04-badge">READY</span></td></tr>
                <tr><td>04</td><td>02:38:12–02:39:05</td><td>51.1s</td><td><b>87</b></td><td>EXACT</td><td>Runway Finale</td><td>DRAFT</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `,
      editor: () => `
        <div class="sk-04">
          <div class="sk-04-cmd"><span class="sk-04-prompt">EDIT&gt;</span><span>clip #01 Diner Coffee Confrontation · [I] in [O] out [C] cut word [R] render</span></div>
          <div class="sk-04-telem"><span>PLAYED: <b>49.2s</b></span><span>SILENCES REMOVED: <b>4.8s</b></span><span>CAPTION: <b>FOCUS / MONO</b></span></div>
          <div style="padding:14px;display:grid;grid-template-columns:1fr 220px;gap:14px">
            <div style="border:1px solid #262626;padding:12px;line-height:1.8">
              [01:12:04.1] "I'm never going back."<br>
              [01:12:08.4] <span style="color:#ff5555;text-decoration:line-through">[1.9s pause cut]</span><br>
              [01:12:10.3] <span style="color:#a8ff00">"Then don't take down scores."</span><br>
              [01:12:14.0] "I do what I do best."
            </div>
            <div style="border:1px solid #262626;padding:12px">
              CROP_X: 0.48 (FACE)<br>SCALE: LANCZOS<br>CRF: 18 / 8M<br>AUDIO: -14 LUFS<br><br>
              <button type="button" style="background:#a8ff00;color:#050505;border:0;padding:8px;width:100%;font-weight:700">RUN RENDER</button>
            </div>
          </div>
        </div>
      `,
      queue: () => `
        <div class="sk-04">
          <div class="sk-04-cmd"><span class="sk-04-prompt">QUEUE&gt;</span><span>youtube --batch 4 --privacy scheduled --dedupe ledger</span></div>
          <div class="sk-04-telem"><span>OAUTH: <b>CONNECTED</b></span><span>ERRORS: <b>0</b></span></div>
          <div style="padding:14px;line-height:1.8">
            01 Diner Coffee Confrontation -> 2026-12-02 18:00 [OK]<br>
            02 Downtown Bank Shootout -> 2026-12-03 18:00 [OK]<br>
            03 30 Seconds Flat Rule -> 2026-12-04 18:00 [OK]
          </div>
        </div>
      `,
    },
  },
];
