# ShotFrame

Turn a long stream, a podcast, or any recording into captioned, edited vertical clips (`9:16`) or landscape videos (`16:9`) on your own computer—via the web workspace or the native Windows Desktop App (`ShotFrame.exe`).

Paste a public YouTube, Twitch, Kick, TikTok, Instagram, or Facebook link (VODs, clips/reels, or active YouTube/Twitch live streams) or drop a local video file. ShotFrame transcribes audio locally, detects peak moments, applies edit templates or full multi-track Studio NLE edits, and exports ready-to-post MP4s with optional AI titles and automated scheduling.

## Interface Overview

| Clip Generator | Studio Editor & Live Captions |
| :---: | :---: |
| ![ShotFrame Clip Generator workspace with top navigation, link/drop import, and quick style chips](docs/media/clip-generator.png) | ![ShotFrame Studio Editor multi-track timeline, Program monitor, and Caption Template & Timeline drawer](docs/media/studio-editor.png) |
| **Clip Generator:** Paste a URL or drop a file, pick presets (`Split Screen`, `Dynamic Captions`, `Editorial Narrative`), and extract clips. | **Studio Editor:** Edit timelines on multi-track video/audio/caption tracks (`V1`/`V2`/`C1`/`A1`), tweak live SRT cues, and export MP4s. |

| Posting Calendar | Automations |
| :---: | :---: |
| ![ShotFrame Posting Calendar with platform destination selectors and release queue](docs/media/posting-calendar.png) | ![ShotFrame Automations workflow builder with platform API parameter panels](docs/media/automations.png) |
| **Posting Calendar:** Prepare clips for YouTube, TikTok, Instagram, or Facebook, generate thumbnails, schedule releases, and track upload history. | **Automations:** Watch channels or VODs and configure platform-specific workflow parameters (`YouTube`, `TikTok`, `Instagram`, `Facebook`). |

<p align="center">
  <img src="docs/media/updates-and-app.png" alt="ShotFrame Workspace & Export Settings showing Updates & App live Git updater and desktop launcher" width="760" />
</p>

<p align="center">
  <strong>Settings &rarr; Updates &amp; App:</strong> Check or apply Git updates on the fly, toggle background auto-updates, link your Git workspace, and install Windows shortcuts.
</p>

### Video Demos

Three sample clips rendered by ShotFrame from *Tears of Steel* (CC BY 3.0, credited below), click a preview to watch the full MP4 with sound:

| Skull Ending *(meme edit)* | Meme Reveal *(meme edit)* | Context Hit *(standard)* |
| :---: | :---: | :---: |
| [![Skull Ending example](docs/media/preview-skull-ending.gif)](docs/media/example-skull-ending.mp4) | [![Meme Reveal example](docs/media/preview-meme-reveal.gif)](docs/media/example-meme-reveal.mp4) | [![Context Hit example](docs/media/preview-context-hit.gif)](docs/media/example-context-hit.mp4) |
| Ends on the punchline, then freezes with glow, flames, animated skull, and an 808 hit | Freezes in silence, then hits the reveal with flash tints and boom SFX | Hook title card followed by setup, payoff, and word-level captions |

---

## Core Capabilities

- **Runs locally on your machine.** Speech transcription (`faster-whisper`), clip cutting, and rendering (`ffmpeg`) run locally with zero cloud rendering fees or mandatory API keys.
- **Multi-surface dark/light UI.** Unified top bar switching cleanly between **Clip Generator**, **Studio Editor**, **Posting Calendar**, **Automations**, **Projects**, **Modules**, and **Workspace & Export Settings** (`dark` and `light` themes).
- **17 clip presets + facecam layouts.** Standard styles, word-punch presets, facecam split-screen (`Cam Split`, `Glow Card`), and meme edits (`Meme Reveal`, `Skull Ending`), customizable per clip or across an entire project.
- **Integrated Studio NLE (`Studio Editor`).** Open any project or clip in a built-in multi-track WASM editor with interactive `Caption Template & Timeline` styling, cue editing, `.sfproj` project saving, and direct MP4 export.
- **Automations & Posting Calendar.** Prepare platform-specific workflows (`YouTube`, `TikTok`, `Instagram`, `Facebook`), generate 16:9 YouTube thumbnails automatically, deduplicate uploads, schedule releases, and learn from channel performance.
- **Native Desktop App & Live Git Updater.** Run as a standalone Electron desktop application (`ShotFrame.exe`), link any local Git workspace, and pull updates or rebuild the UI on the fly from **Settings &rarr; Updates & App**.

---

## 1. Prerequisites

Install these tools once and ensure each is available on your `PATH`:

ShotFrame is developed and tested on Windows 11 (macOS and Linux should work cleanly for Node/Python/FFmpeg workflows). No GPU is required; allow ~10 GB free disk space for models, sources, and exports.

