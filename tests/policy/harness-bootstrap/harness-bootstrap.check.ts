/**
 * `.mcp.json` から mise task を起動する MCP サーバの起動経路が、
 * `node_modules` の有無で silent に壊れないことの検証（原則2 fail-fast /
 * 原則4 規約は機械で縛る）。
 *
 * `.mcp.json` が mise task 経由で起動する MCP サーバは、その task が
 * `depends` に `install` を持つ（起動経路が自分の前提を自分で満たす）。
 * http transport のエントリ（blume-docs / 外部 CLI の ramune）は
 * ワークスペース内パッケージの `node_modules` を直接起動しないため対象外。
 */

import type { PolicyViolation } from "../violation.ts";

/** 存在を要求する、依存インストール task の名前。 */
const INSTALL_TASK_NAME = "install";

/** `.mcp.json` の 1 エントリが起動する mise task。 */
interface MiseTaskLaunch {
  readonly server: string;
  readonly task: string;
}

/** 検証対象: `.mcp.json` 由来の起動 task と、mise.toml 側のその task の `depends`。 */
interface McpLaunchTask extends MiseTaskLaunch {
  readonly depends: readonly string[];
}

/**
 * `.mcp.json` の 1 サーバエントリのうち、このモジュールが読む範囲だけの契約。
 * stdio エントリは `command` / `args` を持ち、http エントリ（blume-docs 等）は
 * どちらも持たない — その差がそのまま「起動するか否か」の判定になる。
 */
interface McpServerDefinition {
  readonly command?: string;
  readonly args?: readonly string[];
}

/** `.mcp.json` のうち、このモジュールが読む範囲だけの契約。 */
interface McpConfig {
  readonly mcpServers?: Readonly<Record<string, McpServerDefinition>>;
}

/**
 * `.mcp.json` のテキストを `McpConfig` に確定させる I/O 境界。
 *
 * スキーマライブラリ（zod）は使えない: tests/policy は pnpm workspace の
 * パッケージではなく（pnpm-workspace.yaml 参照）、依存を宣言する package.json
 * を持たない。mise-tasks.ts が汎用 TOML パーサを諦めたのと同じ制約。
 */
function parseMcpConfig(mcpJsonText: string): McpConfig {
  const parsed: unknown = JSON.parse(mcpJsonText);
  if (!(parsed instanceof Object) || Array.isArray(parsed)) {
    throw new Error(".mcp.json のトップレベルはオブジェクトである必要があります。");
  }
  return parsed;
}

/** `mise run <task>` の引数列から task 名を取り出す。`run` が無ければ undefined。 */
function taskNameFromMiseArgs(args: readonly string[]): string | undefined {
  const runIndex = args.indexOf("run");
  return runIndex === -1 ? undefined : args[runIndex + 1];
}

/** `.mcp.json` の 1 エントリが起動する mise task。mise 以外で起動するものは空配列。 */
function launchOfServer(server: string, definition: McpServerDefinition): MiseTaskLaunch[] {
  if (definition.command !== "mise") {
    return [];
  }
  const task = taskNameFromMiseArgs(definition.args ?? []);
  return task === undefined ? [] : [{ server, task }];
}

/**
 * `.mcp.json` の中から「mise task を起動する stdio サーバ」だけを取り出す。
 * http transport のエントリはワークスペース内の起動を行わないため対象外。
 */
function extractMiseTaskLaunches(mcpJsonText: string): MiseTaskLaunch[] {
  const { mcpServers } = parseMcpConfig(mcpJsonText);
  return Object.entries(mcpServers ?? {}).flatMap(([server, definition]) =>
    launchOfServer(server, definition),
  );
}

/** MCP を起動する mise task が `depends` に `install` を持つこと。 */
function checkMcpLaunchTasksDependOnInstall(tasks: readonly McpLaunchTask[]): PolicyViolation[] {
  return tasks
    .filter((entry) => !entry.depends.includes(INSTALL_TASK_NAME))
    .map((entry) => ({
      source: `.mcp.json:${entry.server}`,
      message:
        `MCP サーバ "${entry.server}" が起動する mise task "${entry.task}" の depends に ` +
        `"${INSTALL_TASK_NAME}" が無い。node_modules が無い worktree では起動時に依存解決で落ち、` +
        `そのセッションではツールが存在しないまま静かに進む`,
    }));
}

export {
  parseMcpConfig,
  extractMiseTaskLaunches,
  checkMcpLaunchTasksDependOnInstall,
  INSTALL_TASK_NAME,
};
export type { MiseTaskLaunch, McpLaunchTask };
