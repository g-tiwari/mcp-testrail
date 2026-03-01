import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { TestRailConfig } from "../../src/types.js";

// Mock node-fetch before importing client
const mockFetch = vi.fn();
vi.mock("node-fetch", () => ({ default: mockFetch }));
vi.mock("fetch-cookie", () => ({ default: () => mockFetch }));

// Must import after mocks are set up
const { testRailRequest, _resetState } = await import("../../src/client.js");

function makeConfig(overrides: Partial<TestRailConfig> = {}): TestRailConfig {
  return {
    baseUrl: "https://example.testrail.io",
    email: "user@example.com",
    credential: "abc123",
    cookiePath: null,
    ...overrides,
  };
}

function mockResponse(body: string | object, status = 200, headers: Record<string, string> = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(text),
    headers: { get: (key: string) => headers[key] ?? null },
  };
}

describe("testRailRequest", () => {
  beforeEach(() => {
    _resetState();
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("constructs correct URL with baseUrl + /index.php?/api/v2/ + endpoint", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_project/1");
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("https://example.testrail.io/index.php?/api/v2/get_project/1");
  });

  it("appends query params to URL", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_projects", undefined, { limit: 10, offset: 0 });
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("limit=10");
    expect(calledUrl).toContain("offset=0");
  });

  it("filters undefined query params", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_projects", undefined, { limit: 10, offset: undefined });
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("limit=10");
    expect(calledUrl).not.toContain("offset");
  });

  it("sends JSON body for POST requests", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    const body = { name: "Test Project" };
    await testRailRequest(makeConfig(), "POST", "add_project", body);
    const callArgs = mockFetch.mock.calls[0][1] as Record<string, unknown>;
    expect(callArgs.method).toBe("POST");
    expect(callArgs.body).toBe(JSON.stringify(body));
  });

  it("does not send body for GET requests", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_project/1", { name: "ignored" });
    const callArgs = mockFetch.mock.calls[0][1] as Record<string, unknown>;
    expect(callArgs.body).toBeUndefined();
  });

  it("parses JSON response", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 42, name: "My Project" }));
    const result = await testRailRequest(makeConfig(), "GET", "get_project/42");
    expect(result).toEqual({ id: 42, name: "My Project" });
  });

  it("returns undefined for empty response", async () => {
    mockFetch.mockResolvedValue(mockResponse(""));
    const result = await testRailRequest(makeConfig(), "POST", "delete_project/1");
    expect(result).toBeUndefined();
  });

  it("throws on non-OK response with status and body", async () => {
    mockFetch.mockResolvedValue(mockResponse('{"error":"Not found"}', 404));
    await expect(testRailRequest(makeConfig(), "GET", "get_project/999")).rejects.toThrow(
      'TestRail API error 404: {"error":"Not found"}',
    );
  });

  it("retries on 429 with exponential backoff", async () => {
    mockFetch
      .mockResolvedValueOnce(mockResponse("rate limited", 429))
      .mockResolvedValueOnce(mockResponse({ id: 1 }));

    // Speed up setTimeout to avoid real delays
    const origSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: () => void) => origSetTimeout(fn, 0)) as typeof setTimeout;

    try {
      const result = await testRailRequest(makeConfig(), "GET", "get_project/1");
      expect(result).toEqual({ id: 1 });
      expect(mockFetch).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.setTimeout = origSetTimeout;
    }
  });

  it("uses Retry-After header on 429", async () => {
    mockFetch
      .mockResolvedValueOnce(mockResponse("rate limited", 429, { "Retry-After": "2" }))
      .mockResolvedValueOnce(mockResponse({ id: 1 }));

    const origSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: () => void) => origSetTimeout(fn, 0)) as typeof setTimeout;

    try {
      const result = await testRailRequest(makeConfig(), "GET", "get_project/1");
      expect(result).toEqual({ id: 1 });
      expect(mockFetch).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.setTimeout = origSetTimeout;
    }
  });

  it("throws after max retries exhausted on 429", async () => {
    mockFetch.mockResolvedValue(mockResponse("rate limited", 429));

    // Use real timers but mock setTimeout to resolve immediately
    const origSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: () => void) => origSetTimeout(fn, 0)) as typeof setTimeout;

    try {
      await expect(testRailRequest(makeConfig(), "GET", "get_project/1")).rejects.toThrow(
        "TestRail API error 429: rate limited",
      );
      // 1 initial + 3 retries = 4 total calls
      expect(mockFetch).toHaveBeenCalledTimes(4);
    } finally {
      globalThis.setTimeout = origSetTimeout;
    }
  });

  it("includes Authorization header in request", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_project/1");
    const callArgs = mockFetch.mock.calls[0][1] as { headers: Record<string, string> };
    expect(callArgs.headers.Authorization).toMatch(/^Basic /);
  });

  it("includes Content-Type header", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_project/1");
    const callArgs = mockFetch.mock.calls[0][1] as { headers: Record<string, string> };
    expect(callArgs.headers["Content-Type"]).toBe("application/json");
  });

  it("sets redirect to follow", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_project/1");
    const callArgs = mockFetch.mock.calls[0][1] as Record<string, unknown>;
    expect(callArgs.redirect).toBe("follow");
  });

  it("handles boolean query params", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_projects", undefined, { is_completed: true });
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("is_completed=true");
  });

  it("handles string query params", async () => {
    mockFetch.mockResolvedValue(mockResponse({ id: 1 }));
    await testRailRequest(makeConfig(), "GET", "get_projects", undefined, { status_id: "1,2,3" });
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("status_id=1%2C2%2C3");
  });

  it("sends POST without body when body is undefined", async () => {
    mockFetch.mockResolvedValue(mockResponse(""));
    await testRailRequest(makeConfig(), "POST", "close_run/1");
    const callArgs = mockFetch.mock.calls[0][1] as Record<string, unknown>;
    expect(callArgs.method).toBe("POST");
    expect(callArgs.body).toBeUndefined();
  });
});
