# ツールレシピ: ramune（タスクグラフ実行機構）

外部 CLI パッケージ `@niraihayakawa/ramune`（`ramune` コマンド）を使ったタスクグラフ実行とロール強制の運用手順。実装は独立リポジトリ `NiraiHayakawa/ramune` に切り出されており、このテンプレートには `ramune init` による配線のみを置いている（[ADR 0003](../../adr/0003-extract-ramune-to-standalone-cli.md)）。

## 前提（外部 CLI の用意）

`ramune` コマンドが `PATH` 上に利用可能であること（`which ramune` / `ramune --version`）。未導入の場合は独立リポジトリ側をビルド・リンクするか、パッケージを導入する。

配線済みの設定・生成物:

- `ramune.config.json`: 統合検証コマンド `{"verificationCommand": ["mise", "run", "check"]}`
- `.mcp.json`: `"ramune"`（`http://localhost:8642/mcp`）
- `.claude/settings.json` / `.agents/hooks.json` / `.codex/hooks.json`: `ramune hook claude|antigravity|codex`
- `.claude/agents/{planner,worker,integrator}.md`: 各ロールの定義

配線を作り直す場合は以下を実行する。

```bash
ramune init --verify "mise run check" --port 8642
```

## 起動と状態確認

| コマンド                    | 役割                                                   |
| --------------------------- | ------------------------------------------------------ |
| `mise run mcp:ramune:serve` | Streamable HTTP MCP サーバをポート 8642 で起動する     |
| `mise run ramune:status`    | `.ramune/graph.json` の状態・goal・ノード数を表示する  |
| `mise run ramune:viewer`    | タスクグラフの読み取り専用ビューアをポート 4173 で開く |

## ramune モード（稼働 / 非稼働）

- **既定は非稼働**。Orchestrator が `ramune_start` を呼ぶまで通常どおり編集できる。
- `ramune_start` で `.ramune/graph.json` の `session.state` が `"active"` になり、PreToolUse hook が Orchestrator / Planner / Worker / Integrator の権限を強制する。
- `ramune_end` で `"inactive"` に戻り、グラフ自体は残る。グラフファイルが壊れている場合は安全側（fail-closed）で拒否する。

## 4 ロールと並列統合フロー

- **Orchestrator（メインエージェント）**: `ramune_start` / `ramune_end` / `ramune_claim_ready` / `ramune_claim_integration` / `ramune_abandon_assignment` / `ramune_resume`。直接の `Edit` / `Write` / `ramune_apply_ops` は持たない。
- **Planner（`planner`）**: `ramune_apply_ops`（`insert_node` / `insert_parallel_node` / `reopen` / `abort`）のみ。
- **Worker（`worker`）**: `read_only` ノードは `ramune_record_result`、`repository_change` ノードは隔離 worktree で実装して `ramune_submit_candidate` を呼ぶ。
- **Integrator（`integrator`）**: 統合用 worktree で `--no-ff` merge と `mise run check` の証跡取得を行い、`ramune_advance_integration` → canonical publish → `ramune_record_integration_outcome` を記録する。

## Codex CLIと linked worktree の既知の制約

Codex CLI の Sandbox（linked worktree 上の git 操作等）と `ramune` の隔離 worktree / hook 経路を組み合わせる場合、linked worktree から canonical ルートの `.git` / `.ramune/graph.json` へ書き込みまたは参照が必要になる。Sandbox がメインリポジトリへの参照・git コマンド実行を制限している環境では hook や統合操作が失敗するため、Codex CLI 側で canonical リポジトリと worktree の操作許可を確認する。
