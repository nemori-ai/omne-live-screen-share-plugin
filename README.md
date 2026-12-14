# omne-live-screen-share-plugin

[![ci](https://github.com/nemori-ai/omne-live-screen-share-plugin/actions/workflows/ci.yml/badge.svg)](https://github.com/nemori-ai/omne-live-screen-share-plugin/actions/workflows/ci.yml)
[![licence](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)

**English** · [简体中文](README.zh-CN.md)

A plugin for [omne](https://github.com/nemori-ai) that lets the agent you are talking to see the window you point at.

You are on a voice call with your agent. You pick a window. You go on talking and pointing with the mouse, and the agent answers about the thing you point at. It can look back at an earlier screen, watch two windows at once, tell you when a build finishes, and ring a button on your screen. When you only chat, no picture is sent, so leaving it on costs little.

<p align="center">
  <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-1"><img src="docs/media/demo-1-ask.gif" width="720" alt="A real call: the person shares a window and asks about a table on it; the agent answers from the screen"></a>
  <br><sub>A real call, sped up twice. Click to play it with sound.</sub>
</p>

## Contents

- [See it: six real calls](#see-it-six-real-calls)
- [How it works](#how-it-works)
- [How well it works](#how-well-it-works)
- [Lean and Full](#lean-and-full)
- [When to turn it on](#when-to-turn-it-on)
- [Install](#install)
- [Build and check](#build-and-check)
- [Repository](#repository)
- [What it does not do yet](#what-it-does-not-do-yet)

## See it: six real calls

Each one is a real call: a real deployment, a real voice model, a real working agent, driven in the desktop client. Nothing is staged: each is one call, recorded from the moment the call starts until it ends. The previews are silent and play at twice the speed. Click one to play the recording at its own speed, with the person's voice and the agent's. All of them are on [one page](https://nemori-ai.github.io/omne-live-screen-share-plugin/).

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-1"><img src="docs/media/demo-1-ask.gif" alt="Ask about a window"></a>
      <br><b>1 · Ask about a window</b>
      <br>You share a window and ask about a table on it. You read nothing aloud.
    </td>
    <td width="50%" valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-2"><img src="docs/media/demo-2-stop.gif" alt="Stop it looking"></a>
      <br><b>2 · Stop it looking</b>
      <br>The window closes. The tab says which window and why. The agent does not answer from the old picture.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-3"><img src="docs/media/demo-3-earlier.gif" alt="Ask about an earlier screen"></a>
      <br><b>3 · Ask about an earlier screen</b>
      <br>You show one screen, move to the next, then ask about the first.
    </td>
    <td valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-4"><img src="docs/media/demo-4-two.gif" alt="Two windows at once"></a>
      <br><b>4 · Two windows at once</b>
      <br>You point at a second window. It is one more, not instead of. You ask about the first.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-5"><img src="docs/media/demo-5-watch.gif" alt="Tell me when it finishes"></a>
      <br><b>5 · “Tell me when it finishes”</b>
      <br>You say it and stop talking. The build ends. Nobody asks. The agent speaks.
    </td>
    <td valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-6"><img src="docs/media/demo-6-point.gif" alt="Ring it on my screen"></a>
      <br><b>6 · “Ring it on my screen”</b>
      <br>You ask which button to press. A ring with its name appears over your own window. The inset is that window with what was drawn over it.
    </td>
  </tr>
</table>

What each call shows, what the agent said, and which part of the plugin does the work: [docs/demos.md](docs/demos.md).

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/how-it-works.en.dark.svg">
  <img alt="One sentence goes through the device kernel and leaves three ways: a line of words to the voice model, zero to three pictures to the working agent, and every kept screen onto a timeline" src="docs/media/how-it-works.en.light.svg">
</picture>

A call has two models. The voice model talks; it is fast and cannot take pictures. The working agent can see and use tools, but it runs only when the voice model hands it something. The plugin is built around that.

- **The device decides first.** Twice a second it takes a frame of the window. A small kernel decides on your machine whether the picture changed, whether this screen is worth keeping, where your pointer rested and which screens belong to the sentence you just said. No model is asked.
- **Words before pictures.** A sentence that one line of words can cover gets no picture.
- **Changes before everything.** If the screen did not change, it is not sent again.
- **Pull before push.** Earlier screens stay on a timeline. The agent fetches one when it needs it.

So the cost follows how many times you ask for something. It does not follow how many frames went by.

The kernel is a pure function written in Rust: the same events give the same output, and it reads no clock, file or network. It is compiled to WebAssembly for the page. CI checks on every commit that the native build and the WebAssembly build answer the same bytes. The benchmark replays recordings through that same kernel, so what is measured is what ships.

Design: [docs/spec.md](docs/spec.md). Method, every round of changes, ablations and the questions it still gets wrong: [the method paper](docs/papers/device-first-screen-context/README.md) (Chinese).

## How well it works

The benchmark has 80 scenes and 470 questions, built on five community environments: a shop and a GitLab from WebArena, spreadsheets from OSWorld, patient records from MedAgentBench, and design reviews from UICrit. Every question is asked across 11 models behind the call (24 model-and-effort runs in total), reported as **pass@1**. The charts are drawn from the readings in [`docs/report/`](docs/report/).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/accuracy-by-tier.en.dark.svg">
  <img alt="pass@1 in easy, middle and hard scenes and in small talk, for the ways of giving the agent the screen" src="docs/media/accuracy-by-tier.en.light.svg">
</picture>

How to read it, on `claude-haiku-5.5`:

- **Seeing the screen takes the agent from 3% to 94% pass@1 on the easy scenes, and from 0% to 55–64% on the hard ones** (up to 73–75% when `haiku-5.5` is asked at `high` / `max` effort without the old 600-token output cap). The benchmark can tell differences of 5 to 10 points apart.
- **Picking the right frame matters.** A whole-window picture with every sentence, with no picking and no ring, is far worse: 77% against 89% over the whole set.
- **Small talk stays cheap.** In the control scenes, which ask nothing about the screen, the agent answers 94% to 99% whatever the setting.
- **Hard scenes separate the presets.** Lean and Full agree; Prime, which also carries the two screens before each sentence, pulls ahead on the hard scenes and stays level in small talk.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/accuracy-by-model.en.dark.svg">
  <img alt="pass@1 of the three presets, across all 11 models behind the call" src="docs/media/accuracy-by-model.en.light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hard-by-model.en.dark.svg">
  <img alt="The hard scenes: pass@1 under each preset, across all 11 models" src="docs/media/hard-by-model.en.light.svg">
</picture>

How to read the model charts: across all 11 models (at `high` effort, `max` for `minimax-m4`, and default `≈ high` for `sonnet-5.5`), **Lean** and **Full** are statistically equivalent on every model (−0.6 points overall, 90% interval −0.9 to −0.4, well within the ±3-point margin). On screen-dependent scenes, **Prime** beats Full by **+3.4 points** overall (90% interval +2.7 to +4.1) and **+8.0 points** on the hard scenes (90% interval +6.4 to +9.6), while staying level in small talk (+0.2 points) and worse on none of the 11 models. Top frontier models (`opus-5.5`, `fable-5.2`, `gpt-6.3-astra`) reach **94–97% pass@1** overall and **85–90%** on the hard scenes.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/effort-by-model.en.dark.svg">
  <img alt="pass@1 by reasoning effort under the Lean preset across all 11 models" src="docs/media/effort-by-model.en.light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/cost-by-model.en.dark.svg">
  <img alt="Cost per 1,000 questions against pass@1 for every model and reasoning effort under the Lean preset" src="docs/media/cost-by-model.en.light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/cost-per-1k.en.dark.svg">
  <img alt="Cost per 1,000 questions comparing Lean and Prime across all models and reasoning efforts" src="docs/media/cost-per-1k.en.light.svg">
</picture>

How to read the effort and cost charts:

- **Cost spans two orders of magnitude — from $0.16 to $29.4 per 1,000 questions.** The cost–accuracy frontier runs through `deepseek-v4.1-flash (high)` ($0.38/1k, 90% Lean / 94% Prime), `claude-haiku-5.5 (max)` ($1.11/1k, 92% Lean / 94% Prime), `gpt-6.2-sol (high)` ($3.95/1k, 93% Lean / 94% Prime), `claude-opus-5.5 (high / xhigh)` ($14.5–$15.8/1k, 95–96% Lean / 97% Prime), and `claude-fable-5.2 (high)` ($29.0/1k, 97%).
- **Turning effort up helps most on smaller models and hard scenes.** `claude-haiku-5.5` jumps +12 points on hard scenes from `high` to `max` (56% → 68% Lean; 73% → 75% Prime) at $1.11/1k; `claude-opus-5.5` gains +3.2 points on hard scenes from `high` to `xhigh` (81% → 84% Lean); `deepseek-v4.1-flash` is best at `high` (at `max` it over-thinks and drops slightly while costing ~5× more).
- **Prime rarely costs more than Lean or Full.** Carrying the two earlier screens avoids tool round-trips, which on most models keeps Prime's cost level with or even below Lean (and removes audible tool pauses in a call).

| Preset | What a sentence gets | Pictures per question | Left behind |
| --- | --- | --- | --- |
| **Lean** (default) | pictures when the screen changed, when the window changed screen, or when the pointer rested; one line of words otherwise | 0.97 | screens from before this sentence are fetched with a tool |
| **Full** | a picture with every sentence | 1.03 | the same |
| **Prime** | a picture with every sentence, and the two screens shown before it | 1.40 | — |

| Preset | pass@1, whole set (11 models) | Hard scenes | What it suits |
| --- | --- | --- | --- |
| Lean | 87% – 97% | 54% – 89% | every model: statistically equivalent to Full on every model tested |
| Full | 88% – 97% | 59% – 89% | — |
| Prime | 92% – 97% | 73% – 90% | where looking back at earlier screens matters, and avoiding tool pauses beats saving a few bytes |

Every model and effort on every question, and the failures sorted: [the report](docs/report/README.md). Why the presets are set as they are, comparison by comparison: [docs/report/presets.md](docs/report/presets.md). The raw readings: [docs/report/readings.md](docs/report/readings.md). How the benchmark is built: [docs/benchmark.md](docs/benchmark.md).

## Lean, Full and Prime

The plugin has one switch, **画面给多少**, a choice of three.

| | Lean (default) | Full | Prime |
| --- | --- | --- | --- |
| A screen that did not change, pointer not resting | One line of words | A picture | A picture |
| The two screens before this sentence | no | no | **yes** |
| Longest side of a picture | 1280 px | 1280 px | 1280 px |
| pass@1 across 11 models | 87–97% | 88–97% | 92–97% |
| Cost, against Full | about the same | — | about the same, often a little less |

Lean and Full answer equally well on every model: they differ in what they send, not in how large it is. That was not true of the first version, which sent a smaller picture for Lean; it answered worse than Full on four of the original seven models, so the size went back to the larger one.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/cost-vs-accuracy.en.dark.svg">
  <img alt="Cost and pass@1 for the ways of giving the agent the screen" src="docs/media/cost-vs-accuracy.en.light.svg">
</picture>

Every parameter was swept before it was fixed, and each sweep had a written prediction first. Two of five predictions were wrong. The record: [docs/report/parameters.md](docs/report/parameters.md). The three presets, decided against rules written before the runs: [docs/report/presets.md](docs/report/presets.md).

## When to turn it on

| The call | Not looking → Lean | Verdict |
| --- | --- | --- |
| You ask what is on the screen | 3% → 95% | On |
| You ask about something to find or compare on it | 0% → 83% | On |
| You compare across screens or read small print | 0% → 53% | On, and say plainly which screen you mean |
| You chat about something else | 94% → 98% | No need. It costs nothing extra either |

The reasoning, number by number: [docs/report/when-to-turn-it-on.md](docs/report/when-to-turn-it-on.md) (Chinese).

## Install

You need a running omne deployment and its desktop client on macOS, the Rust toolchain pinned in `rust-toolchain.toml`, and `wasm-bindgen-cli` 0.2.130.

```sh
node scripts/build-plugin.mjs                     # compiles the kernel to WebAssembly into plugin/
omne asset create plugin:screen-share --dir plugin
omne asset show plugin:screen-share               # wait for "In use: yes"
```

Then, in the desktop client: open a session, press the call button, open the **看屏幕** tab at the side, press **让它看一个窗口** and click a window.

> [!NOTE]
> On an omne build from before 12 December 2026, set `workers` to `1` in the server's distribution config. Older builds refuse an entry with `no-call` when it reaches a worker process that does not hold the call. Newer builds pass it to the one that does.

## Build and check

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
node scripts/diff-builds.mjs            # native and WebAssembly answer the same bytes
node --test tests/plugin/*.test.mjs     # the plugin's page and server side
cargo run --locked -p screen-eval -- scenarios eval/scenarios   # the benchmark's inventory holds
```

Running the benchmark itself needs the community environments and a model key; see [docs/benchmark.md](docs/benchmark.md).

## Repository

| Path | What it is |
| --- | --- |
| `plugin/` | The package omne installs: the page side, the server side, one skill |
| `crates/kernel` | The device kernel. Decides what to keep and what a sentence gets |
| `crates/kernel-wasm` | The same kernel compiled to WebAssembly |
| `crates/eval` | `screen-eval`: records, replays, asks, scores, sweeps and writes the report |
| `eval/` | The 80 scenes and how to start their environments. No images or data files are here |
| `journeys/` | Measures for real calls: alignment and usage |
| `tests/plugin/` | Tests of the page and the server side |
| `docs/` | Design, benchmark, report, method paper, recordings |

## What it does not do yet

- It runs only on macOS, and watches windows, not the whole screen.
- The benchmark has been run with the models listed above, in Chinese and English only.
- There are no readings from real use yet.
- It does not read the text of the screen on the device. It cannot know what you said, only when.
- Ringing a place on your screen and watching a build depend on the voice model delegating to the working agent. This plugin now tells the voice model at call start (`live.before_open`) what the working agent can do with shared windows, and hands per-utterance screen entries quietly (`quiet: true`) for the worker alone instead of pushing `session.thinking.append` right as you finish speaking (which interrupts native delegation). On an omne build from 12 December 2026 onward (multi-worker permission declarations, plugin `live.before_open` extensions, and quiet intake entries), eight real calls of eight delegated natively, all four ring calls drew on the middle of the button, and answers arrive in roughly eight to eighteen seconds.

## Contributing

Issues and pull requests are welcome. A change to the kernel needs a test for the table cell it touches. A change to what the page sends or the server answers is held against the declared contract by `tests/plugin/answers.test.mjs`. A change to a parameter needs a sweep and a written prediction.

## Licence and credits

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

The benchmark stands on WebArena, OSWorld, MedAgentBench, UICrit and Rico. None of their images or data are in this repository; each scene names its source and licence. The design-review window in the recordings shows review scores from UICrit (CC BY 4.0) and a thumbnail of a Rico semantic annotation. The lint configuration is from [BeautifulRust](https://github.com/morganlinton/BeautifulRust) (MIT).
