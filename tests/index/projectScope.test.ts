import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { TestRailConfig } from "../../src/types.js";

// Mock client to avoid real HTTP calls
vi.mock("../../src/client.js", () => ({
  loadConfig: vi.fn(),
  testRailRequest: vi.fn(),
  testRailPaginatedRequest: vi.fn(),
  uploadAttachment: vi.fn(),
  _resetState: vi.fn(),
  parseCookieFile: vi.fn(),
  parseAutoSubmitForm: vi.fn(),
  buildHeaders: vi.fn(),
  buildAuthHeader: vi.fn(),
  checkExistingSession: vi.fn(),
  performSsoLogin: vi.fn(),
  ensureSession: vi.fn(),
  reloadCookiesIfChanged: vi.fn(),
}));

const clientMock = await import("../../src/client.js");
const {
  parseProjectScope,
  filterTools,
  createServer,
  PROJECT_SCOPED_TOOLS,
  PROJECT_OPTIONAL_TOOLS,
  allTools,
} = await import("../../src/index.js");

const mockTestRailRequest = clientMock.testRailRequest as ReturnType<typeof vi.fn>;
const mockTestRailPaginatedRequest = clientMock.testRailPaginatedRequest as ReturnType<typeof vi.fn>;

const config: TestRailConfig = {
  baseUrl: "https://example.testrail.io",
  email: "user@example.com",
  credential: "abc123",
  cookiePath: null,
};

describe("parseProjectScope", () => {
  beforeEach(() => {
    delete process.env.TESTRAIL_PROJECT_IDS;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns null when env var is unset", () => {
    expect(parseProjectScope()).toBeNull();
  });

  it("returns null when env var is empty string", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "");
    expect(parseProjectScope()).toBeNull();
  });

  it("returns null when env var is whitespace only", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "  ");
    expect(parseProjectScope()).toBeNull();
  });

  it("returns null when all values are invalid", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "abc,xyz");
    expect(parseProjectScope()).toBeNull();
  });

  it("parses single project ID", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    const scope = parseProjectScope()!;
    expect(scope).not.toBeNull();
    expect(scope.isSingle).toBe(true);
    expect(scope.singleId).toBe(5);
    expect(scope.projectIds.has(5)).toBe(true);
    expect(scope.projectIds.size).toBe(1);
    expect(scope.label).toBe("5");
  });

  it("parses multiple project IDs", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "1,5,12");
    const scope = parseProjectScope()!;
    expect(scope).not.toBeNull();
    expect(scope.isSingle).toBe(false);
    expect(scope.singleId).toBeNull();
    expect(scope.projectIds.size).toBe(3);
    expect(scope.projectIds.has(1)).toBe(true);
    expect(scope.projectIds.has(5)).toBe(true);
    expect(scope.projectIds.has(12)).toBe(true);
    expect(scope.label).toBe("1, 5, 12");
  });

  it("skips invalid values and keeps valid ones", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "3,abc,7");
    const scope = parseProjectScope()!;
    expect(scope).not.toBeNull();
    expect(scope.projectIds.size).toBe(2);
    expect(scope.projectIds.has(3)).toBe(true);
    expect(scope.projectIds.has(7)).toBe(true);
  });

  it("skips negative numbers and zero", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "0,-1,5");
    const scope = parseProjectScope()!;
    expect(scope).not.toBeNull();
    expect(scope.projectIds.size).toBe(1);
    expect(scope.projectIds.has(5)).toBe(true);
  });

  it("skips float values", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "3.5,7");
    const scope = parseProjectScope()!;
    expect(scope).not.toBeNull();
    expect(scope.projectIds.size).toBe(1);
    expect(scope.projectIds.has(7)).toBe(true);
  });

  it("trims whitespace around IDs", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", " 1 , 5 ");
    const scope = parseProjectScope()!;
    expect(scope).not.toBeNull();
    expect(scope.projectIds.has(1)).toBe(true);
    expect(scope.projectIds.has(5)).toBe(true);
  });

  it("deduplicates IDs", () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5,5,5");
    const scope = parseProjectScope()!;
    expect(scope).not.toBeNull();
    expect(scope.isSingle).toBe(true);
    expect(scope.singleId).toBe(5);
    expect(scope.projectIds.size).toBe(1);
  });
});

