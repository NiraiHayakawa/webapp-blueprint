# 0003. ramune を独立 CLI リポジトリへ切り出し、外部コマンドとして配線する

- 状態: 承認済み
- 決定日: 2026-12-18

## 文脈

これまでタスクグラフ実行機構 `ramune`（`tools/ramune/{graph,git,hooks,mcp-server,viewer}`）は `webapp-blueprint` リポジトリのワークスペース内に直接同居していた。そのため、他プロジェクトへ導入するたびにソース一式・依存パッケージ・hook 実装・`ramune` 固有の ADR をテンプレートから切り離す必要があり、`mise run check` のハードコードやテンプレートの肥大化を招いていた。

## 決定

`ramune` の本体実装と専用 ADR を独立リポジトリ（`NiraiHayakawa/ramune`、単一自己完結型 CLI `ramune`）へ切り出し、`webapp-blueprint` から `tools/ramune/`・`docs/plan/Ramune/`・`ramune` 専用 ADR を削除する。`webapp-blueprint` には `ramune init --verify "mise run check" --port 8642` が生成する配線（`ramune.config.json`・`.mcp.json`・`.claude/settings.json`・`.agents/hooks.json`・`.codex/hooks.json`・`.claude/agents/{planner,worker,integrator}.md`）と `mise.toml` のラッパータスクのみを残す。

## 理由と捨てた代替案

- **代替案 A: `tools/ramune/` をワークスペース内に残し続ける。** 採らない。テンプレートの本質であるアプリケーション構成と独立したツール実装がテンプレートの依存と ADR 番号を圧迫し続けるため。
- **代替案 B: 切り出しと同時に `ramune` の配線まで完全削除する。** 採らない。テンプレート上でそのまま外部 CLI 版 `ramune` を使える状態を保ちつつ、本体実装だけを外部化する方がテンプレート利用者にとって扱いやすいため。

## 影響

- 利用者は外部コマンド `ramune` が `PATH` 上に利用可能な状態で `mise run mcp:ramune:serve`・`mise run ramune:status`・`mise run ramune:viewer` を実行する（[docs/recipes/tools/ramune.md](../recipes/tools/ramune.md)）。
- PreToolUse hook も自己完結バンドルされた `ramune hook <client>` を呼び出す形になり、テンプレート側の `node_modules` や `tools/ramune/` を参照しなくなる。
- `webapp-blueprint` の ADR 索引は残る決定を `0001`〜`0003` に整理し、プロジェクト固有の契約層などの決定は `0004` から採番する（[docs/adr/README.md](README.md)）。
