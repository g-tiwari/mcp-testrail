import { describe, it, expect, beforeEach, vi } from "vitest";
import type { TestRailConfig } from "../../src/types.js";

const mockFetch = vi.fn();
vi.mock("node-fetch", () => ({ default: mockFetch }));
vi.mock("fetch-cookie", () => ({ default: () => mockFetch }));

const { testRailPaginatedRequest, _resetState } = await import("../../src/client.js");

function makeConfig(): TestRailConfig {
  return {
    baseUrl: "https://example.testrail.io",
    email: "user@example.com",
    credential: "abc123",
    cookiePath: null,
  };
}

function mockResponse(body: object) {
  return {
    ok: true,
    status: 200,
    text: vi.fn().mockResolvedValue(JSON.stringify(body)),
    headers: { get: () => null },
  };
}

describe("testRailPaginatedRequest", () => {
  beforeEach(() => {
    _resetState();
    mockFetch.mockReset();
  });

  it("extracts items by dataKey", async () => {
    mockFetch.mockResolvedValue(mockResponse({
      offset: 0, limit: 250, size: 2,
      _links: { next: null, prev: null },
      projects: [{ id: 1 }, { id: 2 }],
    }));
    const result = await testRailPaginatedRequest(makeConfig(), "get_projects", "projects");
    expect(result.items).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it("preserves pagination metadata", async () => {
    mockFetch.mockResolvedValue(mockResponse({
      offset: 10, limit: 50, size: 100,
      _links: { next: "/next", prev: "/prev" },
      projects: [{ id: 3 }],
    }));
    const result = await testRailPaginatedRequest(makeConfig(), "get_projects", "projects");
    expect(result.offset).toBe(10);
    expect(result.limit).toBe(50);
    expect(result.size).toBe(100);
    expect(result._links).toEqual({ next: "/next", prev: "/prev" });
  });

  it("wraps raw arrays in PaginatedResponse", async () => {
    mockFetch.mockResolvedValue(mockResponse([{ id: 1 }, { id: 2 }, { id: 3 }]));
    const result = await testRailPaginatedRequest(makeConfig(), "get_suites/1", "suites");
    expect(result.items).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(result.offset).toBe(0);
    expect(result.limit).toBe(3);
    expect(result.size).toBe(3);
    expect(result._links).toEqual({ next: null, prev: null });
  });

  it("defaults missing offset/limit/size", async () => {
    mockFetch.mockResolvedValue(mockResponse({ projects: [{ id: 1 }] }));
    const result = await testRailPaginatedRequest(makeConfig(), "get_projects", "projects");
    expect(result.offset).toBe(0);
    expect(result.limit).toBe(250);
    expect(result.size).toBe(0);
  });

  it("defaults missing _links", async () => {
    mockFetch.mockResolvedValue(mockResponse({ projects: [{ id: 1 }] }));
    const result = await testRailPaginatedRequest(makeConfig(), "get_projects", "projects");
    expect(result._links).toEqual({ next: null, prev: null });
  });

  it("defaults missing dataKey items to empty array", async () => {
    mockFetch.mockResolvedValue(mockResponse({ offset: 0, limit: 250, size: 0, _links: { next: null, prev: null } }));
    const result = await testRailPaginatedRequest(makeConfig(), "get_projects", "projects");
    expect(result.items).toEqual([]);
  });

  it("passes query params through to underlying request", async () => {
    mockFetch.mockResolvedValue(mockResponse({ projects: [] }));
    await testRailPaginatedRequest(makeConfig(), "get_projects", "projects", { limit: 10, offset: 5 });
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("limit=10");
    expect(calledUrl).toContain("offset=5");
  });
});
