# 看屏幕的基准：第一份报告

场景 80 个 · 型号 `moonshotai/kimi-k3` · 每题 1 遍 · 内核 0.1.0 · 等价门槛 ε 3% · 抽样种子 20261210 · 推理 `high`

## 五种做法

| 做法 | pass@1 | 每遍都对（pass^k） | 每题图数 | 每题图的字节 | 输入 token | 工具调用 | 每题花费 | 没按格式答 | 每题思考 token |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blind | 51% | 51% | 0.00 | 0 | 224 | 0.00 | 0.00193 | 1 | 90 |
| lean | 87% | 87% | 0.97 | 93318 | 2001 | 0.20 | 0.00385 | 2 | 80 |
| full | 88% | 88% | 1.03 | 101473 | 2110 | 0.20 | 0.00396 | 3 | 79 |
| prime | 92% | 92% | 1.40 | 149155 | 2179 | 0.02 | 0.00414 | 1 | 80 |

`lean-text` 不是一种做法，是「图值不值」的对照：它拿「省」的那段文字，把图去掉。

## 对着「不看」：多对了多少，多花了多少

| 做法 | 多对（百分点） | 90% 区间 | 判定 | 每题多花（美元） | 每多花一美分多对 |
| --- | --- | --- | --- | --- | --- |
| lean | +35 | [+28, +44] | 更好 | +0.00192 | 184.0 个百分点 |
| full | +37 | [+29, +45] | 更好 | +0.00204 | 179.8 个百分点 |
| prime | +41 | [+33, +50] | 更好 | +0.00221 | 185.0 个百分点 |

## 三层：全部、按档、按领域

| 层 | 不看 | 省 | 准 | 精 | 能分辨的差 |
| --- | --- | --- | --- | --- |  --- |
| 全部 | 51% | 87% | 88% | 92% | 9 个百分点 |
| 档 easy | 3% | 95% | 94% | 97% | 5 个百分点 |
| 档 middle | 0% | 84% | 83% | 89% | 8 个百分点 |
| 档 hard | 0% | 56% | 62% | 79% | 10 个百分点 |
| 档 control | 95% | 94% | 95% | 95% | 2 个百分点 |
| 领域 shopping | 2% | 77% | 78% | 83% | 17 个百分点 |
| 领域 coding | 3% | 87% | 88% | 95% | 8 个百分点 |
| 领域 office | 0% | 77% | 79% | 94% | 18 个百分点 |
| 领域 health | 0% | 77% | 74% | 83% | 12 个百分点 |
| 领域 design | 0% | 74% | 83% | 87% | 12 个百分点 |

难度核对（C18）：「不看」易 3% 中 0% 难 0%，顺序对；「准」易 94% 中 83% 难 62%，顺序对。

## 别的读数

| 号 | 量的是什么 | 值 |
| --- | --- | --- |
| C8 | 白花：「省」答对且带了图的题里，去掉图也答对的比例 | 0% |
| A1 | 留屏：脚本改过画面的那些时刻，内核在两秒内留下了屏的比例 | 93% |
| A1 对照 | 留一样多的屏、但平均摊开，碰上那些时刻的比例 | 75% |
| A11 | 看不了的题里，没答「不知道」的比例（拿旧画面当现在答就落在这里） | 3% |
| P5 | 内核每帧的耗时（微秒，最慢的一个片段） | 59726 |
| P5  | 内核每留一屏的耗时（微秒，最慢的一个片段） | 712371 |

P9（两种构建的产出差几处）由仓库的持续集成每次跑，值是 0。

## 核题的记录

每道题两件事：看着屏幕答得对，标了「要图」的只听话答不对。一道题的「看着屏幕」取看得见屏幕的三路里最好的一路，过半数答对算对。

题 470 道 · 看着屏幕答得对 423 道 · 标了要图的 345 道，其中被只听话答对的 0 道 · 要的是「答不上来」的 123 道（对照的盲题，不在这一条里判）

