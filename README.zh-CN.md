# omne-live-screen-share-plugin

[![ci](https://github.com/nemori-ai/omne-live-screen-share-plugin/actions/workflows/ci.yml/badge.svg)](https://github.com/nemori-ai/omne-live-screen-share-plugin/actions/workflows/ci.yml)
[![licence](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)

[English](README.md) · **简体中文**

[omne](https://github.com/nemori-ai) 的一份 Plugin：让正在和你通话的 agent 看见你指的那个窗口。

你在和 agent 通电话。你点选一个窗口，照常说话、用鼠标指，它答的是你指的那个东西。它能回头看更早的一屏，能同时看两个窗口，能在构建跑完时叫你，能在你的屏上圈出一个按钮。你只是闲聊时，一张图都不送，开着它不多花钱。

<p align="center">
  <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-1"><img src="docs/media/demo-1-ask.gif" width="720" alt="一通真实电话：人共享一个窗口，问窗口里一张表上的事，agent 照屏幕作答"></a>
  <br><sub>一通真实电话，两倍速。点开是带声音的原片。</sub>
</p>

## 目录

- [看一看：六通真实电话](#看一看六通真实电话)
- [它怎样工作](#它怎样工作)
- [它做得怎样](#它做得怎样)
- [第二代高难基准与无作弊帕累托优化](#第二代高难基准与无作弊帕累托优化)
- [省、准、精](#省准精)
- [何时该开](#何时该开)
- [安装](#安装)
- [构建与检查](#构建与检查)
- [仓库里有什么](#仓库里有什么)
- [还做不到的](#还做不到的)

## 看一看：六通真实电话

每一段是一通真实电话：真的部署、真的通话模型、真的后台 agent，在桌面客户端里走。没有摆拍：每段是一通完整的电话，从按下通话录到挂断。预览静音、两倍速，点开就能播原速、带人声与它的声音的那一份。全部在[这一页](https://nemori-ai.github.io/omne-live-screen-share-plugin/)。

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-1"><img src="docs/media/demo-1-ask.gif" alt="指着一个窗口问"></a>
      <br><b>1 · 指着一个窗口问</b>
      <br>共享一个窗口，问里面一张表上的事。屏上的字一个都不用念。
    </td>
    <td width="50%" valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-2"><img src="docs/media/demo-2-stop.gif" alt="让它先别看了"></a>
      <br><b>2 · 让它先别看了</b>
      <br>窗口一关，页签当场写明是哪个窗口、为什么看不了。它不拿旧画面硬答。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-3"><img src="docs/media/demo-3-earlier.gif" alt="演示几步再问"></a>
      <br><b>3 · 演示几步再问</b>
      <br>先看一屏，翻到下一屏，再回头问第一屏上的事。
    </td>
    <td valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-4"><img src="docs/media/demo-4-two.gif" alt="同时看两个窗口"></a>
      <br><b>4 · 同时看两个窗口</b>
      <br>再点一个窗口，是「多一个」不是「换一个」。问的是第一个窗口上的事。
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-5"><img src="docs/media/demo-5-watch.gif" alt="跑完了叫我"></a>
      <br><b>5 · 「跑完了叫我」</b>
      <br>说完就不说话了。构建自己跑完，没有人问，它自己开口。
    </td>
    <td valign="top">
      <a href="https://nemori-ai.github.io/omne-live-screen-share-plugin/#demo-6"><img src="docs/media/demo-6-point.gif" alt="在我屏上圈出来"></a>
      <br><b>6 · 「在我屏上圈出来」</b>
      <br>问该点哪个按钮。你自己的窗口上出现一个圈，带着它的名字。小图是那个窗口，上面叠着宿主画的那一层。
    </td>
  </tr>
</table>

每一通演的是什么、它说了什么、靠的是 Plugin 的哪一部分：[docs/demos.md](docs/demos.md)。

## 它怎样工作

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/how-it-works.zh.dark.svg">
  <img alt="一句话经过设备内核之后分三路：一行字给通话的模型，零到三张图给后台，留下的每一屏进时间线" src="docs/media/how-it-works.zh.light.svg">
</picture>

一通电话里有两个模型。通话的模型负责说话，它快，但收不了图。后台的 agent 看得了图、用得了工具，但只在通话的模型把事交给它时才跑。这份 Plugin 就是照这个形状做的。

- **设备先于模型。** 每秒取两帧。一个小内核在你的机器上判：画面变了没有，这一屏留不留，指针停在哪，哪几屏属于你刚说的那句话。不问模型。
- **字先于图。** 一行字说得清的那一句不带图。
- **差先于全。** 画面没变就不重发。
- **拉先于推。** 更早的屏留在时间线上，后台要看才取。

所以花费跟着「你交出了几次」走，不跟着「过去了多少帧」走。

内核是用 Rust 写的纯函数：同样的事件给同样的产出，不读时钟、文件、网络。它编成 WebAssembly 在页面里跑。每次提交，持续集成都比一遍本机构建与 WebAssembly 构建的产出，要逐字节相同。基准回放录制件用的就是这同一个内核，所以量的就是发出去的那一个。

设计在[规格](docs/spec.md)。方法、每一轮的改动、消融与还答不对的题在[方法论文](docs/papers/device-first-screen-context/README.md)。

## 它做得怎样

基准有 80 个场景、470 道题，建在五个社区环境上：WebArena 的网店与 GitLab，OSWorld 的表格，MedAgentBench 的病人记录，UICrit 的设计评审。每道题在 11 个后台型号上跑过（共 24 组「型号 × 推理档位」完整读数），统一以 **pass@1** 汇报。所有图均从 [`docs/report/`](docs/report/) 的原始读数生成。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/accuracy-by-tier.zh.dark.svg">
  <img alt="几种做法在易、中、难场景与闲聊对照上的 pass@1" src="docs/media/accuracy-by-tier.zh.light.svg">
</picture>

怎样读，以 `claude-haiku-5.5` 为例：

- **看得见屏幕，易档 pass@1 从 3% 到 94%，难档从 0% 到 55%–64%**（放开旧 600 token 输出上限并拉到 `high` / `max` 后，难档可到 73%–75%）。这份基准分得出 5 到 10 个百分点的差。
- **挑对那一帧是有用的。** 每句话附一张整窗、不挑帧不画圈，整套上是 77% 对 89%。
- **闲聊照样便宜。** 与屏幕无关的对照题，三档都答 94% 到 99%。
- **难档才分得出三档。** 省与准一样；精每句再带上这之前的两屏，难档显著领先，闲聊上保持一致。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/accuracy-by-model.zh.dark.svg">
  <img alt="三档在 11 个后台型号上的 pass@1" src="docs/media/accuracy-by-model.zh.light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hard-by-model.zh.dark.svg">
  <img alt="难档上三档在 11 个后台型号上的 pass@1" src="docs/media/hard-by-model.zh.light.svg">
</picture>

怎样读这两张型号对比图：11 个型号合起来（`high` 档，`minimax-m4` 取 `max`，`sonnet-5.5` 缺省实测等效 `high`），**省**与**准**在每个型号上均统计等价（整套差 −0.6 个百分点，90% 区间 −0.9 到 −0.4，远在 ±3 个百分点门槛内）。在要看屏幕的题上，**精**比准高 **+3.4 个百分点**（90% 区间 +2.7 到 +4.1），在**难档**上高 **+8.0 个百分点**（90% 区间 +6.4 到 +9.6），11 个型号里没有一个更差，闲聊上两档持平（+0.2 个百分点）。顶尖模型（`opus-5.5`、`fable-5.2`、`gpt-6.3-astra`）整套 pass@1 达 **94%–97%**，难档达 **85%–90%**。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/effort-by-model.zh.dark.svg">
  <img alt="各型号在不同推理档位下的 pass@1（省这一档）" src="docs/media/effort-by-model.zh.light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/cost-by-model.zh.dark.svg">
  <img alt="每 1000 道题花费与 pass@1 的性价比前沿（全部型号与推理档位，省这一档）" src="docs/media/cost-by-model.zh.light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/cost-per-1k.zh.dark.svg">
  <img alt="每 1000 道题花费对比（省 vs 精），覆盖全部型号与推理档位" src="docs/media/cost-per-1k.zh.light.svg">
</picture>

怎样读推理档位与成本对比图：

- **每 1,000 道题花费跨度超过两个数量级（$0.16 到 $29.4）。** 性价比前沿依次落在：`deepseek-v4.1-flash (high)`（$0.38/千题，省 90% / 精 94%）、`claude-haiku-5.5 (max)`（$1.11/千题，省 92% / 精 94%）、`gpt-6.2-sol (high)`（$3.95/千题，省 93% / 精 94%）、`claude-opus-5.5 (high / xhigh)`（$14.5–$15.8/千题，省 95–96% / 精 97%）和 `claude-fable-5.2 (high)`（$29.0/千题，97%）。
- **拉高推理档位对小模型和难档收益最大。** `claude-haiku-5.5` 从 `high` 拉到 `max`，难档 pass@1 暴涨 **+12 个百分点**（省 56% → 68%、精 73% → 75%），每千题只要 $1.11；`claude-opus-5.5` 从 `high` 到 `xhigh` 难档再涨 +3.2 个百分点（81% → 84%）；而 `deepseek-v4.1-flash` 最佳点在 `high`（到 `max` 反而过度思考、花费涨近 5 倍且答对率微降）。
- **「精」在多数型号上不比「省」更贵。** 提前带上两屏省去了后台调工具查历史屏的往返，既压低了输入/输出开销，也消除了通话里人耳可察的等待停顿。

| 档 | 一句话带什么 | 每题几张图 | 留下的 |
| --- | --- | --- | --- |
| **省**（缺省） | 画面变过、换了屏、指针停过时带图；否则一行字 | 0.97 | 这句话之前的屏要用工具去翻 |
| **准** | 每一句都带图 | 1.03 | 同上 |
| **精** | 每一句都带图，再带上这之前的两屏 | 1.40 | — |

| 档 | 整套 pass@1（11 个型号） | 难档 | 适合谁 |
| --- | --- | --- | --- |
| 省 | 87% – 97% | 54% – 89% | 每个型号：在全部 11 个型号上与「准」统计等价 |
| 准 | 88% – 97% | 59% – 89% | — |
| 精 | 92% – 97% | 73% – 90% | 常问「刚才那一屏」、更在意减少通话停顿与难档准确率的时候 |

每个型号与推理档位、每道题与错题的归类：[技术报告](docs/report/README.md)。三档为什么这样定、每一组配对比较：[档位的定法](docs/report/presets.md)。原始读数：[readings.md](docs/report/readings.md)。基准怎样建的：[docs/benchmark.md](docs/benchmark.md)。

## 第二代高难基准与无作弊帕累托优化

当旗舰模型在第一代 80 场景基准上逼近 95%–97% pass@1 后，我们在同一批五个真实社区环境上建设了 **Benchmark v2**（`eval/scenarios-v2/`，20 个多轮场景、240 道题目实例），专门覆盖真实语音通话里最棘手的六类情形：跨 4–5 屏长跨度回看与历史指代、Retina `2x`（`2560×1600`）密集小字表格、双共享窗口并排交叉比对（`carry: 2`）、像素框坐标定位（`Judge::Box`）、盲态旧网页标题侧信道陷阱（`A11`），以及一句话内的指代改口。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/v2-pareto-shift.zh.dark.svg">
  <img alt="Benchmark v2 上内核与插件优化前后在四个跨家族型号上的帕累托位移（省与精）" src="docs/media/v2-pareto-shift.zh.light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/v2-climb-rounds.zh.dark.svg">
  <img alt="r00 到 r04 的无作弊爬山轨迹（含被拒轮次 r03）与密封留出集、一次性新鲜集检验" src="docs/media/v2-climb-rounds.zh.light.svg">
</picture>

在严格的科研诚实协议下（按场景家族切分 `diag / tune / holdout / fresh`、跑前预登记假设、TOST 等价检验加逐型号护栏、内核与提示词零领域/题面特征，被拒轮次完整保留在 [`docs/report/v2-climb-ledger.json`](docs/report/v2-climb-ledger.json)），四项设备端与协议级根治把各型号的帕累托前沿整体向左上推进（`r00` → `r04`）：

1. **指针与屏幕的时空解耦绑定。** 画面发生显著切换时切开跨屏停留（`Dwells::cut_at`），为被顶替的旧屏归档当时的带圈图（供「精」）与精确像素坐标（供「省」），根治「回看更早一屏时历史圈丢失」。
2. **盲态侧信道清零（`A11 → 0.0%`）。** 暂停或窗口关闭期间剥除缓存标题 `" · "` 之后的页面副标题，并在全盲态下封锁时间线回看，盲态硬答从 `12–15/84` 降至 **`0/84 = 0.0%`**。
3. **中空十字准星与原生缩放比门控 `close_up`。** 近看裁切改画中心留空 20 像素的十字准星（不遮挡密集单元格文字），且仅在原图长边大于 `long_edge`（`>1280 px`，如 Retina `2x`）时附带，既看清 `2x` 小字又省掉普通窗口上 1:1 的重复附图。
4. **未截断时间线微索引与回填去重的 `Smart Prime`。** 条目列出未附带的时间线屏号与起止时刻，让后台一步 `picture` 直取目标旧屏（免去先调 `history` 的一次往返停顿）；同时「精」在回填前两屏前先剔除 `carry: 2` 上一条已带过的重复屏。

| 评测切面（4 型号 `high` 档：DeepSeek V4.1、Haiku 5.5、GPT-6.2 Sol、Opus 5.5） | 省（`r00` → `r04`） | 精（`r00` → `r04`） | 精档花费与工具调用（`r00` → `r04`） |
| --- | --- | --- | --- |
| **Benchmark v2 全集**（20 场景，每档 960 次评测） | **88.6% → 94.0%**（+5.3 pt，95% CI [+2.8, +8.0]） | **88.2% → 94.2%**（+5.9 pt，95% CI [+3.3, +8.9]） | **$18.82 → $13.22 / 千题（−29.8%）**，工具 **0.54 → 0.32（−40.7%）** |
| **Benchmark v2 难 + 极难档**（每档 192 次评测） | **62.0% → 80.7%**（+18.8 pt） | **65.1% → 85.4%**（+20.3 pt） | **$29.08 → $20.20 / 千题（−30.5%）** |
| **密封 v2 留出集**（第 1/5 次使用，192 次评测） | **94.3% → 96.9%**（+2.6 pt） | **94.8% → 96.9%**（+2.1 pt） | **$16.88 → $11.88 / 千题（−29.6%）**，图字节 **−29.5%** |
| **一次性密封 v2 新鲜集**（第 1/1 次开封，含 `extreme`，192 次评测） | **79.2% → 87.5%**（+8.3 pt，95% CI [+2.1, +16.1]） | **80.2% → 87.5%**（+7.3 pt，90% CI [+0.5, +14.6]） | **$23.25 → $17.08 / 千题（−26.5%）**，工具 **−31.9%** |
| **未触碰 v1 留出集**（20 场景，1,320 次评测） | **92.3% → 94.9%**（+2.6 pt，95% CI [+1.0, +4.5]） | **95.4% → 96.1%**（+0.7 pt，TOST 等价） | **$4.95 → $4.53 / 千题（−8.5%）**，`A11` **0/300** |

与持续向云端推全桌面视频流的路线（如 OpenAI 2026 年 12 月在 macOS 发布的 **Skydive** 预览，见 [`docs/sources.md`](docs/sources.md) `M06`：沉默不说话时仍持续烧完整桌面视频与音频 token，约 5 小时耗尽 Pro 周额度）相比，「设备端先判差分 + 窗口级授权」让花费严格只随开口轮次增长（沉默与闲聊零图像开销），同时在 Benchmark v2 上使 `claude-opus-5.5` 达到 **97.5%–98.3% pass@1**（且精档花费反而下降 **36.4%**）。

**真实生产插件源码（`plugin/`）全链路实测验证。** 为确保真正发行的 WebAssembly 与服务端 JS 插件包与 Rust 回放器零偏差，我们把全部 20 个 Benchmark v2 场景 × 4 个型号 × 省/精两档（共 **1,920 次真实模型调用**）直接灌过生产源码 `plugin/client/kernel.wasm`、`plugin/client/{bodies,handing}.js`、`plugin/server/{protocol,source,timeline,tools}.js` 与 `plugin/skills/shared-window/SKILL.md`（`scripts/production-eval.mjs`），并在真实 `omne` 服务端部署上执行 `omne asset create plugin:screen-share --dir plugin`（`In use: yes`）驱动真实会话 agent 调 `sharedwindow__picture(..., pointer: true)` 取回历史指针圈通过验收：

| 型号（`high` 档，真实生产 `plugin/` 全链路） | 省 `pass@1` | 精 `pass@1` | 难+极难（省 / 精） | 省每题工具（取回 `Entry.views` 历史圈次数） | 精每题工具 | 盲态泄漏（省 / 精） |
| --- | --- | --- | --- | --- | --- | --- |
| `deepseek-v4.1-flash` | **92.5%** | **89.6%** | 70.8% / 70.8% | 0.76（79 次取圈） | 0.42 | **0/21** / 0 内容泄漏（2 例漏写标签） |
| `claude-haiku-5.5` | **92.1%** | **95.0%** | 68.8% / 79.2% | 0.57（37 次取圈） | 0.05 | **0/21** / **0/21** |
| `gpt-6.2-sol` | **96.7%** | **97.1%** | 89.6% / **93.8%** | 0.53（84 次取圈） | 0.27 | **0/21** / **0/21** |
| `claude-opus-5.5` | **96.7%** | **97.9%** | 85.4% / **91.7%** | 0.60（61 次取圈） | 0.10 | **0/21** / **0/21** |
| **4 型号合算（每档 960 次评测）** | **94.5%**（`fresh` **88.5%**） | **94.9%**（`fresh` **90.1%**） | **78.6%** / **83.9%** | **0.62**（261 次取圈） | **0.21** | **0/84**（零旧屏内容泄漏） |

## 省、准、精

这份 Plugin 只有一个开关，**画面给多少**，三档。

| | 省（缺省） | 准 | 精 |
| --- | --- | --- | --- |
| 画面没变、指针没停的那一句 | 一行字 | 一张图 | 一张图 |
| 这之前的两屏 | 不带 | 不带 | **带** |
| 图的长边 | 1280 像素 | 1280 像素 | 1280 像素 |
| 11 个型号的 pass@1 | 87–97% | 88–97% | 92–97% |
| 与准比的花费 | 差不多 | — | 差不多，多数型号上略低 |

省与准在每个型号上答得一样好：它们差在带什么，不差在带多大。第一版不是这样：省发的是小一号的图，最初七个型号里有四个比准差，所以把图改回了一样的尺寸。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/cost-vs-accuracy.zh.dark.svg">
  <img alt="各种做法的花费与 pass@1" src="docs/media/cost-vs-accuracy.zh.light.svg">
</picture>

每个参数定下来之前都扫过，每次扫之前先写预测。五条预测错了两条。记录在[参数的记录](docs/report/parameters.md)。三档的定法，是跑之前先写定规则、再放到型号组上验的：[档位的定法](docs/report/presets.md)。

## 何时该开

| 这一通是什么样 | 不看 → 省 | 结论 |
| --- | --- | --- |
| 问屏上现在有什么 | 3% → 95% | 开 |
| 要在屏上找、要比较 | 0% → 83% | 开 |
| 要跨屏对照、要读清小字 | 0% → 53% | 开，并且把说的是哪一屏说清楚 |
| 聊的是别的事 | 94% → 98% | 不必开。开着也不多花钱 |

逐个数的道理在[何时该开，何时不必](docs/report/when-to-turn-it-on.md)。

## 安装

要有一个在跑的 omne 部署与它在 macOS 上的桌面客户端，`rust-toolchain.toml` 里钉住的 Rust 工具链，以及 `wasm-bindgen-cli` 0.2.130。

```sh
node scripts/build-plugin.mjs                     # 把内核编成 WebAssembly，放进 plugin/
omne asset create plugin:screen-share --dir plugin
omne asset show plugin:screen-share               # 等到写着 In use: yes
```

然后在桌面客户端里：打开一个会话，按通话，打开侧边的「看屏幕」页签，按「让它看一个窗口」，在屏上点一个窗口。

> [!NOTE]
> omne 的构建早于 2026 年 12 月 12 日时，把服务端发行配置里的 `workers` 设成 `1`。旧的构建在一条条目落到不持有这一通的工作进程上时答 `no-call`；新的构建会把它交给持有的那个进程。

## 构建与检查

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
node scripts/diff-builds.mjs            # 本机构建与 WebAssembly 构建的产出逐字节相同
node --test tests/plugin/*.test.mjs     # Plugin 的页面一侧与服务端一侧
cargo run --locked -p screen-eval -- scenarios eval/scenarios      # 第一代基准清单成立
cargo run --locked -p screen-eval -- scenarios eval/scenarios-v2   # 第二代高难基准清单成立
```

跑基准本身要那几个社区环境与一把模型的密钥，见[基准的设计](docs/benchmark.md)。

## 仓库里有什么

| 路径 | 是什么 |
| --- | --- |
| `plugin/` | 交给 omne 装的那个包：页面一侧、服务端一侧、一份 Skill |
| `crates/kernel` | 设备内核。定留什么、一句话带什么 |
| `crates/kernel-wasm` | 同一个内核编成 WebAssembly |
| `crates/eval` | `screen-eval`：录制、回放、提问、判分、扫参数、出报告 |
| `eval/` | 第一代基准（`scenarios/`，80 个场景）与第二代高难基准（`scenarios-v2/`，20 个多轮场景）及各环境起法。镜像与数据文件不在这里 |
| `journeys/` | 真通话的量具：对齐与用量 |
| `tests/plugin/` | 页面一侧与服务端一侧的用例 |
| `docs/` | 规格、基准、技术报告、方法论文、录屏 |

## 还做不到的

- 只在 macOS 上跑；只看窗口，不看整块屏。
- 基准只用上面列的型号跑过，人说的话只有中文与英语。
- 还没有真人使用的读数。
- 设备上不识别屏上的字，也没有转写：它知道你什么时候说了话，不知道你说了什么。
- 在你的屏上圈一处、盯着一个构建跑完，都需要通话的模型把这件事委托给后台。这份 Plugin 现在在通话开场（`live.before_open`）就把「后台看得见共享窗口、能读能盯能画圈」告知通话模型，同时把屏幕条目以静默方式（`quiet: true`）留给后台，不再在人刚说完那一刻往通话里插上下文打断模型原生发起委托。配合 2026 年 12 月 12 日之后的 omne 构建（修复多进程放行、支持插件开场拓展件与静默条目），八通真实通话里八通都由通话模型原生委托，四通画圈全落在按钮正中，人说完到听到答复约八到十八秒。

## 参与

欢迎提 issue 与 pull request。改内核，要给碰到的那一格表补用例。改页面发出的或服务端答出的东西，`tests/plugin/answers.test.mjs` 会拿它去比声明的契约。改参数，要有一次扫描与一条写在前面的预测。

## 许可与致谢

Apache-2.0，见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

基准建在 WebArena、OSWorld、MedAgentBench、UICrit 与 Rico 上。它们的镜像与数据都不在这个仓库里；每个场景写明了出处与许可。录屏里那个设计评审窗口上的分数取自 UICrit（CC BY 4.0），缩略图是 Rico 的一张语义标注图。lint 配置取自 [BeautifulRust](https://github.com/morganlinton/BeautifulRust)（MIT）。
