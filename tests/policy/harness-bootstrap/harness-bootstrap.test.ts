import {
  INSTALL_TASK_NAME,
  checkMcpLaunchTasksDependOnInstall,
  extractMiseTaskLaunches,
  parseMcpConfig,
} from "./harness-bootstrap.check.ts";
import { describe, expect, it, vi } from "vitest";
import { extractTaskDepends } from "../manifest-parsing/mise-tasks.ts";
import path from "node:path";
import { readFileSync } from "node:fs";

vi.setConfig({ testTimeout: 5000 });

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

const MCP_JSON_SAMPLE = JSON.stringify({
  mcpServers: {
    "blume-docs": { type: "http", url: "http://localhost:4321/mcp" },
    tool: { type: "stdio", command: "mise", args: ["run", "mcp:tool"] },
  },
});

describe(extractMiseTaskLaunches, () => {
  it("mise task を起動する stdio エントリだけを取り出す（http エントリは対象外）", () => {
    expect.hasAssertions();
    expect(extractMiseTaskLaunches(MCP_JSON_SAMPLE)).toStrictEqual([
      { server: "tool", task: "mcp:tool" },
    ]);
  });

  it("mise 以外のコマンドで起動するエントリは対象外", () => {
    expect.hasAssertions();
    const mcpJson = JSON.stringify({
      mcpServers: { other: { command: "npx", args: ["run", "something"] } },
    });
    expect(extractMiseTaskLaunches(mcpJson)).toStrictEqual([]);
  });

  it("mcpServers が無ければ空配列を返す", () => {
    expect.hasAssertions();
    expect(extractMiseTaskLaunches("{}")).toStrictEqual([]);
  });
});

describe(checkMcpLaunchTasksDependOnInstall, () => {
  it("depends に install があれば違反ゼロ", () => {
    expect.hasAssertions();
    expect(
      checkMcpLaunchTasksDependOnInstall([
        { server: "tool", task: "mcp:tool", depends: [INSTALL_TASK_NAME] },
      ]),
    ).toStrictEqual([]);
  });

  it("depends に install が無ければ、サーバ名と task 名を含めて報告する", () => {
    expect.hasAssertions();
    const violations = checkMcpLaunchTasksDependOnInstall([
      { server: "tool", task: "mcp:tool", depends: [] },
    ]);
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain("mcp:tool");
  });
});

describe("harness-bootstrap: 実リポジトリ", () => {
  const miseTomlText = readFileSync(path.join(REPO_ROOT, "mise.toml"), "utf-8");
  const mcpJsonText = readFileSync(path.join(REPO_ROOT, ".mcp.json"), "utf-8");
  const launches = extractMiseTaskLaunches(mcpJsonText);
  const serverNames = Object.keys(parseMcpConfig(mcpJsonText).mcpServers ?? {});

  it(".mcp.json が MCP サーバを 1 件も持たない状態で緑になってはいけない", () => {
    expect.hasAssertions();
    expect(serverNames.length).toBeGreaterThan(0);
  });

  it("stdio エントリが mise task を起動するなら、その task はすべて depends に install を持つ", () => {
    expect.hasAssertions();
    const tasks = launches.map((launch) => ({
      ...launch,
      depends: extractTaskDepends(miseTomlText, launch.task),
    }));
    expect(checkMcpLaunchTasksDependOnInstall(tasks)).toStrictEqual([]);
  });

  it("外部 CLI ramune 向け起動タスク mcp:ramune:serve が mise.toml に実在する", () => {
    expect.hasAssertions();
    expect(miseTomlText).toContain('[tasks."mcp:ramune:serve"]');
  });

  it("install task が mise.toml に実在する（depends の指す先が空でない）", () => {
    expect.hasAssertions();
    expect(miseTomlText).toContain(`[tasks.${INSTALL_TASK_NAME}]`);
  });
});