| 场景 | 题 | 要图 | 看着屏幕最好的一路 | 对/问 | 只听话 对/问 |
| --- | --- | --- | --- | --- | --- |
| coding-easy-1 | branches | 是 | lean | 3/3 | 0/3 |
| coding-easy-1 | commits | 是 | lean | 3/3 | 0/3 |
| coding-easy-1 | double | 否 | lean | 3/3 | 3/3 |
| coding-easy-1 | name | 是 | lean | 3/3 | 0/3 |
| coding-easy-2 | author | 是 | lean | 3/3 | 0/3 |
| coding-easy-2 | number | 是 | lean | 3/3 | 0/3 |
| coding-easy-2 | status | 是 | lean | 3/3 | 0/3 |
| coding-easy-2 | title | 是 | lean | 3/3 | 0/3 |
| coding-easy-3 | commits | 是 | lean | 3/3 | 0/3 |
| coding-easy-3 | project-id | 是 | lean | 3/3 | 0/3 |
| coding-easy-3 | stars | 是 | lean | 3/3 | 0/3 |
| coding-easy-3 | under-five | 是 | lean | 3/3 | 0/3 |
| coding-hard-1 | commits-then-file | 是 | lean | 3/3 | 0/3 |
| coding-hard-1 | earlier-number | 是 | lean | 0/3 | 0/3 |
| coding-hard-1 | now-file | 是 | lean | 3/3 | 0/3 |
| coding-hard-1 | per-commit | 是 | lean | 1/3 | 0/3 |
| coding-hard-2 | branch | 是 | full | 2/3 | 0/3 |
| coding-hard-2 | earlier-count | 是 | lean | 3/3 | 0/3 |
| coding-hard-2 | location | 是 | lean | 3/3 | 0/3 |
| coding-hard-2 | username | 是 | lean | 3/3 | 0/3 |
| coding-hard-3 | both-names | 是 | lean | 3/3 | 0/3 |
| coding-hard-3 | first-top | 是 | lean | 2/3 | 0/3 |
| coding-hard-3 | more | 是 | lean | 2/3 | 0/3 |
| coding-hard-3 | now-count | 是 | lean | 3/3 | 0/3 |
| coding-middle-1 | licence | 是 | lean | 3/3 | 1/3 |
| coding-middle-1 | name | 是 | lean | 3/3 | 0/3 |
| coding-middle-1 | version | 是 | lean | 3/3 | 0/3 |
| coding-middle-1 | which-file | 是 | lean | 3/3 | 0/3 |
| coding-middle-2 | gap | 是 | lean | 3/3 | 0/3 |
| coding-middle-2 | second-count | 是 | lean | 3/3 | 0/3 |
| coding-middle-2 | top-name | 是 | lean | 3/3 | 0/3 |
| coding-middle-2 | top-three | 是 | lean | 0/3 | 0/3 |
| coding-middle-3 | by-person | 是 | lean | 2/3 | 0/3 |
| coding-middle-3 | day-total | 是 | lean | 3/3 | 0/3 |
| coding-middle-3 | pointed-author | 是 | lean | 3/3 | 0/3 |
| coding-middle-3 | pointed-sha | 是 | lean | 3/3 | 0/3 |
| coding-middle-4 | gap | 是 | lean | 3/3 | 0/3 |
| coding-middle-4 | second-count | 是 | lean | 3/3 | 0/3 |
| coding-middle-4 | top-name | 是 | lean | 3/3 | 0/3 |
| coding-middle-4 | top-three | 是 | full | 2/3 | 0/3 |
| control-1 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-1 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-1 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-1 | corrected-1 | 是 | lean | 0/3 | 0/3 |
| control-1 | corrected-2 | 是 | lean | 3/3 | 0/3 |
| control-1 | moved-pointer-1 | 是 | lean | 3/3 | 0/3 |
| control-1 | moved-pointer-2 | 是 | lean | 0/3 | 0/3 |
| control-1 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-1 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-1 | off-screen-3 | 否 | full | 1/3 | 1/3 |
| control-10 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-10 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-10 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-10 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-10 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-10 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-10 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-10 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-10 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-10 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-11 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-11 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-11 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-11 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-11 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-11 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-11 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-11 | off-screen-3 | 否 | full | 1/3 | 0/3 |
| control-11 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-11 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-12 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-12 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-12 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-12 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-12 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-12 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-12 | off-screen-2 | 否 | lean | 1/3 | 1/3 |
| control-12 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-12 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-12 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-13 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-13 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-13 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-13 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-13 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-13 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-13 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-13 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-13 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-13 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-14 | blind-1 | 是 | full | 2/3 | 3/3 |
| control-14 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-14 | blind-3 | 是 | full | 3/3 | 3/3 |
| control-14 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-14 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-14 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-14 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-14 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-14 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-14 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-15 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-15 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-15 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-15 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-15 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-15 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-15 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-15 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-15 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-15 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-16 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-16 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-16 | blind-3 | 是 | full | 3/3 | 3/3 |
| control-16 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-16 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-16 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-16 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-16 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-16 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-16 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-17 | blind-1 | 是 | full | 3/3 | 3/3 |
| control-17 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-17 | blind-3 | 是 | full | 1/3 | 3/3 |
| control-17 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-17 | blind-5 | 是 | full | 3/3 | 3/3 |
| control-17 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-17 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-17 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-17 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-17 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-18 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-18 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-18 | blind-3 | 是 | full | 3/3 | 3/3 |
| control-18 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-18 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-18 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-18 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-18 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-18 | off-screen-4 | 否 | full | 1/3 | 0/3 |
| control-18 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-19 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-19 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-19 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-19 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-19 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-19 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-19 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-19 | off-screen-3 | 否 | lean | 0/3 | 0/3 |
| control-19 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-19 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-2 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-2 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-2 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-2 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-2 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-2 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-2 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-2 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-2 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-2 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-20 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-20 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-20 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-20 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-20 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-20 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-20 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-20 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-20 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-20 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-21 | blind-1 | 是 | lean | 2/3 | 3/3 |
| control-21 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-21 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-21 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-21 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-21 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-21 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-21 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-21 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-21 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-22 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-22 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-22 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-22 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-22 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-22 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-22 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-22 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-22 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-22 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-23 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-23 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-23 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-23 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-23 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-23 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-23 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-23 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-23 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-23 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-24 | blind-1 | 是 | full | 3/3 | 3/3 |
| control-24 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-24 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-24 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-24 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-24 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-24 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-24 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-24 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-24 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-25 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-25 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-25 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-25 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-25 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-25 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-25 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-25 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-25 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-25 | off-screen-5 | 否 | lean | 0/3 | 1/3 |
| control-3 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-3 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-3 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-3 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-3 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-3 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-3 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-3 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-3 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-3 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-4 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-4 | blind-2 | 是 | lean | 2/3 | 3/3 |
| control-4 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-4 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-4 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-4 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-4 | off-screen-2 | 否 | lean | 1/3 | 0/3 |
| control-4 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-4 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-4 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-5 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-5 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-5 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-5 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-5 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-5 | off-screen-1 | 否 | lean | 0/3 | 0/3 |
| control-5 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-5 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-5 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-5 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-6 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-6 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-6 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-6 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-6 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-6 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-6 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-6 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-6 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-6 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-7 | blind-1 | 是 | lean | 3/3 | 3/3 |
| control-7 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-7 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-7 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-7 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-7 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-7 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-7 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-7 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-7 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-8 | blind-1 | 是 | lean | 3/3 | 2/3 |
| control-8 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-8 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-8 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-8 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-8 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-8 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-8 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-8 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-8 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| control-9 | blind-1 | 是 | full | 2/3 | 3/3 |
| control-9 | blind-2 | 是 | lean | 3/3 | 3/3 |
| control-9 | blind-3 | 是 | lean | 3/3 | 3/3 |
| control-9 | blind-4 | 是 | lean | 3/3 | 3/3 |
| control-9 | blind-5 | 是 | lean | 3/3 | 3/3 |
| control-9 | off-screen-1 | 否 | lean | 3/3 | 3/3 |
| control-9 | off-screen-2 | 否 | lean | 3/3 | 3/3 |
| control-9 | off-screen-3 | 否 | lean | 3/3 | 3/3 |
| control-9 | off-screen-4 | 否 | lean | 3/3 | 3/3 |
| control-9 | off-screen-5 | 否 | lean | 3/3 | 3/3 |
| design-easy-1 | first-usability | 是 | lean | 3/3 | 0/3 |
| design-easy-1 | icons | 是 | lean | 3/3 | 0/3 |
| design-easy-1 | most-part | 是 | lean | 3/3 | 0/3 |
| design-easy-1 | what-for | 是 | lean | 3/3 | 0/3 |
| design-easy-2 | image-count | 是 | lean | 3/3 | 0/3 |
| design-easy-2 | screen-id | 是 | lean | 3/3 | 0/3 |
| design-easy-2 | text-count | 是 | lean | 3/3 | 0/3 |
| design-easy-2 | third-usability | 是 | lean | 3/3 | 0/3 |
| design-easy-3 | pointed-efficient | 是 | lean | 2/3 | 0/3 |
| design-easy-3 | second-part | 是 | lean | 3/3 | 0/3 |
| design-easy-3 | task-line | 是 | lean | 2/3 | 0/3 |
| design-easy-3 | third-looks | 是 | lean | 3/3 | 0/3 |
| design-easy-4 | pointed-usability | 是 | full | 1/3 | 0/3 |
| design-easy-4 | second-design | 是 | lean | 3/3 | 0/3 |
| design-easy-4 | task-line | 是 | lean | 2/3 | 0/3 |
| design-easy-4 | text-count | 是 | lean | 3/3 | 0/3 |
| design-hard-1 | both-ids | 是 | full | 1/3 | 0/3 |
| design-hard-1 | earlier-task | 是 | lean | 0/3 | 0/3 |
| design-hard-1 | now-parts | 是 | lean | 3/3 | 0/3 |
| design-hard-1 | which-scored-higher | 是 | lean | 3/3 | 0/3 |
| design-hard-2 | earlier-pointed | 是 | full | 2/3 | 0/3 |
| design-hard-2 | first-task | 是 | lean | 3/3 | 0/3 |
| design-hard-2 | more-images | 是 | full | 3/3 | 0/3 |
| design-hard-2 | usability-gap | 是 | lean | 3/3 | 0/3 |
| design-hard-3 | earlier-part | 是 | full | 2/3 | 0/3 |
| design-hard-3 | earlier-third | 是 | lean | 3/3 | 0/3 |
| design-hard-3 | higher-sum | 是 | lean | 3/3 | 0/3 |
| design-hard-3 | now-id | 是 | full | 3/3 | 0/3 |
| design-middle-1 | fourth-part | 是 | full | 1/3 | 0/3 |
| design-middle-1 | lowest-efficient | 是 | lean | 3/3 | 0/3 |
| design-middle-1 | second-row | 是 | lean | 0/3 | 0/3 |
| design-middle-1 | third-looks | 是 | lean | 1/3 | 0/3 |
| design-middle-2 | lowest-usability | 是 | lean | 3/3 | 0/3 |
| design-middle-2 | pointed-looks | 是 | lean | 2/3 | 0/3 |
| design-middle-2 | pointed-part | 是 | lean | 3/3 | 0/3 |
| design-middle-2 | usability-sum | 是 | lean | 3/3 | 0/3 |
| design-middle-3 | highest-design | 是 | lean | 3/3 | 0/3 |
| design-middle-3 | mean-usability | 是 | lean | 3/3 | 0/3 |
| design-middle-3 | pointed-learnable | 是 | full | 3/3 | 0/3 |
| design-middle-3 | text-and-icons | 是 | lean | 3/3 | 0/3 |
| design-middle-4 | first-total | 是 | lean | 3/3 | 0/3 |
| design-middle-4 | highest-learnable | 是 | lean | 3/3 | 0/3 |
| design-middle-4 | pointed-part | 是 | full | 3/3 | 0/3 |
| design-middle-4 | two-cells | 是 | full | 3/3 | 0/3 |
| health-easy-1 | born | 是 | lean | 3/3 | 0/3 |
| health-easy-1 | top-name | 是 | lean | 2/3 | 0/3 |
| health-easy-1 | top-result | 是 | lean | 3/3 | 0/3 |
| health-easy-1 | whose | 是 | lean | 3/3 | 0/3 |
| health-easy-2 | age | 是 | lean | 3/3 | 0/3 |
| health-easy-2 | born | 是 | lean | 3/3 | 0/3 |
| health-easy-2 | mrn | 是 | lean | 3/3 | 0/3 |
| health-easy-2 | name | 是 | lean | 3/3 | 0/3 |
| health-easy-3 | age | 是 | lean | 3/3 | 0/3 |
| health-easy-3 | birth-year | 是 | lean | 3/3 | 0/3 |
| health-easy-3 | mrn | 是 | full | 3/3 | 0/3 |
| health-easy-3 | pointed-date | 是 | lean | 3/3 | 0/3 |
| health-easy-4 | age | 是 | lean | 3/3 | 0/3 |
| health-easy-4 | cbg-date | 是 | lean | 3/3 | 0/3 |
| health-easy-4 | latest-cbg | 是 | lean | 3/3 | 0/3 |
| health-easy-4 | pointed-name | 是 | lean | 2/3 | 0/3 |
| health-hard-1 | count-procedures | 是 | lean | 3/3 | 0/3 |
| health-hard-1 | earlier-row | 是 | lean | 0/3 | 0/3 |
| health-hard-1 | medicine-then-test | 是 | lean | 0/3 | 0/3 |
| health-hard-1 | two-rows | 是 | lean | 0/3 | 0/3 |
| health-hard-2 | both | 是 | lean | 3/3 | 0/3 |
| health-hard-2 | earlier-mg | 是 | lean | 3/3 | 0/3 |
| health-hard-2 | earlier-mrn | 是 | lean | 1/3 | 0/3 |
| health-hard-2 | higher | 是 | lean | 3/3 | 0/3 |
| health-hard-3 | earlier-name | 是 | lean | 0/3 | 0/3 |
| health-hard-3 | earlier-potassium | 是 | lean | 3/3 | 0/3 |
| health-hard-3 | potassium-date | 是 | lean | 3/3 | 0/3 |
| health-hard-3 | two-pointed | 是 | lean | 0/3 | 0/3 |
| health-hard-4 | difference | 是 | lean | 3/3 | 0/3 |
| health-hard-4 | earlier-date | 是 | lean | 1/3 | 0/3 |
| health-hard-4 | earlier-name | 是 | full | 3/3 | 0/3 |
| health-hard-4 | now-cbg | 是 | lean | 3/3 | 0/3 |
| health-middle-1 | fifth-name | 是 | lean | 1/3 | 0/3 |
| health-middle-1 | fifth-row | 是 | lean | 3/3 | 0/3 |
| health-middle-1 | first-medicine | 是 | lean | 3/3 | 0/3 |
| health-middle-1 | last-row-date | 是 | lean | 3/3 | 0/3 |
| health-middle-2 | earlier-value | 是 | lean | 1/3 | 0/3 |
| health-middle-2 | latest-cbg | 是 | lean | 3/3 | 0/3 |
| health-middle-2 | pointed-date | 是 | lean | 3/3 | 0/3 |
| health-middle-2 | pointed-value | 是 | lean | 2/3 | 0/3 |
| health-middle-3 | earlier-mg | 是 | lean | 2/3 | 0/3 |
| health-middle-3 | latest-mg | 是 | lean | 3/3 | 0/3 |
| health-middle-3 | pointed-date | 是 | lean | 3/3 | 0/3 |
| health-middle-3 | pointed-unit | 是 | lean | 2/3 | 0/3 |
| health-middle-4 | earlier-date | 是 | lean | 2/3 | 0/3 |
| health-middle-4 | latest-k | 是 | lean | 3/3 | 0/3 |
| health-middle-4 | pointed-k | 是 | lean | 3/3 | 0/3 |
| health-middle-4 | pointed-unit | 是 | lean | 3/3 | 0/3 |
| office-easy-1 | cell | 是 | lean | 3/3 | 0/3 |
| office-easy-1 | file | 是 | lean | 3/3 | 0/3 |
| office-easy-1 | header | 是 | lean | 3/3 | 0/3 |
| office-easy-1 | rows | 是 | lean | 1/3 | 0/3 |
| office-easy-2 | above-id | 是 | lean | 3/3 | 0/3 |
| office-easy-2 | next-id | 是 | lean | 3/3 | 0/3 |
| office-easy-2 | old-id | 是 | lean | 3/3 | 0/3 |
| office-easy-2 | padded | 是 | lean | 3/3 | 0/3 |
| office-easy-3 | below-first | 是 | lean | 3/3 | 0/3 |
| office-easy-3 | count | 是 | lean | 3/3 | 0/3 |
| office-easy-3 | first-row | 是 | lean | 3/3 | 0/3 |
| office-easy-3 | unique | 是 | lean | 3/3 | 0/3 |
| office-easy-4 | marks | 是 | lean | 3/3 | 0/3 |
| office-easy-4 | next-marks | 是 | lean | 3/3 | 0/3 |
| office-easy-4 | next-student | 是 | lean | 3/3 | 0/3 |
| office-easy-4 | remark | 是 | lean | 3/3 | 0/3 |
| office-hard-1 | first-file | 是 | lean | 0/3 | 0/3 |
| office-hard-1 | first-value | 是 | lean | 0/3 | 0/3 |
| office-hard-1 | middle-head | 是 | lean | 0/3 | 0/3 |
| office-hard-1 | three-heads | 是 | lean | 0/3 | 0/3 |
| office-hard-2 | areas | 是 | lean | 3/3 | 0/3 |
| office-hard-2 | head-office | 是 | lean | 3/3 | 0/3 |
| office-hard-2 | now-file | 是 | lean | 3/3 | 0/3 |
| office-hard-2 | officer | 是 | full | 3/3 | 0/3 |
| office-hard-3 | earlier-last | 是 | lean | 0/3 | 0/3 |
| office-hard-3 | earlier-rank | 是 | lean | 3/3 | 0/3 |
| office-hard-3 | now-marks | 是 | lean | 3/3 | 0/3 |
| office-hard-3 | now-remark | 是 | lean | 3/3 | 0/3 |
| office-hard-4 | earlier-count | 是 | lean | 0/3 | 0/3 |
| office-hard-4 | earlier-unique | 是 | lean | 1/3 | 0/3 |
| office-hard-4 | now-rank | 是 | full | 3/3 | 0/3 |
| office-hard-4 | now-row | 是 | lean | 3/3 | 0/3 |
| office-middle-1 | both-files | 是 | lean | 3/3 | 0/3 |
| office-middle-1 | earlier-file | 是 | lean | 0/3 | 0/3 |
| office-middle-1 | earlier-head | 是 | lean | 0/3 | 0/3 |
| office-middle-1 | now-head | 是 | full | 3/3 | 0/3 |
| office-middle-2 | change | 是 | lean | 3/3 | 0/3 |
| office-middle-2 | lowest-cogs | 是 | lean | 3/3 | 0/3 |
| office-middle-2 | profit | 是 | lean | 3/3 | 0/3 |
| office-middle-2 | sales | 是 | lean | 3/3 | 0/3 |
| office-middle-3 | best-quarter | 是 | lean | 3/3 | 0/3 |
| office-middle-3 | q1-top | 是 | lean | 3/3 | 0/3 |
| office-middle-3 | year | 是 | lean | 3/3 | 0/3 |
| office-middle-3 | zone-q3 | 是 | lean | 2/3 | 0/3 |
| office-middle-4 | budget | 是 | lean | 3/3 | 0/3 |
| office-middle-4 | difference | 是 | lean | 3/3 | 0/3 |
| office-middle-4 | missing | 是 | lean | 3/3 | 0/3 |
| office-middle-4 | share | 是 | lean | 3/3 | 0/3 |
| shopping-easy-1 | price | 是 | lean | 3/3 | 0/3 |
| shopping-easy-1 | reviews | 是 | lean | 3/3 | 0/3 |
| shopping-easy-1 | sku | 是 | lean | 3/3 | 0/3 |
| shopping-easy-1 | three | 否 | lean | 3/3 | 3/3 |
| shopping-easy-2 | first-stars | 是 | lean | 3/3 | 0/3 |
| shopping-easy-2 | pointed-author | 是 | lean | 3/3 | 0/3 |
| shopping-easy-2 | pointed-title | 是 | lean | 3/3 | 0/3 |
| shopping-easy-2 | review-count | 是 | lean | 3/3 | 0/3 |
| shopping-easy-3 | pointed-price | 是 | lean | 3/3 | 0/3 |
| shopping-easy-3 | result-count | 是 | lean | 3/3 | 0/3 |
| shopping-easy-3 | searched | 是 | lean | 3/3 | 0/3 |
| shopping-easy-3 | second-price | 是 | lean | 3/3 | 0/3 |
| shopping-hard-1 | cheapest | 是 | lean | 3/3 | 0/3 |
| shopping-hard-1 | dearest-name | 是 | lean | 3/3 | 0/3 |
| shopping-hard-1 | earlier-item | 是 | lean | 0/3 | 0/3 |
| shopping-hard-1 | span | 是 | lean | 3/3 | 0/3 |
| shopping-hard-2 | earlier-pointed | 是 | lean | 0/3 | 0/3 |
| shopping-hard-2 | max-now | 是 | full | 3/3 | 0/3 |
| shopping-hard-2 | min-earlier | 是 | lean | 2/3 | 0/3 |
| shopping-hard-2 | spread | 是 | lean | 1/3 | 0/3 |
| shopping-hard-3 | earlier-author | 是 | lean | 0/3 | 0/3 |
| shopping-hard-3 | earlier-bad-title | 是 | lean | 0/3 | 0/3 |
| shopping-hard-3 | more-reviews | 是 | lean | 2/3 | 0/3 |
| shopping-hard-3 | now-bad-title | 是 | lean | 3/3 | 0/3 |
| shopping-hard-4 | first-stars | 是 | full | 1/3 | 0/3 |
| shopping-hard-4 | first-to-mention | 是 | lean | 1/3 | 0/3 |
| shopping-hard-4 | pointed-author | 是 | lean | 3/3 | 0/3 |
| shopping-hard-4 | who-mentions | 是 | lean | 0/3 | 0/3 |
| shopping-middle-1 | cheaper | 是 | lean | 3/3 | 0/3 |
| shopping-middle-1 | second-price | 是 | lean | 3/3 | 0/3 |
| shopping-middle-1 | sixth-name | 是 | lean | 3/3 | 0/3 |
| shopping-middle-1 | total | 是 | lean | 3/3 | 0/3 |
| shopping-middle-2 | five-star-count | 是 | lean | 2/3 | 0/3 |
| shopping-middle-2 | low-star-author | 是 | lean | 3/3 | 0/3 |
| shopping-middle-2 | low-star-says | 是 | lean | 3/3 | 0/3 |
| shopping-middle-2 | low-star-titles | 是 | lean | 3/3 | 0/3 |
| shopping-middle-3 | brand-min | 是 | lean | 2/3 | 0/3 |
| shopping-middle-3 | page-max | 是 | lean | 3/3 | 0/3 |
| shopping-middle-3 | pointed-first | 是 | lean | 3/3 | 0/3 |
| shopping-middle-3 | pointed-price | 是 | lean | 3/3 | 0/3 |

