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
const { createServer } = await import("../../src/index.js");

const mockTestRailRequest = clientMock.testRailRequest as ReturnType<typeof vi.fn>;

const config: TestRailConfig = {
  baseUrl: "https://example.testrail.io",
  email: "user@example.com",
  credential: "abc123",
  cookiePath: null,
};

describe("createServer", () => {
  beforeEach(() => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_TOOLS", "");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "");
    vi.stubEnv("TESTRAIL_DENIED_TOOLS_REGEX", "");
    mockTestRailRequest.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns a Server instance", () => {
    const server = createServer(config);
    expect(server).toBeDefined();
    expect(typeof server.connect).toBe("function");
  });

  it("server has setRequestHandler method", () => {
    const server = createServer(config);
    expect(typeof server.setRequestHandler).toBe("function");
  });

  it("server has close method", () => {
    const server = createServer(config);
    expect(typeof server.close).toBe("function");
  });

  it("creates server with tool filtering applied", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    const server = createServer(config);
    // Server should be created without errors with filtered tools
    expect(server).toBeDefined();
  });

  it("creates server with all tools enabled", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "all");
    const server = createServer(config);
    expect(server).toBeDefined();
  });

  it("creates server with read-only mode", () => {
    vi.stubEnv("TESTRAIL_TOOLSETS", "projects");
    vi.stubEnv("TESTRAIL_READ_ONLY_MODE", "true");
    const server = createServer(config);
    expect(server).toBeDefined();
  });
});
