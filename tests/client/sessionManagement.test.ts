import { describe, it, expect, beforeEach, vi } from "vitest";
import type { TestRailConfig } from "../../src/types.js";

const mockReadFileSync = vi.fn();
const mockStatSync = vi.fn();
vi.mock("node:fs", () => ({
  readFileSync: mockReadFileSync,
  statSync: mockStatSync,
}));

const mockFetch = vi.fn();
vi.mock("node-fetch", () => ({ default: mockFetch }));
vi.mock("fetch-cookie", () => ({ default: () => mockFetch }));

const {
  ensureSession,
  checkExistingSession,
  performSsoLogin,
  reloadCookiesIfChanged,
  _resetState,
  parseCookieFile,
} = await import("../../src/client.js");

function makeConfig(overrides: Partial<TestRailConfig> = {}): TestRailConfig {
  return {
    baseUrl: "https://testrail.example.com",
    email: "user@example.com",
    credential: "abc123",
    cookiePath: "/tmp/cookies.txt",
    ...overrides,
  };
}

// Helper: set up cookie file mock to produce a jar with tr_session
function setupCookieFileMock(cookies: string) {
  mockReadFileSync.mockReturnValue(cookies);
  mockStatSync.mockReturnValue({ mtimeMs: 100 });
}

const TR_SESSION_COOKIE =
  ".example.com\tTRUE\t/\tTRUE\t0\ttr_session\tsession_value\n";
const SSO_COOKIE =
  ".example.com\tTRUE\t/\tTRUE\t0\tsso_token\tsso_value\n";

describe("ensureSession", () => {
  beforeEach(() => {
    _resetState();
    mockFetch.mockReset();
    mockReadFileSync.mockReset();
    mockStatSync.mockReset();
  });

  it("skips when no cookiePath", async () => {
    await ensureSession(makeConfig({ cookiePath: null }));
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("skips when cookie file has not changed", async () => {
    // First call: load cookies
    setupCookieFileMock(TR_SESSION_COOKIE);
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue('{"id":1}'),
      headers: { get: () => null },
    });
    await ensureSession(makeConfig());

    // Second call: same mtime, should skip
    mockFetch.mockReset();
    await ensureSession(makeConfig());
    // No additional fetch calls for session check
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("performs SSO login when no tr_session cookie exists", async () => {
    setupCookieFileMock(SSO_COOKIE);
    // checkExistingSession -> no tr_session
    // performSsoLogin -> first call returns HTML with form
    mockFetch
      .mockResolvedValueOnce({
        ok: true, status: 200, url: "https://idp.example.com",
        text: vi.fn().mockResolvedValue('<form action="https://testrail.example.com/auth/acs"><input name="SAMLResponse" value="data" /></form>'),
        headers: { get: () => null },
      })
      .mockResolvedValueOnce({
        ok: true, status: 200,
        text: vi.fn().mockResolvedValue("<html>Dashboard</html>"),
        headers: { get: () => null },
      });
    await ensureSession(makeConfig());
    // Should have called fetch for SSO flow
    expect(mockFetch).toHaveBeenCalled();
  });
});

describe("checkExistingSession", () => {
  beforeEach(() => {
    _resetState();
    mockFetch.mockReset();
    mockReadFileSync.mockReset();
    mockStatSync.mockReset();
  });

  it("returns false when no cookieJar exists", async () => {
    const result = await checkExistingSession(makeConfig());
    expect(result).toBe(false);
  });

  it("returns false when no tr_session cookie in jar", async () => {
    // Load a jar without tr_session
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());
    const result = await checkExistingSession(makeConfig());
    expect(result).toBe(false);
    // Should not have called fetch
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("validates tr_session via API call when cookie exists", async () => {
    setupCookieFileMock(
      ".testrail.example.com\tTRUE\t/\tTRUE\t0\ttr_session\tsession123\n",
    );
    await reloadCookiesIfChanged(makeConfig());
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue('{"id":1,"name":"User"}'),
      headers: { get: () => null },
    });
    const result = await checkExistingSession(makeConfig());
    expect(result).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("get_current_user");
  });

  it("returns false when API call fails", async () => {
    setupCookieFileMock(
      ".testrail.example.com\tTRUE\t/\tTRUE\t0\ttr_session\texpired\n",
    );
    await reloadCookiesIfChanged(makeConfig());
    mockFetch.mockResolvedValue({
      ok: false, status: 401,
      text: vi.fn().mockResolvedValue("Unauthorized"),
      headers: { get: () => null },
    });
    const result = await checkExistingSession(makeConfig());
    expect(result).toBe(false);
  });
});

describe("performSsoLogin", () => {
  beforeEach(() => {
    _resetState();
    mockFetch.mockReset();
    mockReadFileSync.mockReset();
    mockStatSync.mockReset();
  });

  it("returns false when no form found in IDP response", async () => {
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());

    mockFetch.mockResolvedValue({
      ok: true, status: 200, url: "https://idp.example.com",
      text: vi.fn().mockResolvedValue("<html>no form here</html>"),
      headers: { get: () => null },
    });
    const result = await performSsoLogin(makeConfig());
    expect(result).toBe(false);
  });

  it("returns true when landing directly on dashboard", async () => {
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());

    mockFetch.mockResolvedValue({
      ok: true, status: 200, url: "https://testrail.example.com/dashboard",
      text: vi.fn().mockResolvedValue("<html>Dashboard</html>"),
      headers: { get: () => null },
    });
    const result = await performSsoLogin(makeConfig());
    expect(result).toBe(true);
  });

  it("posts SAML form when found in IDP response", async () => {
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());

    mockFetch
      .mockResolvedValueOnce({
        ok: true, status: 200, url: "https://idp.example.com",
        text: vi.fn().mockResolvedValue(
          '<form action="https://testrail.example.com/auth/acs"><input name="SAMLResponse" value="saml_data" /><input name="RelayState" value="relay" /></form>',
        ),
        headers: { get: () => null },
      })
      .mockResolvedValueOnce({
        ok: true, status: 200,
        text: vi.fn().mockResolvedValue("<html>done</html>"),
        headers: { get: () => null },
      });

    await performSsoLogin(makeConfig());
    // Second call should be POST to ACS endpoint
    expect(mockFetch).toHaveBeenCalledTimes(2);
    const secondCall = mockFetch.mock.calls[1];
    expect(secondCall[0]).toBe("https://testrail.example.com/auth/acs");
    expect(secondCall[1].method).toBe("POST");
  });

  it("returns false on fetch error", async () => {
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());

    mockFetch.mockRejectedValue(new Error("network error"));
    const result = await performSsoLogin(makeConfig());
    expect(result).toBe(false);
  });
});