| Program | Version | Source |
| --- | --- | --- |
| Node.js | 24 LTS (20.19+) | <https://nodejs.org/> |
| Python | 3.12 (or [uv](https://docs.astral.sh/uv/getting-started/installation/)) | <https://www.python.org/downloads/> |
| FFmpeg & ffprobe | Full build with `libass` subtitle filter | <https://ffmpeg.org/download.html> (`Gyan.FFmpeg` on Windows) |
| Git | Any modern release | <https://git-scm.com/downloads> |

### Windows 11 quick install

```powershell
winget install OpenJS.NodeJS.LTS
winget install Python.Python.3.12
winget install Gyan.FFmpeg
winget install Git.Git
```

Open a fresh PowerShell window afterward and verify `libass` is present:

```powershell
node --version
python --version
ffmpeg -hide_banner -filters | findstr " ass "
```

*(On macOS: `brew install node ffmpeg git uv`; on Ubuntu/Debian: `sudo apt install -y python3 python3-venv ffmpeg git curl` plus Node 24 LTS.)*

---

## 2. Clone and Setup

```powershell
git clone https://github.com/shoptme45/ShotFrame.git
cd ShotFrame
npm ci --cache .cache/npm
npm run setup          # creates .venv and installs faster-whisper + yt-dlp workers
npm run setup:studio   # sets up the Studio Editor WASM engine
npm run setup:faces    # optional: downloads face-tracking model
npm run build          # type-checks and builds web/dist
```

All caches, Whisper models, uploads, and working projects remain self-contained inside the workspace (`work/` and `.cache/`) unless configured otherwise.

---

## 3. Running ShotFrame

### Desktop App (`.exe`) or Supervised Window

```powershell
npm run app              # launches the ShotFrame Electron desktop window
npm run desktop:install  # creates Desktop & Start Menu shortcuts pointing to ShotFrame
npm run desktop:build    # builds ShotFrame.exe, Setup installer, and Portable .exe into dist-desktop/
```

Inside the packaged desktop app (`ShotFrame.exe`), open **Settings &rarr; Updates & App** (or **File &rarr; Link Git Workspace Folder…**) to attach the app to your local ShotFrame Git clone so **Check for Updates** and **Update Now** pull commits and reload automatically.

### Browser / Server Mode

```powershell
npm start                # starts local server on http://localhost:5173
```

---

## 4. Workflow Guide

1. **Clip Generator:** Paste a YouTube, Twitch, Kick, TikTok, Instagram, or Facebook link (or drop an `.mp4`, `.mov`, `.mkv`, `.webm`, or `.m4v` up to 4 GB). Pick quick presets (`Split Screen`, `Dynamic Captions`, `Editorial Narrative`) or expand template/moment controls, then click **Find Moments & Start Clipping**.
2. **Review & Quick Edit / Studio Editor:** Open generated clips to trim on words, edit transcripts, switch templates, or send directly into **Studio Editor** for multi-track timeline edits and live caption cue styling.
3. **Posting Calendar & Automations:** Configure platform destinations (`YouTube`, `TikTok`, `Instagram`, `Facebook`), generate thumbnails, manage scheduled release queues, and connect YouTube OAuth via **Automations** for automatic upload and performance tracking.
4. **Live Updates:** Open **Settings &rarr; Updates & App** to pull new commits from `main`, trigger incremental dependency/UI rebuilds, or enable automatic idle updates.

---

## Templates

| Template | Best For |
| --- | --- |
| Context Hit | Who / what / payoff with a context headline |
| Word Punch | Fast reactions and kinetic captions |
| White Editorial | Headline banner over wide footage |
| Reaction Context | Setup, reaction, result |
| Ranked Moments | Multi-clip countdowns (2–5 clips) |
| Boxed Word | Highlighted IRL moments |
| Yellow Box Reveal | Suspense reveals |
| Facecam Word | Stream calls and reactions |
| Rainbow Hype / Rapid | Challenges, battles, rapid cuts |
| Neon Phrase / Lowercase Rage | Story setups or intense edits |
| Letterbox Raw | Longer story clips |
| Cam Split | Streams with auto-detected facecam split top/bottom + reaction zoom |
| Glow Card | Streams with rounded glowing facecam card over gameplay |
| **Meme Reveal** *(meme edit)* | Freeze in silence before a flash reveal with green/red tints and *ACTION* labels |
| **Skull Ending** *(meme edit)* | Freeze on the punchline with smear glow, flames, skull overlay, and 808 hit |

---

## Optional AI & YouTube Setup

Copy `.env.example` to `.env` and set any optional keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `METADATA_AI`, `YOUTUBE_REGION`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`). Secrets in `.env` and OAuth credentials in `.cache/` stay strictly local and gitignored.

For YouTube uploads:
1. Enable **YouTube Data API v3** in [Google Cloud Console](https://console.cloud.google.com/) and create a **Desktop app** OAuth client JSON under `.cache/`.
2. Open **Automations &rarr; YouTube**, load your credentials, and click **Connect YouTube**.
3. Open **Posting Calendar** to upload drafts, schedule releases, or configure auto-post rules. See [docs/AUTOMATION.md](docs/AUTOMATION.md) for automation scripts and API parameters.

---

## Command Line & Development

```powershell
npm run dev            # Vite dev server + API server with reload
npm run desktop:build  # Build Windows ShotFrame.exe, Setup installer, and Portable executable
npm run lint           # Syntax-check all server, script, test, and Electron JS modules
npm run build          # TypeScript check + Vite production bundle
npm test               # Run Node test suite (tests/*.test.mjs)
npm run clip -- "path\to\video.mp4" --model small.en --count 3
npm run automate -- docs/automation/example-script.json --watch
.venv\Scripts\python -m unittest discover -s workers -p "test_*.py"
```

Repository layout: `electron/` (desktop shell, preload, runtime, splash), `server/` (Express API, pipeline, FFmpeg renderer, live Git updater, Studio bridge), `web/` (React + TypeScript UI), `workers/` (Python transcription and face tracking), `presets/` (edit and caption presets), `assets/` (icons, fonts, SFX), `scripts/` (setup, desktop builder/shortcuts, demos), and `site/` (static landing page). See [docs/EDIT-CONTRACT.md](docs/EDIT-CONTRACT.md) for the edit model contract.

---

## License

MIT License for original project code ([LICENSE](LICENSE)). Third-party fonts, SFX, dependencies, and Studio engine components keep their respective licenses ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)). Example media in `docs/media/` includes short *Tears of Steel* excerpts, (CC) Blender Foundation | [mango.blender.org](https://mango.blender.org), licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
