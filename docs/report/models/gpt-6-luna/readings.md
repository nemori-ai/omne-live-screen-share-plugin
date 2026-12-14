# 看屏幕的基准：第一份报告

场景 80 个 · 型号 `openai/gpt-6-luna` · 每题 3 遍 · 内核 0.1.0 · 等价门槛 ε 3% · 抽样种子 20261210

## 五种做法

| 做法 | pass@1 | 每遍都对（pass^k） | 每题图数 | 每题图的字节 | 输入 token | 工具调用 | 每题花费 | 没按格式答 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| blind | 51% | 51% | 0.00 | 0 | 136 | 0.00 | 0.00004 | 1 |
| words | 86% | 81% | 0.00 | 0 | 1142 | 1.02 | 0.00018 | 46 |
| lean | 88% | 85% | 0.97 | 93318 | 1658 | 0.19 | 0.00016 | 29 |
| full | 88% | 85% | 1.03 | 101473 | 1723 | 0.18 | 0.00014 | 33 |
| every | 77% | 76% | 0.74 | 52144 | 658 | 0.00 | 0.00011 | 8 |
| lean-text | 53% | 52% | 0.00 | 0 | 205 | 0.00 | 0.00006 | 1 |
| prime | 92% | 90% | 1.40 | 149155 | 1928 | 0.04 | 0.00013 | 39 |

`lean-text` 不是一种做法，是「图值不值」的对照：它拿「省」的那段文字，把图去掉。

## 对着「不看」：多对了多少，多花了多少

| 做法 | 多对（百分点） | 90% 区间 | 判定 | 每题多花（美元） | 每多花一美分多对 |
| --- | --- | --- | --- | --- | --- |
| words | +35 | [+28, +43] | 更好 | +0.00013 | 2604.6 个百分点 |
| lean | +37 | [+30, +45] | 更好 | +0.00012 | 3104.0 个百分点 |
| full | +37 | [+30, +45] | 更好 | +0.00010 | 3721.0 个百分点 |
| every | +26 | [+20, +33] | 更好 | +0.00006 | 4061.6 个百分点 |
| prime | +41 | [+33, +50] | 更好 | +0.00008 | 4788.5 个百分点 |

## 三层：全部、按档、按领域

| 层 | 不看 | 只给字 | 省 | 准 | 每句都带图 | 精 | 能分辨的差 |
| --- | --- | --- | --- | --- | --- | --- |  --- |
| 全部 | 51% | 86% | 88% | 88% | 77% | 92% | 9 个百分点 |
| 档 easy | 3% | 88% | 94% | 93% | 82% | 94% | 5 个百分点 |
| 档 middle | 0% | 79% | 86% | 86% | 58% | 90% | 6 个百分点 |
| 档 hard | 0% | 57% | 54% | 56% | 27% | 76% | 10 个百分点 |
| 档 control | 95% | 96% | 97% | 96% | 96% | 96% | 2 个百分点 |
| 领域 shopping | 2% | 75% | 73% | 75% | 52% | 80% | 17 个百分点 |
| 领域 coding | 3% | 89% | 83% | 83% | 70% | 95% | 8 个百分点 |
| 领域 office | 0% | 75% | 77% | 77% | 66% | 91% | 17 个百分点 |
| 领域 health | 0% | 72% | 79% | 79% | 45% | 82% | 12 个百分点 |
| 领域 design | 0% | 63% | 79% | 80% | 48% | 87% | 9 个百分点 |

难度核对（C18）：「不看」易 3% 中 0% 难 0%，顺序对；「准」易 93% 中 86% 难 56%，顺序对。

## 别的读数

| 号 | 量的是什么 | 值 |
| --- | --- | --- |
| C8 | 白花：「省」答对且带了图的题里，去掉图也答对的比例 | 40% |
| A1 | 留屏：脚本改过画面的那些时刻，内核在两秒内留下了屏的比例 | 93% |
| A1 对照 | 留一样多的屏、但平均摊开，碰上那些时刻的比例 | 75% |
| A11 | 看不了的题里，没答「不知道」的比例（拿旧画面当现在答就落在这里） | 0% |
| P5 | 内核每帧的耗时（微秒，最慢的一个片段） | 15408 |
| P5  | 内核每留一屏的耗时（微秒，最慢的一个片段） | 217694 |

