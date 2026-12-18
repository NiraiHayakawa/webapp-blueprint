# 0001. 相談先はサブエージェントで作り、ramune の全ロールに開放する

- 状態: 採用
- 決定日: 2026-08-12

## 文脈

ramune の Planner / Worker / Integrator に、ファイルやグラフを変更することなく複雑な設計の選択肢や詰まりを相談できる先を与えたい。より賢いモデルに助言を求められれば、着手後の手戻りを減らせる。

Claude Code には実験的なネイティブのサーバーサイド advisor 機能が存在するが、実行環境やプロバイダ・API レベルのツール提供状況に依存しない可搬性、助言内容が暗号化・秘匿化されずにコンテキスト上で可視化される観測可能性、そして Orchestrator・Planner・Worker・Integrator の各ロールから一律に呼び出せる統一的な手段が求められる。

## 決定

**相談先を「読み取り専用のサブエージェント」として作る。**

- `.claude/agents/advisor.md`: `tools` は `Read` / `Grep` / `Glob` のみ、`model` は既定 `fable`（呼び出し時に `opus` へ上書きできる）。コードを書かず、ramune のグラフにも触らない
- `.claude/skills/advisor/SKILL.md`: いつ・どう呼ぶか、受け取った助言の扱い
- **全ロール（Orchestrator / Planner / Worker / Integrator）から呼べる。** そのために外部 CLI の `ramune init` が生成するエージェント定義でも `tools` に `Agent` を含める。**advisor 以外を起動しないことは規範**とし、機械では強制しない（下記「受け入れた穴」）

hook の matcher（`Edit` / `Write` と ramune の MCP ツール）に advisor は一度も触れないため、ramune 稼働中も拒否されない。

## 理由と捨てた代替案

- **代替案 A: ネイティブのサーバーサイド advisor 機能に依存する.** 採らない。環境やプロバイダ設定による利用可否の差異に左右されるほか、助言内容が秘匿化されてクライアント側で検証できない場合がある。サブエージェント方式であれば実行環境に依存せず動作し、助言本文がそのまま読めるため呼び出し側が検証できる（[原則12](../principles/observable-by-design.md) の方向と一致する）
- **代替案 B: MCP サーバーを立てて LLM API を直接呼ぶ.** 採らない。追加の API キー管理や外部依存を持ち込むことになり、Claude Code が標準で備えるサブエージェント機構の二重実装になる。[原則3](../principles/no-compatibility-layer.md)（使わないものを痕跡として残さない）に照らしても筋が悪い
- **代替案 C: Orchestrator だけが advisor を呼び、Planner / Worker は結果経由で頼む.** 採らない。各ロールの自律性を下げ、相談 1 回に不要なラウンドトリップが増える。相談は観測であり、縛る理由が無い
- **代替案 D: `Agent` を hook の matcher に入れ、`subagent_type !== "advisor"` を拒否する.** 今はやらない。下記の穴が実際に踏まれてから閉じる。踏まれ方が分かってから機械化するほうが、想定だけで作るより正確になる
- **助言本文が読める観測性の利点.** ネイティブ advisor の一部挙動と異なり、サブエージェントなら助言の応答がコンテキスト上にそのまま残るため、呼び出し側や利用者が助言の根拠を検証・追跡できる（[原則12](../principles/observable-by-design.md)）

## 受け入れた穴

**Planner が `worker` サブエージェントを起動すれば、間接的にファイルを書ける。** `Agent` を渡した結果として生まれた経路であり、hook では止まらない。閉じる方法は代替案 D に書いてある。

## 影響

- `.claude/agents/advisor.md`: advisor サブエージェント定義
- `.claude/skills/advisor/SKILL.md`: 相談手順（`mise run sync:agents` で `.agents/skills/` に複製され、差分は `check:agents` が拒否する）
- `.claude/agents/{planner,worker,integrator}.md`: `ramune init` により `tools` に `Agent` が含まれる
- [`AGENTS.md`](../../AGENTS.md): スキル参照一覧に `advisor` を記載し、ramune モード節に全ロール開放を明記
- 将来的にネイティブ advisor 機能がすべての環境で透過的かつ可搬に利用可能となった場合は、本設計を再評価する
