import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { loadConfig } from "../../src/client.js";

describe("loadConfig", () => {
  beforeEach(() => {
    vi.stubEnv("TESTRAIL_URL", "https://example.testrail.io");
    vi.stubEnv("TESTRAIL_API_KEY", "abc123");
    vi.stubEnv("TESTRAIL_EMAIL", "user@example.com");
    vi.stubEnv("TESTRAIL_PASSWORD", "");
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("throws when TESTRAIL_URL is missing", () => {
    vi.stubEnv("TESTRAIL_URL", "");
    delete process.env.TESTRAIL_URL;
    expect(() => loadConfig()).toThrow("TESTRAIL_URL environment variable is required");
  });

  it("throws when no auth method is provided", () => {
    vi.stubEnv("TESTRAIL_API_KEY", "");
    delete process.env.TESTRAIL_API_KEY;
    vi.stubEnv("TESTRAIL_PASSWORD", "");
    delete process.env.TESTRAIL_PASSWORD;
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "");
    delete process.env.TESTRAIL_COOKIE_PATH;
    expect(() => loadConfig()).toThrow("Authentication required");
  });

  it("returns config with API key auth", () => {
    const config = loadConfig();
    expect(config.baseUrl).toBe("https://example.testrail.io");
    expect(config.email).toBe("user@example.com");
    expect(config.credential).toBe("abc123");
    expect(config.cookiePath).toBeNull();
  });

  it("API key takes precedence over password", () => {
    vi.stubEnv("TESTRAIL_API_KEY", "the-api-key");
    vi.stubEnv("TESTRAIL_PASSWORD", "the-password");
    const config = loadConfig();
    expect(config.credential).toBe("the-api-key");
  });

  it("falls back to password when API key is absent", () => {
    vi.stubEnv("TESTRAIL_API_KEY", "");
    delete process.env.TESTRAIL_API_KEY;
    vi.stubEnv("TESTRAIL_PASSWORD", "the-password");
    const config = loadConfig();
    expect(config.credential).toBe("the-password");
  });

  it("strips trailing slashes from baseUrl", () => {
    vi.stubEnv("TESTRAIL_URL", "https://example.testrail.io///");
    const config = loadConfig();
    expect(config.baseUrl).toBe("https://example.testrail.io");
  });

  it("expands ~ in cookie path", () => {
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "~/sso/cookies.txt");
    // Cookie path is sufficient auth, no API key needed
    vi.stubEnv("TESTRAIL_API_KEY", "");
    delete process.env.TESTRAIL_API_KEY;
    const config = loadConfig();
    expect(config.cookiePath).toContain("/sso/cookies.txt");
    expect(config.cookiePath).not.toContain("~");
  });

  it("uses absolute cookie path as-is", () => {
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "/tmp/cookies.txt");
    const config = loadConfig();
    expect(config.cookiePath).toBe("/tmp/cookies.txt");
  });

  it("email defaults to empty string when not set", () => {
    vi.stubEnv("TESTRAIL_EMAIL", "");
    delete process.env.TESTRAIL_EMAIL;
    const config = loadConfig();
    expect(config.email).toBe("");
  });

  it("cookie path alone is sufficient auth (no api key/password needed)", () => {
    vi.stubEnv("TESTRAIL_API_KEY", "");
    delete process.env.TESTRAIL_API_KEY;
    vi.stubEnv("TESTRAIL_PASSWORD", "");
    delete process.env.TESTRAIL_PASSWORD;
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "/tmp/cookies.txt");
    const config = loadConfig();
    expect(config.cookiePath).toBe("/tmp/cookies.txt");
    expect(config.credential).toBe("");
  });

  it("trims whitespace from cookie path", () => {
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "  /tmp/cookies.txt  ");
    const config = loadConfig();
    expect(config.cookiePath).toBe("/tmp/cookies.txt");
  });

  it("treats empty trimmed cookie path as null", () => {
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "   ");
    const config = loadConfig();
    expect(config.cookiePath).toBeNull();
  });

  it("credential is empty string when only cookie path is set", () => {
    vi.stubEnv("TESTRAIL_API_KEY", "");
    delete process.env.TESTRAIL_API_KEY;
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "/tmp/cookies.txt");
    const config = loadConfig();
    expect(config.credential).toBe("");
  });

  it("both cookie path and API key can be set together", () => {
    vi.stubEnv("TESTRAIL_COOKIE_PATH", "/tmp/cookies.txt");
    vi.stubEnv("TESTRAIL_API_KEY", "the-key");
    const config = loadConfig();
    expect(config.cookiePath).toBe("/tmp/cookies.txt");
    expect(config.credential).toBe("the-key");
  });

  it("handles URL with single trailing slash", () => {
    vi.stubEnv("TESTRAIL_URL", "https://example.testrail.io/");
    const config = loadConfig();
    expect(config.baseUrl).toBe("https://example.testrail.io");
  });
});