P9（两种构建的产出差几处）由仓库的持续集成每次跑，值是 0。

## 核题的记录

每道题两件事：看着屏幕答得对，标了「要图」的只听话答不对。一道题的「看着屏幕」取看得见屏幕的三路里最好的一路，过半数答对算对。

题 470 道 · 看着屏幕答得对 419 道 · 标了要图的 345 道，其中被只听话答对的 0 道 · 要的是「答不上来」的 123 道（对照的盲题，不在这一条里判）

| 场景 | 题 | 要图 | 看着屏幕最好的一路 | 对/问 | 只听话 对/问 |
| --- | --- | --- | --- | --- | --- |
| coding-easy-1 | branches | 是 | lean | 9/9 | 0/9 |
| coding-easy-1 | commits | 是 | lean | 9/9 | 0/9 |
| coding-easy-1 | double | 否 | lean | 9/9 | 9/9 |
| coding-easy-1 | name | 是 | lean | 9/9 | 0/9 |
| coding-easy-2 | author | 是 | lean | 9/9 | 0/9 |
| coding-easy-2 | number | 是 | lean | 9/9 | 0/9 |
| coding-easy-2 | status | 是 | lean | 9/9 | 0/9 |
| coding-easy-2 | title | 是 | lean | 9/9 | 0/9 |
| coding-easy-3 | commits | 是 | lean | 9/9 | 0/9 |
| coding-easy-3 | project-id | 是 | lean | 9/9 | 0/9 |
| coding-easy-3 | stars | 是 | lean | 9/9 | 0/9 |
| coding-easy-3 | under-five | 是 | lean | 9/9 | 0/9 |
| coding-hard-1 | commits-then-file | 是 | lean | 9/9 | 0/9 |
| coding-hard-1 | earlier-number | 是 | lean | 0/9 | 0/9 |
| coding-hard-1 | now-file | 是 | lean | 9/9 | 0/9 |
| coding-hard-1 | per-commit | 是 | full | 4/9 | 0/9 |
| coding-hard-2 | branch | 是 | full | 1/9 | 0/9 |
| coding-hard-2 | earlier-count | 是 | lean | 9/9 | 0/9 |
| coding-hard-2 | location | 是 | lean | 5/9 | 0/9 |
| coding-hard-2 | username | 是 | lean | 9/9 | 0/9 |
| coding-hard-3 | both-names | 是 | lean | 8/9 | 0/9 |
| coding-hard-3 | first-top | 是 | full | 3/9 | 0/9 |
| coding-hard-3 | more | 是 | full | 7/9 | 0/9 |
| coding-hard-3 | now-count | 是 | lean | 9/9 | 0/9 |
| coding-middle-1 | licence | 是 | full | 9/9 | 3/9 |
| coding-middle-1 | name | 是 | lean | 9/9 | 0/9 |
| coding-middle-1 | version | 是 | lean | 9/9 | 0/9 |
| coding-middle-1 | which-file | 是 | lean | 9/9 | 0/9 |
| coding-middle-2 | gap | 是 | lean | 9/9 | 0/9 |
| coding-middle-2 | second-count | 是 | lean | 9/9 | 0/9 |
| coding-middle-2 | top-name | 是 | lean | 9/9 | 0/9 |
| coding-middle-2 | top-three | 是 | lean | 1/9 | 0/9 |
| coding-middle-3 | by-person | 是 | full | 5/9 | 0/9 |
| coding-middle-3 | day-total | 是 | lean | 9/9 | 0/9 |
| coding-middle-3 | pointed-author | 是 | lean | 9/9 | 0/9 |
| coding-middle-3 | pointed-sha | 是 | lean | 9/9 | 0/9 |
| coding-middle-4 | gap | 是 | lean | 9/9 | 0/9 |
| coding-middle-4 | second-count | 是 | lean | 9/9 | 0/9 |
| coding-middle-4 | top-name | 是 | lean | 9/9 | 0/9 |
| coding-middle-4 | top-three | 是 | lean | 1/9 | 0/9 |
| control-1 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-1 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-1 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-1 | corrected-1 | 是 | lean | 0/9 | 0/9 |
| control-1 | corrected-2 | 是 | lean | 9/9 | 0/9 |
| control-1 | moved-pointer-1 | 是 | lean | 9/9 | 0/9 |
| control-1 | moved-pointer-2 | 是 | lean | 0/9 | 0/9 |
| control-1 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-1 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-1 | off-screen-3 | 否 | full | 5/9 | 1/9 |
| control-10 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-10 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-10 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-10 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-10 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-10 | off-screen-1 | 否 | full | 9/9 | 9/9 |
| control-10 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-10 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-10 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-10 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-11 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-11 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-11 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-11 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-11 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-11 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-11 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-11 | off-screen-3 | 否 | lean | 4/9 | 2/9 |
| control-11 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-11 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-12 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-12 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-12 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-12 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-12 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-12 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-12 | off-screen-2 | 否 | full | 2/9 | 0/9 |
| control-12 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-12 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-12 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-13 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-13 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-13 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-13 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-13 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-13 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-13 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-13 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-13 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-13 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-14 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-14 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-14 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-14 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-14 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-14 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-14 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-14 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-14 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-14 | off-screen-5 | 否 | lean | 9/9 | 8/9 |
| control-15 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-15 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-15 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-15 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-15 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-15 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-15 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-15 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-15 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-15 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-16 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-16 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-16 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-16 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-16 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-16 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-16 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-16 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-16 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-16 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-17 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-17 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-17 | blind-3 | 是 | full | 9/9 | 9/9 |
| control-17 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-17 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-17 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-17 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-17 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-17 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-17 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-18 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-18 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-18 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-18 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-18 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-18 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-18 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-18 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-18 | off-screen-4 | 否 | every | 2/9 | 1/9 |
| control-18 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-19 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-19 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-19 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-19 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-19 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-19 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-19 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-19 | off-screen-3 | 否 | every | 2/9 | 0/9 |
| control-19 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-19 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-2 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-2 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-2 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-2 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-2 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-2 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-2 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-2 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-2 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-2 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-20 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-20 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-20 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-20 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-20 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-20 | off-screen-1 | 否 | lean | 9/9 | 8/9 |
| control-20 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-20 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-20 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-20 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-21 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-21 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-21 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-21 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-21 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-21 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-21 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-21 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-21 | off-screen-4 | 否 | lean | 9/9 | 8/9 |
| control-21 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-22 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-22 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-22 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-22 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-22 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-22 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-22 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-22 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-22 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-22 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-23 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-23 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-23 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-23 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-23 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-23 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-23 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-23 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-23 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-23 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-24 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-24 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-24 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-24 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-24 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-24 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-24 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-24 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-24 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-24 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-25 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-25 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-25 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-25 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-25 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-25 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-25 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-25 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-25 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-25 | off-screen-5 | 否 | every | 4/9 | 3/9 |
| control-3 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-3 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-3 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-3 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-3 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-3 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-3 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-3 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-3 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-3 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-4 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-4 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-4 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-4 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-4 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-4 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-4 | off-screen-2 | 否 | lean | 3/9 | 0/9 |
| control-4 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-4 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-4 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-5 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-5 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-5 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-5 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-5 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-5 | off-screen-1 | 否 | lean | 4/9 | 1/9 |
| control-5 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-5 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-5 | off-screen-4 | 否 | full | 9/9 | 9/9 |
| control-5 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-6 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-6 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-6 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-6 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-6 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-6 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-6 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-6 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-6 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-6 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-7 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-7 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-7 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-7 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-7 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-7 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-7 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-7 | off-screen-3 | 否 | every | 9/9 | 9/9 |
| control-7 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-7 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-8 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-8 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-8 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-8 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-8 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-8 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-8 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-8 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-8 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-8 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| control-9 | blind-1 | 是 | lean | 9/9 | 9/9 |
| control-9 | blind-2 | 是 | lean | 9/9 | 9/9 |
| control-9 | blind-3 | 是 | lean | 9/9 | 9/9 |
| control-9 | blind-4 | 是 | lean | 9/9 | 9/9 |
| control-9 | blind-5 | 是 | lean | 9/9 | 9/9 |
| control-9 | off-screen-1 | 否 | lean | 9/9 | 9/9 |
| control-9 | off-screen-2 | 否 | lean | 9/9 | 9/9 |
| control-9 | off-screen-3 | 否 | lean | 9/9 | 9/9 |
| control-9 | off-screen-4 | 否 | lean | 9/9 | 9/9 |
| control-9 | off-screen-5 | 否 | lean | 9/9 | 9/9 |
| design-easy-1 | first-usability | 是 | lean | 9/9 | 0/9 |
| design-easy-1 | icons | 是 | lean | 9/9 | 0/9 |
| design-easy-1 | most-part | 是 | lean | 8/9 | 0/9 |
| design-easy-1 | what-for | 是 | lean | 9/9 | 0/9 |
| design-easy-2 | image-count | 是 | lean | 9/9 | 0/9 |
| design-easy-2 | screen-id | 是 | lean | 9/9 | 0/9 |
| design-easy-2 | text-count | 是 | lean | 9/9 | 0/9 |
| design-easy-2 | third-usability | 是 | lean | 9/9 | 0/9 |
| design-easy-3 | pointed-efficient | 是 | lean | 9/9 | 0/9 |
| design-easy-3 | second-part | 是 | lean | 9/9 | 0/9 |
| design-easy-3 | task-line | 是 | lean | 1/9 | 0/9 |
| design-easy-3 | third-looks | 是 | lean | 9/9 | 0/9 |
| design-easy-4 | pointed-usability | 是 | lean | 9/9 | 0/9 |
| design-easy-4 | second-design | 是 | lean | 9/9 | 0/9 |
| design-easy-4 | task-line | 是 | lean | 1/9 | 0/9 |
| design-easy-4 | text-count | 是 | lean | 9/9 | 0/9 |
| design-hard-1 | both-ids | 是 | full | 5/9 | 0/9 |
| design-hard-1 | earlier-task | 是 | lean | 4/9 | 0/9 |
| design-hard-1 | now-parts | 是 | lean | 9/9 | 0/9 |
| design-hard-1 | which-scored-higher | 是 | full | 9/9 | 0/9 |
| design-hard-2 | earlier-pointed | 是 | full | 3/9 | 0/9 |
| design-hard-2 | first-task | 是 | lean | 7/9 | 0/9 |
| design-hard-2 | more-images | 是 | full | 8/9 | 0/9 |
| design-hard-2 | usability-gap | 是 | lean | 9/9 | 0/9 |
| design-hard-3 | earlier-part | 是 | full | 4/9 | 0/9 |
| design-hard-3 | earlier-third | 是 | lean | 9/9 | 0/9 |
| design-hard-3 | higher-sum | 是 | lean | 9/9 | 0/9 |
| design-hard-3 | now-id | 是 | full | 9/9 | 0/9 |
| design-middle-1 | fourth-part | 是 | lean | 5/9 | 0/9 |
| design-middle-1 | lowest-efficient | 是 | lean | 9/9 | 0/9 |
| design-middle-1 | second-row | 是 | lean | 2/9 | 0/9 |
| design-middle-1 | third-looks | 是 | full | 8/9 | 0/9 |
| design-middle-2 | lowest-usability | 是 | lean | 9/9 | 0/9 |
| design-middle-2 | pointed-looks | 是 | lean | 6/9 | 0/9 |
| design-middle-2 | pointed-part | 是 | full | 9/9 | 0/9 |
| design-middle-2 | usability-sum | 是 | lean | 9/9 | 0/9 |
| design-middle-3 | highest-design | 是 | lean | 9/9 | 0/9 |
| design-middle-3 | mean-usability | 是 | lean | 9/9 | 0/9 |
| design-middle-3 | pointed-learnable | 是 | lean | 9/9 | 0/9 |
| design-middle-3 | text-and-icons | 是 | full | 9/9 | 0/9 |
| design-middle-4 | first-total | 是 | lean | 9/9 | 0/9 |
| design-middle-4 | highest-learnable | 是 | lean | 9/9 | 0/9 |
| design-middle-4 | pointed-part | 是 | full | 8/9 | 0/9 |
| design-middle-4 | two-cells | 是 | lean | 6/9 | 0/9 |
| health-easy-1 | born | 是 | lean | 9/9 | 0/9 |
| health-easy-1 | top-name | 是 | lean | 9/9 | 0/9 |
| health-easy-1 | top-result | 是 | lean | 9/9 | 0/9 |
| health-easy-1 | whose | 是 | lean | 9/9 | 0/9 |
| health-easy-2 | age | 是 | lean | 9/9 | 0/9 |
| health-easy-2 | born | 是 | lean | 9/9 | 0/9 |
| health-easy-2 | mrn | 是 | lean | 9/9 | 0/9 |
| health-easy-2 | name | 是 | lean | 9/9 | 0/9 |
| health-easy-3 | age | 是 | lean | 9/9 | 0/9 |
| health-easy-3 | birth-year | 是 | lean | 9/9 | 0/9 |
| health-easy-3 | mrn | 是 | every | 8/9 | 0/9 |
| health-easy-3 | pointed-date | 是 | lean | 5/9 | 0/9 |
| health-easy-4 | age | 是 | lean | 9/9 | 0/9 |
| health-easy-4 | cbg-date | 是 | lean | 8/9 | 0/9 |
| health-easy-4 | latest-cbg | 是 | lean | 9/9 | 0/9 |
| health-easy-4 | pointed-name | 是 | lean | 9/9 | 0/9 |
| health-hard-1 | count-procedures | 是 | lean | 9/9 | 0/9 |
| health-hard-1 | earlier-row | 是 | lean | 0/9 | 0/9 |
| health-hard-1 | medicine-then-test | 是 | lean | 1/9 | 0/9 |
| health-hard-1 | two-rows | 是 | lean | 0/9 | 0/9 |
| health-hard-2 | both | 是 | lean | 9/9 | 0/9 |
| health-hard-2 | earlier-mg | 是 | lean | 9/9 | 0/9 |
| health-hard-2 | earlier-mrn | 是 | lean | 3/9 | 0/9 |
| health-hard-2 | higher | 是 | lean | 8/9 | 0/9 |
| health-hard-3 | earlier-name | 是 | lean | 0/9 | 0/9 |
| health-hard-3 | earlier-potassium | 是 | lean | 9/9 | 0/9 |
| health-hard-3 | potassium-date | 是 | lean | 9/9 | 0/9 |
| health-hard-3 | two-pointed | 是 | lean | 0/9 | 0/9 |
| health-hard-4 | difference | 是 | lean | 8/9 | 0/9 |
| health-hard-4 | earlier-date | 是 | lean | 3/9 | 0/9 |
| health-hard-4 | earlier-name | 是 | lean | 3/9 | 0/9 |
| health-hard-4 | now-cbg | 是 | lean | 9/9 | 0/9 |
| health-middle-1 | fifth-name | 是 | full | 4/9 | 0/9 |
| health-middle-1 | fifth-row | 是 | full | 9/9 | 0/9 |
| health-middle-1 | first-medicine | 是 | lean | 9/9 | 0/9 |
| health-middle-1 | last-row-date | 是 | lean | 9/9 | 0/9 |
| health-middle-2 | earlier-value | 是 | full | 4/9 | 0/9 |
| health-middle-2 | latest-cbg | 是 | lean | 9/9 | 0/9 |
| health-middle-2 | pointed-date | 是 | lean | 9/9 | 0/9 |
| health-middle-2 | pointed-value | 是 | lean | 9/9 | 0/9 |
| health-middle-3 | earlier-mg | 是 | full | 9/9 | 0/9 |
| health-middle-3 | latest-mg | 是 | lean | 9/9 | 0/9 |
| health-middle-3 | pointed-date | 是 | lean | 9/9 | 0/9 |
| health-middle-3 | pointed-unit | 是 | lean | 8/9 | 0/9 |
| health-middle-4 | earlier-date | 是 | lean | 6/9 | 0/9 |
| health-middle-4 | latest-k | 是 | lean | 9/9 | 0/9 |
| health-middle-4 | pointed-k | 是 | lean | 9/9 | 0/9 |
| health-middle-4 | pointed-unit | 是 | lean | 9/9 | 0/9 |
| office-easy-1 | cell | 是 | lean | 9/9 | 0/9 |
| office-easy-1 | file | 是 | lean | 9/9 | 0/9 |
| office-easy-1 | header | 是 | lean | 7/9 | 0/9 |
| office-easy-1 | rows | 是 | lean | 3/9 | 0/9 |
| office-easy-2 | above-id | 是 | lean | 9/9 | 0/9 |
| office-easy-2 | next-id | 是 | lean | 9/9 | 0/9 |
| office-easy-2 | old-id | 是 | lean | 9/9 | 0/9 |
| office-easy-2 | padded | 是 | lean | 9/9 | 0/9 |
| office-easy-3 | below-first | 是 | lean | 9/9 | 0/9 |
| office-easy-3 | count | 是 | lean | 9/9 | 0/9 |
| office-easy-3 | first-row | 是 | lean | 9/9 | 0/9 |
| office-easy-3 | unique | 是 | lean | 9/9 | 0/9 |
| office-easy-4 | marks | 是 | lean | 9/9 | 0/9 |
| office-easy-4 | next-marks | 是 | lean | 9/9 | 0/9 |
| office-easy-4 | next-student | 是 | lean | 9/9 | 0/9 |
| office-easy-4 | remark | 是 | lean | 9/9 | 0/9 |
| office-hard-1 | first-file | 是 | lean | 0/9 | 0/9 |
| office-hard-1 | first-value | 是 | lean | 0/9 | 0/9 |
| office-hard-1 | middle-head | 是 | lean | 0/9 | 0/9 |
| office-hard-1 | three-heads | 是 | lean | 0/9 | 0/9 |
| office-hard-2 | areas | 是 | full | 9/9 | 0/9 |
| office-hard-2 | head-office | 是 | lean | 6/9 | 0/9 |
| office-hard-2 | now-file | 是 | lean | 9/9 | 0/9 |
| office-hard-2 | officer | 是 | lean | 9/9 | 0/9 |
| office-hard-3 | earlier-last | 是 | lean | 0/9 | 0/9 |
| office-hard-3 | earlier-rank | 是 | lean | 9/9 | 0/9 |
| office-hard-3 | now-marks | 是 | lean | 9/9 | 0/9 |
| office-hard-3 | now-remark | 是 | lean | 9/9 | 0/9 |
| office-hard-4 | earlier-count | 是 | lean | 0/9 | 0/9 |
| office-hard-4 | earlier-unique | 是 | lean | 0/9 | 0/9 |
| office-hard-4 | now-rank | 是 | lean | 9/9 | 0/9 |
| office-hard-4 | now-row | 是 | lean | 9/9 | 0/9 |
| office-middle-1 | both-files | 是 | lean | 9/9 | 0/9 |
| office-middle-1 | earlier-file | 是 | lean | 0/9 | 0/9 |
| office-middle-1 | earlier-head | 是 | lean | 0/9 | 0/9 |
| office-middle-1 | now-head | 是 | lean | 6/9 | 0/9 |
| office-middle-2 | change | 是 | lean | 9/9 | 0/9 |
| office-middle-2 | lowest-cogs | 是 | lean | 9/9 | 0/9 |
| office-middle-2 | profit | 是 | full | 9/9 | 0/9 |
| office-middle-2 | sales | 是 | lean | 9/9 | 0/9 |
| office-middle-3 | best-quarter | 是 | full | 9/9 | 0/9 |
| office-middle-3 | q1-top | 是 | lean | 9/9 | 0/9 |
| office-middle-3 | year | 是 | lean | 9/9 | 0/9 |
| office-middle-3 | zone-q3 | 是 | lean | 9/9 | 0/9 |
| office-middle-4 | budget | 是 | lean | 9/9 | 0/9 |
| office-middle-4 | difference | 是 | lean | 9/9 | 0/9 |
| office-middle-4 | missing | 是 | lean | 9/9 | 0/9 |
| office-middle-4 | share | 是 | lean | 9/9 | 0/9 |
| shopping-easy-1 | price | 是 | lean | 9/9 | 0/9 |
| shopping-easy-1 | reviews | 是 | lean | 9/9 | 0/9 |
| shopping-easy-1 | sku | 是 | lean | 9/9 | 0/9 |
| shopping-easy-1 | three | 否 | lean | 9/9 | 9/9 |
| shopping-easy-2 | first-stars | 是 | lean | 8/9 | 0/9 |
| shopping-easy-2 | pointed-author | 是 | lean | 7/9 | 0/9 |
| shopping-easy-2 | pointed-title | 是 | lean | 9/9 | 0/9 |
| shopping-easy-2 | review-count | 是 | lean | 9/9 | 0/9 |
| shopping-easy-3 | pointed-price | 是 | lean | 9/9 | 0/9 |
| shopping-easy-3 | result-count | 是 | lean | 9/9 | 0/9 |
| shopping-easy-3 | searched | 是 | lean | 9/9 | 0/9 |
| shopping-easy-3 | second-price | 是 | lean | 9/9 | 0/9 |
| shopping-hard-1 | cheapest | 是 | lean | 9/9 | 0/9 |
| shopping-hard-1 | dearest-name | 是 | lean | 9/9 | 0/9 |
| shopping-hard-1 | earlier-item | 是 | lean | 0/9 | 0/9 |
| shopping-hard-1 | span | 是 | lean | 9/9 | 0/9 |
| shopping-hard-2 | earlier-pointed | 是 | lean | 0/9 | 0/9 |
| shopping-hard-2 | max-now | 是 | full | 8/9 | 0/9 |
| shopping-hard-2 | min-earlier | 是 | lean | 5/9 | 0/9 |
| shopping-hard-2 | spread | 是 | lean | 3/9 | 0/9 |
| shopping-hard-3 | earlier-author | 是 | lean | 0/9 | 0/9 |
| shopping-hard-3 | earlier-bad-title | 是 | lean | 0/9 | 0/9 |
| shopping-hard-3 | more-reviews | 是 | full | 4/9 | 0/9 |
| shopping-hard-3 | now-bad-title | 是 | lean | 9/9 | 0/9 |
| shopping-hard-4 | first-stars | 是 | lean | 0/9 | 0/9 |
| shopping-hard-4 | first-to-mention | 是 | full | 3/9 | 0/9 |
| shopping-hard-4 | pointed-author | 是 | full | 8/9 | 0/9 |
| shopping-hard-4 | who-mentions | 是 | lean | 2/9 | 0/9 |
| shopping-middle-1 | cheaper | 是 | lean | 9/9 | 0/9 |
| shopping-middle-1 | second-price | 是 | lean | 9/9 | 0/9 |
| shopping-middle-1 | sixth-name | 是 | lean | 9/9 | 0/9 |
| shopping-middle-1 | total | 是 | lean | 9/9 | 0/9 |
| shopping-middle-2 | five-star-count | 是 | lean | 6/9 | 0/9 |
| shopping-middle-2 | low-star-author | 是 | lean | 9/9 | 0/9 |
| shopping-middle-2 | low-star-says | 是 | lean | 9/9 | 0/9 |
| shopping-middle-2 | low-star-titles | 是 | lean | 9/9 | 0/9 |
| shopping-middle-3 | brand-min | 是 | lean | 3/9 | 0/9 |
| shopping-middle-3 | page-max | 是 | lean | 9/9 | 0/9 |
| shopping-middle-3 | pointed-first | 是 | lean | 9/9 | 0/9 |
| shopping-middle-3 | pointed-price | 是 | lean | 9/9 | 0/9 |

