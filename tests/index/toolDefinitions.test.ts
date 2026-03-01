import { describe, it, expect } from "vitest";
import { allTools, TOOLSET_DEFINITIONS, READ_ONLY_TOOLS } from "../../src/index.js";

describe("allTools", () => {
  it("has 107 entries", () => {
    expect(allTools.length).toBe(107);
  });

  it("every tool has a unique name", () => {
    const names = allTools.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("every tool has a non-empty name", () => {
    for (const tool of allTools) {
      expect(tool.name.length).toBeGreaterThan(0);
    }
  });

  it("every tool has a non-empty description", () => {
    for (const tool of allTools) {
      expect(tool.description.length).toBeGreaterThan(0);
    }
  });

  it("every tool has an inputSchema object", () => {
    for (const tool of allTools) {
      expect(typeof tool.inputSchema).toBe("object");
      expect(tool.inputSchema).not.toBeNull();
    }
  });
});

describe("TOOLSET_DEFINITIONS", () => {
  it("has 18 toolsets", () => {
    expect(TOOLSET_DEFINITIONS.length).toBe(18);
  });

  it("every toolset tool is in allTools", () => {
    const allToolNames = new Set(allTools.map((t) => t.name));
    for (const toolset of TOOLSET_DEFINITIONS) {
      for (const tool of toolset.tools) {
        expect(allToolNames.has(tool)).toBe(true);
      }
    }
  });

  it("every allTools entry is in at least one toolset", () => {
    const toolsetToolNames = new Set<string>();
    for (const toolset of TOOLSET_DEFINITIONS) {
      for (const tool of toolset.tools) {
        toolsetToolNames.add(tool);
      }
    }
    for (const tool of allTools) {
      expect(toolsetToolNames.has(tool.name)).toBe(true);
    }
  });

  it("each toolset has a non-empty id", () => {
    for (const ts of TOOLSET_DEFINITIONS) {
      expect(ts.id.length).toBeGreaterThan(0);
    }
  });
});

describe("READ_ONLY_TOOLS", () => {
  it("all entries are get_ prefixed", () => {
    for (const tool of READ_ONLY_TOOLS) {
      expect(tool).toMatch(/^get_/);
    }
  });

  it("is a subset of allTools names", () => {
    const allToolNames = new Set(allTools.map((t) => t.name));
    for (const tool of READ_ONLY_TOOLS) {
      expect(allToolNames.has(tool)).toBe(true);
    }
  });

  it("contains expected tools", () => {
    expect(READ_ONLY_TOOLS.has("get_project")).toBe(true);
    expect(READ_ONLY_TOOLS.has("get_cases")).toBe(true);
    expect(READ_ONLY_TOOLS.has("get_current_user")).toBe(true);
  });

  it("does not contain write tools", () => {
    expect(READ_ONLY_TOOLS.has("add_project")).toBe(false);
    expect(READ_ONLY_TOOLS.has("delete_case")).toBe(false);
    expect(READ_ONLY_TOOLS.has("update_run")).toBe(false);
  });
});
