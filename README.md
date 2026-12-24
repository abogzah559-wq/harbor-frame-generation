<div align="center">
<a name="top"></a>

<img src="docs/media/harbor-mark.svg" width="88" alt="">

# Harbor Frame Generation

**Smooth playback for films, series and anime: RIFE frame generation and GPU upscaling inside Harbor's player, for Windows.**

[Download the latest release](https://github.com/abogzah559-wq/harbor-frame-generation/releases/latest) · [Release notes](docs/RELEASE-NOTES.md)

</div>

---

## Overview

This is a Windows build of [Harbor](docs/HARBOR-UPSTREAM.md), a desktop client for Stremio addons, with **Boost** added to its mpv player. Boost turns a 24 fps film into 48, 60 or more frames per second while it plays, sharpens the picture, and keeps your graphics card inside a limit you choose. Everything runs inside Harbor: no second program, no capture, no overlay.

| | |
|---|---|
| **Frame generation** | RIFE creates the frames in between the real ones, on your GPU (Vulkan, any vendor). |
| **Smooth mode** | Light frame blending to your refresh rate, for weaker GPUs. |
| **Upscaling** | FSR, NIS or CAS with adjustable sharpness. |
| **GPU limit** | You set a limit (80 % by default). Boost reads the real GPU use, the number Task Manager shows, and works up to it. |
| **Head start** | Frames are made up to 2 s ahead of the picture, so a heavy scene is covered by frames already finished. |
| **Scene cuts** | Real cuts switch cleanly instead of morphing. Fast camera moves are still interpolated. |
| **Fast torrents** | A streaming-first engine fetches the moment you skip to first, so seeking resumes in about a second, and pre-loads the next episode of a season pack. |
| **VPN protection** | Torrent traffic can go through a SOCKS5 proxy or an in-app WireGuard tunnel, with a kill switch that never falls back to your normal connection. |
| **Fully Arabic** | Arabic interface, Arabic titles and synopses everywhere, names and stories of episodes too, Arabic or English search, and the Thmanyah font in the interface and the subtitles. |
| **Arabic subtitles** | Arabic subtitles are picked first. When a title has none, the subtitle is translated on the fly: instantly with free Google Translate, then with Gemini when you add a key. |
| **Clean source list** | Sources that won't play (uncached debrid links, torrents with almost no seeders) are hidden, and your debrid key works with any addon. |
| **Updates** | Harbor checks for a new release every 30 minutes, downloads it in the background and installs it when you close Harbor, or right away with **Restart now** in Settings → Advanced. |

## Install

1. Download `Harbor_…_x64-setup.exe` from the [latest release](https://github.com/abogzah559-wq/harbor-frame-generation/releases/latest).
2. The installer is not code-signed. If SmartScreen warns, choose **More info → Run anyway**.
3. Play something and press **✦** on the player bar. The gear next to it opens the Boost settings.

The first time frame generation is switched on, about 60 MB (Python, VapourSynth and one model) is downloaded once. The RIFE engine comes with Harbor, built from its sources by [this workflow](.github/workflows/rife-plugin.yml) with a fix for NVIDIA drivers newer than 565.

## Recommended settings

| Setting | Value | Notes |
|---|---|---|
| Model | **RIFE 4.6** | Fastest with good quality. Heavier models work; Boost lowers the frame rate to stay in your limit. |
| Output | **Auto** | The highest whole multiple of the video's rate that fits your GPU and divides your refresh rate evenly (24 fps on 240 Hz → 120 or 48 fps). |
| Size of new frames | **Same as the video** | The video's own frames always reach the screen untouched. RIFE is about 3× slower at 1440p and 11× slower at 4K: when your card can't make them at that size, Harbor asks whether new frames may be smaller. |
| GPU limit | **80 %** | Leaves room for decoding and rendering. |
| Head start | **1 s** | 2 s covers longer spikes but uses more memory and refills more slowly after a seek. |
| Scene detection | **On** | |

The settings panel shows what Boost is doing at that moment, for example `1080p · 24 → 48 fps · GPU 67% / 80%`.

## How it works

```mermaid
flowchart LR
    A[Stream] --> B[Decoder]
    B --> C[VapourSynth]
    C -->|the video's own frames, untouched| E[mpv renderer<br/>FSR / NIS / CAS]
    C --> S[Scene cuts]
    S --> D[RIFE ncnn-Vulkan]
    D -->|new frames, same size and format| E
    E --> F[Screen]
    G[GPU use] -.-> H[Planner]
    I[Dropped frames] -.-> H
    H -.->|fps| C
```

1. **Calibration.** Once per GPU and model, Boost measures RIFE's speed at 720p and 1080p (a short pause the first time).
2. **Planning.** New frames have the video's own size. For each video Boost picks an output rate that divides the refresh rate, so every frame stays on screen for the same time, and goes down to twice the video's rate if it has to. When even that is too much, the video plays without new frames and Harbor asks what to do.
3. **Scene cuts.** A tiny copy of each frame is compared with the next. A cut is a change that stands out sharply from the frames around it, or a jump in the brightness histogram. A fast pan changes a lot too, but steadily and without moving the histogram, so it is still interpolated.
4. **Paced work.** mpv asks for frames ahead of the one on screen with a deep buffer, so the GPU works at an even pace instead of in bursts.
5. **Steady by design.** Every change reloads the filter, and that is a hitch you would see, so one high reading, a dropped frame or a slow connection never moves the plan. Boost goes one step down only when RIFE misses the needed rate for 8 seconds in a row on a busy GPU (20 seconds otherwise), or when the GPU stays more than 5 points over your limit. GPU use comes from Windows' own counters, on any card.
6. **Up only unseen.** It steps up again only with 15 points of GPU to spare, and only where nobody sees the change: at a new video, or at a pause or seek after 10 steady minutes. Never two changes within 3 minutes.

## Troubleshooting

| Problem | What to do |
|---|---|
| Quality stays low on a strong GPU | Boost settings → **Measure now**. |
| Frame generation runs on the wrong GPU | Pick your card under **Graphics card** in the Boost settings. |
| `lua51.dll was not found` (old builds) | Unzip `mpv-fix-x64.zip` from the release into `%LOCALAPPDATA%\Harbor`. |
| Frame generation is not what you expect | Boost settings → **Open the log file**. `boost-log.txt` says what Boost measured, planned and changed. |
| Something else looks wrong | Settings → Report a bug → **Export player log**, then attach the file to an issue. |

## Build from source

Requires Node 22, pnpm, Rust stable (MSVC) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm run setup:libmpv
pnpm run setup:fonts
pnpm tauri build
```

Release installers are built by the `windows-build` workflow. Running it with a `release_tag` such as `boost-16` publishes a release with [docs/RELEASE-NOTES.md](docs/RELEASE-NOTES.md) as its notes. The `scene-cut-test` workflow runs the scene-cut detector in the same VapourSynth runtime Boost installs, on real video. The `smoke-test` workflow installs a published release on a clean Windows and uses it: playback, sound, subtitles and Boost.

| Part | Where |
|---|---|
| Planner and controller | `src/lib/boost/` |
| Boost settings panel | `src/components/player/boost/` |
| Runtime install, VapourSynth script, calibration, GPU reading | `src-tauri/src/boost.rs` |
| Self-update | `src/lib/selfupdate.ts` |
| Torrent engine (fast engine adapter, cache sweep, stream route) | `src-tauri/src/torrent_engine/` |
| Streaming engine crates ([TorrentPlayer](https://github.com/torrentplayer/torrentplayer), MIT / Apache-2.0) | `src-tauri/engine/` |
| Arabic subtitle and synopsis translation | `src/lib/subtitles/ai-translate.ts` |
| Home banner selection | `src/views/home/hero-mix.ts` |
| Rust core shared with Harbor | `harbor-core/` |

## Credits and license

Built on [Harbor](docs/HARBOR-UPSTREAM.md) (MIT). All credit for Harbor itself goes to its original team, who are no longer working on it. This edition is made and maintained by **3zT**. Frame generation uses [RIFE](https://github.com/hzwer/Practical-RIFE) through [VapourSynth-RIFE-ncnn-Vulkan](https://github.com/styler00dollar/VapourSynth-RIFE-ncnn-Vulkan) and [VapourSynth](https://www.vapoursynth.com/). Upscaling shaders by [agyild](https://gist.github.com/agyild). Released under the [MIT License](LICENSE).

The Thmanyah font in the installer belongs to Thmanyah Publishing and Distribution (© 2026, [font.thmanyah.com](https://font.thmanyah.com)). It is used under Thmanyah's own font license and is not covered by the MIT License of this project, so its files are not in this repository. A build without it uses the system's Arabic font.

Harbor is a player. It hosts, indexes and ships no media and bundles no content addons. Follow the laws where you live.

<p align="right"><a href="#top">↑ Top</a></p>