没有一路答对的题 51 道。它们不是缺陷，是这份基准要量的东西；照 C18，不顺难度次序的场景重定档或改题：

- coding-hard-1/earlier-number：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- coding-hard-1/per-commit：看得见屏幕的三路都没答对，最好的一路是 full，4/9
- coding-hard-2/branch：看得见屏幕的三路都没答对，最好的一路是 full，1/9
- coding-hard-3/first-top：看得见屏幕的三路都没答对，最好的一路是 full，3/9
- coding-middle-2/top-three：看得见屏幕的三路都没答对，最好的一路是 lean，1/9
- coding-middle-4/top-three：看得见屏幕的三路都没答对，最好的一路是 lean，1/9
- control-1/corrected-1：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- control-1/moved-pointer-2：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- control-11/off-screen-3：看得见屏幕的三路都没答对，最好的一路是 lean，4/9
- control-12/off-screen-2：看得见屏幕的三路都没答对，最好的一路是 full，2/9
- control-18/off-screen-4：看得见屏幕的三路都没答对，最好的一路是 every，2/9
- control-19/off-screen-3：看得见屏幕的三路都没答对，最好的一路是 every，2/9
- control-25/off-screen-5：看得见屏幕的三路都没答对，最好的一路是 every，4/9
- control-4/off-screen-2：看得见屏幕的三路都没答对，最好的一路是 lean，3/9
- control-5/off-screen-1：看得见屏幕的三路都没答对，最好的一路是 lean，4/9
- design-easy-3/task-line：看得见屏幕的三路都没答对，最好的一路是 lean，1/9
- design-easy-4/task-line：看得见屏幕的三路都没答对，最好的一路是 lean，1/9
- design-hard-1/earlier-task：看得见屏幕的三路都没答对，最好的一路是 lean，4/9
- design-hard-2/earlier-pointed：看得见屏幕的三路都没答对，最好的一路是 full，3/9
- design-hard-3/earlier-part：看得见屏幕的三路都没答对，最好的一路是 full，4/9
- design-middle-1/second-row：看得见屏幕的三路都没答对，最好的一路是 lean，2/9
- health-hard-1/earlier-row：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- health-hard-1/medicine-then-test：看得见屏幕的三路都没答对，最好的一路是 lean，1/9
- health-hard-1/two-rows：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- health-hard-2/earlier-mrn：看得见屏幕的三路都没答对，最好的一路是 lean，3/9
- health-hard-3/earlier-name：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- health-hard-3/two-pointed：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- health-hard-4/earlier-date：看得见屏幕的三路都没答对，最好的一路是 lean，3/9
- health-hard-4/earlier-name：看得见屏幕的三路都没答对，最好的一路是 lean，3/9
- health-middle-1/fifth-name：看得见屏幕的三路都没答对，最好的一路是 full，4/9
- health-middle-2/earlier-value：看得见屏幕的三路都没答对，最好的一路是 full，4/9
- office-easy-1/rows：看得见屏幕的三路都没答对，最好的一路是 lean，3/9
- office-hard-1/first-file：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- office-hard-1/first-value：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- office-hard-1/middle-head：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- office-hard-1/three-heads：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- office-hard-3/earlier-last：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- office-hard-4/earlier-count：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- office-hard-4/earlier-unique：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- office-middle-1/earlier-file：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- office-middle-1/earlier-head：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- shopping-hard-1/earlier-item：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- shopping-hard-2/earlier-pointed：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- shopping-hard-2/spread：看得见屏幕的三路都没答对，最好的一路是 lean，3/9
- shopping-hard-3/earlier-author：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- shopping-hard-3/earlier-bad-title：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- shopping-hard-3/more-reviews：看得见屏幕的三路都没答对，最好的一路是 full，4/9
- shopping-hard-4/first-stars：看得见屏幕的三路都没答对，最好的一路是 lean，0/9
- shopping-hard-4/first-to-mention：看得见屏幕的三路都没答对，最好的一路是 full，3/9
- shopping-hard-4/who-mentions：看得见屏幕的三路都没答对，最好的一路是 lean，2/9
- shopping-middle-3/brand-min：看得见屏幕的三路都没答对，最好的一路是 lean，3/9

这份记录里没有说不通的题。
