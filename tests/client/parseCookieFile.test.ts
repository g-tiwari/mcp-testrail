import { describe, it, expect, beforeEach, vi } from "vitest";

// We need to mock fs before importing client
const mockReadFileSync = vi.fn();
vi.mock("node:fs", () => ({
  readFileSync: mockReadFileSync,
  statSync: vi.fn().mockReturnValue({ mtimeMs: 0 }),
}));

const mockFetch = vi.fn();
vi.mock("node-fetch", () => ({ default: mockFetch }));
vi.mock("fetch-cookie", () => ({ default: () => mockFetch }));

const { parseCookieFile } = await import("../../src/client.js");

const baseUrl = "https://testrail.example.com";

describe("parseCookieFile", () => {
  beforeEach(() => {
    mockReadFileSync.mockReset();
  });

  it("returns null on read error", () => {
    mockReadFileSync.mockImplementation(() => { throw new Error("ENOENT"); });
    expect(parseCookieFile("/nonexistent", baseUrl)).toBeNull();
  });

  it("parses Netscape format (7 tab-separated fields)", () => {
    mockReadFileSync.mockReturnValue(
      ".example.com\tTRUE\t/\tTRUE\t0\tsid\tabc123\n",
    );
    const jar = parseCookieFile("/tmp/cookies", baseUrl);
    expect(jar).not.toBeNull();
    const cookies = jar!.getCookiesSync("https://example.com");
    expect(cookies.length).toBeGreaterThanOrEqual(1);
    const sid = cookies.find((c) => c.key === "sid");
    expect(sid).toBeDefined();
    expect(sid!.value).toBe("abc123");
  });

  it("strips #HttpOnly_ prefix", () => {
    mockReadFileSync.mockReturnValue(
      "#HttpOnly_.example.com\tTRUE\t/\tTRUE\t0\thttponly_cookie\tvalue1\n",
    );
    const jar = parseCookieFile("/tmp/cookies", baseUrl);
    expect(jar).not.toBeNull();
    const cookies = jar!.getCookiesSync("https://example.com");
    const c = cookies.find((c) => c.key === "httponly_cookie");
    expect(c).toBeDefined();
    expect(c!.value).toBe("value1");
  });

  it("skips comments", () => {
    mockReadFileSync.mockReturnValue(
      "# Netscape HTTP Cookie File\n" +
      ".example.com\tTRUE\t/\tTRUE\t0\tname\tval\n",
    );
    const jar = parseCookieFile("/tmp/cookies", baseUrl);
    expect(jar).not.toBeNull();
    const cookies = jar!.getCookiesSync("https://example.com");
    expect(cookies.some((c) => c.key === "name")).toBe(true);
  });

  it("skips empty lines", () => {
    mockReadFileSync.mockReturnValue(
      "\n\n.example.com\tTRUE\t/\tTRUE\t0\tname\tval\n\n",
    );
    const jar = parseCookieFile("/tmp/cookies", baseUrl);
    expect(jar).not.toBeNull();
  });

  it("sets Secure attribute from flag", () => {
    mockReadFileSync.mockReturnValue(
      ".example.com\tTRUE\t/\tTRUE\t0\tsecure_cookie\tval\n",
    );
    const jar = parseCookieFile("/tmp/cookies", baseUrl);
    const cookies = jar!.getCookiesSync("https://example.com");
    const c = cookies.find((c) => c.key === "secure_cookie");
    expect(c).toBeDefined();
    expect(c!.secure).toBe(true);
  });

  it("sets Domain attribute from domain field", () => {
    mockReadFileSync.mockReturnValue(
      ".example.com\tTRUE\t/\tTRUE\t0\tdomain_cookie\tval\n",
    );
    const jar = parseCookieFile("/tmp/cookies", baseUrl);
    const cookies = jar!.getCookiesSync("https://example.com");
    const c = cookies.find((c) => c.key === "domain_cookie");
    expect(c).toBeDefined();
    expect(c!.domain).toBe("example.com");
  });

  it("sets Expires from timestamp", () => {
    const future = Math.floor(Date.now() / 1000) + 86400;
    mockReadFileSync.mockReturnValue(
      `.example.com\tTRUE\t/\tTRUE\t${future}\texpiring\tval\n`,
    );
    const jar = parseCookieFile("/tmp/cookies", baseUrl);
    const cookies = jar!.getCookiesSync("https://example.com");
    const c = cookies.find((c) => c.key === "expiring");
    expect(c).toBeDefined();
    expect(c!.expires).toBeInstanceOf(Date);
  });

  it("creates jar with rejectPublicSuffixes=false", () => {
    mockReadFileSync.mockReturnValue(
      ".corp.internal\tTRUE\t/\tTRUE\t0\tenter_cookie\tval\n",
    );
    // Should not throw despite enterprise domains that tough-cookie may treat as public suffixes
    const jar = parseCookieFile("/tmp/cookies", "https://sub.corp.internal");
    expect(jar).not.toBeNull();
  });

  it("handles non-secure cookies", () => {
    mockReadFileSync.mockReturnValue(
      ".example.com\tTRUE\t/\tFALSE\t0\thttp_cookie\tval\n",
    );
    const jar = parseCookieFile("/tmp/cookies", "http://example.com");
    const cookies = jar!.getCookiesSync("http://example.com");
    const c = cookies.find((c) => c.key === "http_cookie");
    expect(c).toBeDefined();
    expect(c!.secure).toBe(false);
  });

  it("handles cookies without leading dot in domain", () => {
    mockReadFileSync.mockReturnValue(
      "example.com\tFALSE\t/\tTRUE\t0\thost_cookie\tval\n",
    );
    const jar = parseCookieFile("/tmp/cookies", "https://example.com");
    expect(jar).not.toBeNull();
  });

  it("skips lines with fewer than 7 fields", () => {
    mockReadFileSync.mockReturnValue(
      "bad\tline\n" +
      ".example.com\tTRUE\t/\tTRUE\t0\tgood\tval\n",
    );
    const jar = parseCookieFile("/tmp/cookies", baseUrl);
    const cookies = jar!.getCookiesSync("https://example.com");
    expect(cookies.some((c) => c.key === "good")).toBe(true);
  });
});