describe("filterTools — project scope description hints", () => {
  beforeEach(() => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "all");
    vi.stubEnv("TESTRAIL_TOOLS", "");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "");
    delete process.env.TESTRAIL_PROJECT_IDS;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("appends single project hint to project-scoped tools", () => {
    const scope = { projectIds: new Set([5]), isSingle: true, singleId: 5, label: "5" };
    const tools = filterTools(scope);
    const getSuites = tools.find((t) => t.name === "get_suites")!;
    expect(getSuites.description).toContain("[Project 5]");
  });

  it("appends multi-project hint to project-scoped tools", () => {
    const scope = { projectIds: new Set([1, 5, 12]), isSingle: false, singleId: null, label: "1, 5, 12" };
    const tools = filterTools(scope);
    const getRuns = tools.find((t) => t.name === "get_runs")!;
    expect(getRuns.description).toContain("[Allowed projects: 1, 5, 12]");
  });

  it("appends hint to PROJECT_OPTIONAL_TOOLS (get_users)", () => {
    const scope = { projectIds: new Set([5]), isSingle: true, singleId: 5, label: "5" };
    const tools = filterTools(scope);
    const getUsers = tools.find((t) => t.name === "get_users")!;
    expect(getUsers.description).toContain("[Project 5]");
  });

  it("does not append hint to entity-scoped tools (get_case)", () => {
    const scope = { projectIds: new Set([5]), isSingle: true, singleId: 5, label: "5" };
    const tools = filterTools(scope);
    const getCase = tools.find((t) => t.name === "get_case")!;
    expect(getCase.description).not.toContain("[Project");
  });

  it("does not append hint to get_projects", () => {
    const scope = { projectIds: new Set([5]), isSingle: true, singleId: 5, label: "5" };
    const tools = filterTools(scope);
    const getProjects = tools.find((t) => t.name === "get_projects")!;
    expect(getProjects.description).not.toContain("[Project");
  });

  it("does not append hint to add_project", () => {
    const scope = { projectIds: new Set([5]), isSingle: true, singleId: 5, label: "5" };
    const tools = filterTools(scope);
    const addProject = tools.find((t) => t.name === "add_project")!;
    expect(addProject.description).not.toContain("[Project");
  });

  it("does not append hint when scope is null", () => {
    const tools = filterTools(null);
    const getSuites = tools.find((t) => t.name === "get_suites")!;
    // original description, no suffix
    const original = allTools.find((t) => t.name === "get_suites")!;
    expect(getSuites.description).toBe(original.description);
  });

  it("does not mutate allTools", () => {
    const originalDesc = allTools.find((t) => t.name === "get_suites")!.description;
    const scope = { projectIds: new Set([5]), isSingle: true, singleId: 5, label: "5" };
    filterTools(scope);
    expect(allTools.find((t) => t.name === "get_suites")!.description).toBe(originalDesc);
  });
});