describe("reloadCookiesIfChanged", () => {
  beforeEach(() => {
    _resetState();
    mockFetch.mockReset();
    mockReadFileSync.mockReset();
    mockStatSync.mockReset();
  });

  it("does nothing when no cookiePath", async () => {
    await reloadCookiesIfChanged(makeConfig({ cookiePath: null }));
    expect(mockStatSync).not.toHaveBeenCalled();
  });

  it("loads cookies on first call", async () => {
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());
    expect(mockReadFileSync).toHaveBeenCalled();
  });

  it("skips reload when mtime unchanged", async () => {
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());
    mockReadFileSync.mockClear();
    // Same mtime = no reload
    await reloadCookiesIfChanged(makeConfig());
    expect(mockReadFileSync).not.toHaveBeenCalled();
  });

  it("reloads when mtime changes", async () => {
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());
    mockReadFileSync.mockClear();
    // Change mtime
    mockStatSync.mockReturnValue({ mtimeMs: 200 });
    mockReadFileSync.mockReturnValue(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());
    expect(mockReadFileSync).toHaveBeenCalled();
  });

  it("clears jar on file deletion", async () => {
    setupCookieFileMock(SSO_COOKIE);
    await reloadCookiesIfChanged(makeConfig());
    // File deleted → statSync throws
    mockStatSync.mockImplementation(() => { throw new Error("ENOENT"); });
    await reloadCookiesIfChanged(makeConfig());
    // After deletion, checkExistingSession should return false (no jar)
    const result = await checkExistingSession(makeConfig());
    expect(result).toBe(false);
  });
});
