# omne-live-screen-share-plugin

A plugin for [omne](https://github.com/nemori-ai) that lets the agent you are talking to see the window you point at.

During a call you pick one or more windows. You go on talking and pointing with the mouse; the agent answers about the thing you point at, and can look back at earlier screens. When you only chat, no picture is sent to the model that works behind the call, so leaving it on costs little.

The repository holds three things:

| Directory | What it is |
| --- | --- |
| `crates/kernel` | The device kernel, in Rust. It decides which screens of a watched window are kept, where the pointer rested, which screens a sentence was said about, and what is shown for that sentence. It reads no clock, file or network. |
| `crates/kernel-wasm` | The same kernel compiled to WebAssembly for the page of the plugin. |
| `crates/eval` | The command line of the benchmark: it replays recorded clips through the kernel, scores the answers and writes the report. |

The plugin package itself (`plugin/`), the benchmark scenes (`eval/`) and the real-call journeys (`journeys/`) are added as they are built. The design is in [`docs/spec.md`](docs/spec.md) and [`docs/benchmark.md`](docs/benchmark.md), what we took from elsewhere is listed in [`docs/sources.md`](docs/sources.md), and the first set of readings is in [`docs/report/`](docs/report/README.md), with [when it is worth turning on](docs/report/when-to-turn-it-on.md) and [the parameters](docs/report/parameters.md) (all in Chinese).

## Status

Early. The kernel is in place: it tells which screens to keep, where the pointer rested, which screens a sentence was said about and what to show for it, with a check that the native and the WebAssembly builds answer the same bytes. The plugin package, the benchmark and the journeys are under construction.

## Build and check

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
node scripts/diff-builds.mjs   # native and WebAssembly answer the same bytes; needs wasm-bindgen-cli 0.2.130
```

The toolchain is pinned in `rust-toolchain.toml`. The lints come from [BeautifulRust](https://github.com/morganlinton/BeautifulRust) (MIT), pinned at commit `b9718436d77e`.

## Licence

Apache-2.0. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