describe("createServer — project scope enforcement", () => {
  beforeEach(() => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "all");
    vi.stubEnv("TESTRAIL_TOOLS", "");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "");
    delete process.env.TESTRAIL_PROJECT_IDS;
    mockTestRailRequest.mockReset();
    mockTestRailPaginatedRequest.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // Helper to call a tool on the server
  async function callTool(server: ReturnType<typeof createServer>, name: string, args: Record<string, unknown> = {}) {
    // Access the handler via the server's internal handler map
    // We simulate by creating a proper MCP request
    const handler = (server as any)._requestHandlers?.get("tools/call");
    if (!handler) throw new Error("No CallToolRequestSchema handler found");
    return handler({ method: "tools/call", params: { name, arguments: args } });
  }

  it("single-project auto-injects project_id for project-scoped tools", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    mockTestRailPaginatedRequest.mockResolvedValue([]);
    const server = createServer(config);

    const result = await callTool(server, "get_runs", {});
    // Should have auto-injected project_id=5 and called the API
    expect(mockTestRailPaginatedRequest).toHaveBeenCalledWith(
      config,
      "get_runs/5",
      "runs",
      expect.objectContaining({}),
    );
    expect(result.isError).toBeUndefined();
  });

  it("single-project passes through allowed project_id", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    mockTestRailPaginatedRequest.mockResolvedValue([]);
    const server = createServer(config);

    const result = await callTool(server, "get_runs", { project_id: 5 });
    expect(mockTestRailPaginatedRequest).toHaveBeenCalledWith(
      config,
      "get_runs/5",
      "runs",
      expect.objectContaining({}),
    );
    expect(result.isError).toBeUndefined();
  });

  it("rejects disallowed project_id for project-scoped tools", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    const server = createServer(config);

    const result = await callTool(server, "get_runs", { project_id: 99 });
    expect(result.isError).toBe(true);
    const text = result.content[0].text;
    expect(text).toContain("Project 99 is not in the allowed list");
    expect(text).toContain("Allowed projects: 5");
  });

  it("multi-project rejects disallowed project_id", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "1,5,12");
    const server = createServer(config);

    const result = await callTool(server, "get_runs", { project_id: 99 });
    expect(result.isError).toBe(true);
    const text = result.content[0].text;
    expect(text).toContain("Project 99 is not in the allowed list");
    expect(text).toContain("Allowed projects: 1, 5, 12");
  });

  it("multi-project allows valid project_id", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "1,5,12");
    mockTestRailPaginatedRequest.mockResolvedValue([]);
    const server = createServer(config);

    const result = await callTool(server, "get_runs", { project_id: 5 });
    expect(result.isError).toBeUndefined();
    expect(mockTestRailPaginatedRequest).toHaveBeenCalled();
  });

  it("multi-project does NOT auto-inject project_id", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "1,5,12");
    // get_runs requires project_id, so without injection the schema parse should fail
    const server = createServer(config);

    const result = await callTool(server, "get_runs", {});
    // Should reach handleToolCall and schema parse will throw (project_id required)
    expect(result.isError).toBe(true);
  });

  it("project-optional tools: restricts if project_id explicitly provided and disallowed", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    const server = createServer(config);

    const result = await callTool(server, "get_users", { project_id: 99 });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("Project 99 is not in the allowed list");
  });

  it("project-optional tools: allows if project_id is in scope", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    mockTestRailPaginatedRequest.mockResolvedValue([]);
    const server = createServer(config);

    const result = await callTool(server, "get_users", { project_id: 5 });
    expect(result.isError).toBeUndefined();
  });

  it("project-optional tools: does not inject when project_id omitted", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    mockTestRailPaginatedRequest.mockResolvedValue([]);
    const server = createServer(config);

    const result = await callTool(server, "get_users", {});
    // Should call get_users without project_id — no injection for optional tools
    expect(result.isError).toBeUndefined();
    expect(mockTestRailPaginatedRequest).toHaveBeenCalledWith(
      config,
      "get_users",
      "users",
      expect.objectContaining({}),
    );
  });

  it("unaffected tools: get_projects passes through without scope check", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    mockTestRailPaginatedRequest.mockResolvedValue([]);
    const server = createServer(config);

    const result = await callTool(server, "get_projects", {});
    expect(result.isError).toBeUndefined();
    expect(mockTestRailPaginatedRequest).toHaveBeenCalled();
  });

  it("unaffected tools: add_project passes through without scope check", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    mockTestRailRequest.mockResolvedValue({ id: 99, name: "New" });
    const server = createServer(config);

    const result = await callTool(server, "add_project", { name: "New" });
    expect(result.isError).toBeUndefined();
  });

  it("unaffected tools: entity-scoped get_case passes through", async () => {
    vi.stubEnv("TESTRAIL_PROJECT_IDS", "5");
    mockTestRailRequest.mockResolvedValue({ id: 1, title: "Test" });
    const server = createServer(config);

    const result = await callTool(server, "get_case", { case_id: 1 });
    expect(result.isError).toBeUndefined();
  });

  it("no scope: no enforcement at all", async () => {
    // TESTRAIL_PROJECT_IDS is not set
    mockTestRailPaginatedRequest.mockResolvedValue([]);
    const server = createServer(config);

    const result = await callTool(server, "get_runs", { project_id: 99 });
    expect(result.isError).toBeUndefined();
  });
});
