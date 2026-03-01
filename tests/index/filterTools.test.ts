import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// We need to dynamically import index.ts so env vars are read at call time
// filterTools reads process.env directly, so we use stubEnv
describe("filterTools", () => {
  // Import once — filterTools reads env at call time, not module load time
  let filterTools: typeof import("../../src/index.js")["filterTools"];
  let allTools: typeof import("../../src/index.js")["allTools"];
  let TOOLSET_DEFINITIONS: typeof import("../../src/index.js")["TOOLSET_DEFINITIONS"];
  let READ_ONLY_TOOLS: typeof import("../../src/index.js")["READ_ONLY_TOOLS"];

  beforeEach(async () => {
    // Clean all env vars that affect filtering
    vi.stubEnv("TESTRAIL_TOOLSETS", "");
    vi.stubEnv("TESTRAIL_TOOLS", "");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "");
    delete process.env.TESTRAIL_TOOLSETS;
    delete process.env.TESTRAIL_TOOLS;
    delete process.env.TESTRAIL_READ_ONLY_MODE;
    delete process.env.TESTRAIL_DENIED_TOOLS_REGEX;

    const mod = await import("../../src/index.js");
    filterTools = mod.filterTools;
    allTools = mod.allTools;
    TOOLSET_DEFINITIONS = mod.TOOLSET_DEFINITIONS;
    READ_ONLY_TOOLS = mod.READ_ONLY_TOOLS;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns default toolsets when TESTRAIL_TOOLSETS is empty", () => {
    const tools = filterTools();
    const defaultToolsets = TOOLSET_DEFINITIONS.filter((t) => t.isDefault);
    const expectedNames = new Set<string>();
    for (const ts of defaultToolsets) {
      for (const tool of ts.tools) expectedNames.add(tool);
    }
    for (const tool of tools) {
      expect(expectedNames.has(tool.name)).toBe(true);
    }
  });

  it('"all" enables every toolset', () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "all");
    const tools = filterTools();
    expect(tools.length).toBe(allTools.length);
  });

  it("comma-separated toolset list enables specific toolsets", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects,suites");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("get_project");
    expect(names).toContain("get_suites");
    expect(names).not.toContain("get_case");
  });

  it("TESTRAIL_TOOLS adds individual tools", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_TOOLS", "get_plan,get_milestone");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("get_project");
    expect(names).toContain("get_plan");
    expect(names).toContain("get_milestone");
  });

  it("read-only mode filters out non-read tools", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "true");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("get_project");
    expect(names).toContain("get_projects");
    expect(names).not.toContain("add_project");
    expect(names).not.toContain("delete_project");
  });

  it("read-only mode is case insensitive", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "TRUE");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).not.toContain("add_project");
  });

  it("TESTRAIL_DENIED_TOOLS_REGEX excludes matching tools", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "^delete_");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).not.toContain("delete_project");
    expect(names).toContain("get_project");
  });

  it("regex >200 chars is ignored", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "a".repeat(201));
    const tools = filterTools();
    // All project tools should still be present (regex was ignored)
    expect(tools.length).toBeGreaterThan(0);
    expect(tools.some((t) => t.name === "delete_project")).toBe(true);
  });

  it("invalid regex is ignored", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "[invalid");
    const tools = filterTools();
    expect(tools.length).toBeGreaterThan(0);
  });

  it("combined filters applied in sequence", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "all");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "true");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "^get_user");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    // Read-only filter should remove write tools
    expect(names).not.toContain("add_project");
    // Regex should remove get_user*
    expect(names).not.toContain("get_user");
    expect(names).not.toContain("get_users");
    expect(names).not.toContain("get_user_by_email");
    // Other read tools should remain
    expect(names).toContain("get_project");
  });

  it("non-default toolset is excluded by default", () => {
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    // plans is not a default toolset
    expect(names).not.toContain("get_plan");
  });

  it("explicitly enabling non-default toolset includes its tools", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "plans");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("get_plan");
    expect(names).toContain("add_plan");
  });

  it("TESTRAIL_TOOLS can add tools not in any enabled toolset", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_TOOLS", "get_plan");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("get_plan");
  });

  it("trims whitespace in toolset names", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", " projects , suites ");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("get_project");
    expect(names).toContain("get_suite");
  });

  it("denied regex applies to individually added tools too", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_TOOLS", "get_plan");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "plan");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).not.toContain("get_plan");
  });

  it("read-only mode applies to individually added tools", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_TOOLS", "add_plan");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "true");
    const tools = filterTools();
    const names = tools.map((t) => t.name);
    expect(names).not.toContain("add_plan");
  });
});