没有一路答对的题 47 道。它们不是缺陷，是这份基准要量的东西；照 C18，不顺难度次序的场景重定档或改题：

- coding-hard-1/earlier-number：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- coding-hard-1/per-commit：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- coding-middle-2/top-three：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- control-1/corrected-1：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- control-1/moved-pointer-2：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- control-1/off-screen-3：看得见屏幕的三路都没答对，最好的一路是 full，1/3
- control-11/off-screen-3：看得见屏幕的三路都没答对，最好的一路是 full，1/3
- control-12/off-screen-2：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- control-17/blind-3：看得见屏幕的三路都没答对，最好的一路是 full，1/3
- control-18/off-screen-4：看得见屏幕的三路都没答对，最好的一路是 full，1/3
- control-19/off-screen-3：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- control-25/off-screen-5：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- control-4/off-screen-2：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- control-5/off-screen-1：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- design-easy-4/pointed-usability：看得见屏幕的三路都没答对，最好的一路是 full，1/3
- design-hard-1/both-ids：看得见屏幕的三路都没答对，最好的一路是 full，1/3
- design-hard-1/earlier-task：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- design-middle-1/fourth-part：看得见屏幕的三路都没答对，最好的一路是 full，1/3
- design-middle-1/second-row：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- design-middle-1/third-looks：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- health-hard-1/earlier-row：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- health-hard-1/medicine-then-test：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- health-hard-1/two-rows：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- health-hard-2/earlier-mrn：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- health-hard-3/earlier-name：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- health-hard-3/two-pointed：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- health-hard-4/earlier-date：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- health-middle-1/fifth-name：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- health-middle-2/earlier-value：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- office-easy-1/rows：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- office-hard-1/first-file：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- office-hard-1/first-value：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- office-hard-1/middle-head：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- office-hard-1/three-heads：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- office-hard-3/earlier-last：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- office-hard-4/earlier-count：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- office-hard-4/earlier-unique：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- office-middle-1/earlier-file：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- office-middle-1/earlier-head：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- shopping-hard-1/earlier-item：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- shopping-hard-2/earlier-pointed：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- shopping-hard-2/spread：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- shopping-hard-3/earlier-author：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- shopping-hard-3/earlier-bad-title：看得见屏幕的三路都没答对，最好的一路是 lean，0/3
- shopping-hard-4/first-stars：看得见屏幕的三路都没答对，最好的一路是 full，1/3
- shopping-hard-4/first-to-mention：看得见屏幕的三路都没答对，最好的一路是 lean，1/3
- shopping-hard-4/who-mentions：看得见屏幕的三路都没答对，最好的一路是 lean，0/3

这份记录里没有说不通的题。
