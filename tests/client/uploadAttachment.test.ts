import { describe, it, expect, beforeEach, vi } from "vitest";
import type { TestRailConfig } from "../../src/types.js";

const mockFetch = vi.fn();
vi.mock("node-fetch", () => ({ default: mockFetch }));
vi.mock("fetch-cookie", () => ({ default: () => mockFetch }));

vi.mock("node:fs", () => ({
  readFileSync: vi.fn().mockReturnValue(Buffer.from("file-content")),
  statSync: vi.fn().mockReturnValue({ mtimeMs: 0 }),
}));

const { uploadAttachment, _resetState } = await import("../../src/client.js");

function makeConfig(overrides: Partial<TestRailConfig> = {}): TestRailConfig {
  return {
    baseUrl: "https://example.testrail.io",
    email: "user@example.com",
    credential: "abc123",
    cookiePath: null,
    ...overrides,
  };
}

describe("uploadAttachment", () => {
  beforeEach(() => {
    _resetState();
    mockFetch.mockReset();
  });

  it("reads file with readFileSync", async () => {
    const fs = await import("node:fs");
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue('{"attachment_id":1}'),
      headers: { get: () => null },
    });
    await uploadAttachment(makeConfig(), "add_attachment_to_case/1", "/tmp/test.png");
    expect(fs.readFileSync).toHaveBeenCalledWith("/tmp/test.png");
  });

  it("includes multipart boundary in Content-Type", async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue('{"attachment_id":1}'),
      headers: { get: () => null },
    });
    await uploadAttachment(makeConfig(), "add_attachment_to_case/1", "/tmp/test.png");
    const callArgs = mockFetch.mock.calls[0][1] as { headers: Record<string, string> };
    expect(callArgs.headers["Content-Type"]).toMatch(/^multipart\/form-data; boundary=/);
  });

  it("includes auth header when credentials are set", async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue('{"attachment_id":1}'),
      headers: { get: () => null },
    });
    await uploadAttachment(makeConfig(), "add_attachment_to_case/1", "/tmp/test.png");
    const callArgs = mockFetch.mock.calls[0][1] as { headers: Record<string, string> };
    expect(callArgs.headers.Authorization).toMatch(/^Basic /);
  });

  it("omits auth header when credentials are empty", async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue('{"attachment_id":1}'),
      headers: { get: () => null },
    });
    await uploadAttachment(makeConfig({ email: "", credential: "" }), "add_attachment_to_case/1", "/tmp/test.png");
    const callArgs = mockFetch.mock.calls[0][1] as { headers: Record<string, string> };
    expect(callArgs.headers.Authorization).toBeUndefined();
  });

  it("throws on non-OK response", async () => {
    mockFetch.mockResolvedValue({
      ok: false, status: 403,
      text: vi.fn().mockResolvedValue("Forbidden"),
      headers: { get: () => null },
    });
    await expect(uploadAttachment(makeConfig(), "add_attachment_to_case/1", "/tmp/test.png")).rejects.toThrow(
      "TestRail upload error 403: Forbidden",
    );
  });

  it("returns {success: true} for empty response", async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue(""),
      headers: { get: () => null },
    });
    const result = await uploadAttachment(makeConfig(), "add_attachment_to_case/1", "/tmp/test.png");
    expect(result).toEqual({ success: true });
  });

  it("parses JSON response when present", async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue('{"attachment_id":42}'),
      headers: { get: () => null },
    });
    const result = await uploadAttachment(makeConfig(), "add_attachment_to_case/1", "/tmp/test.png");
    expect(result).toEqual({ attachment_id: 42 });
  });

  it("constructs correct URL", async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200,
      text: vi.fn().mockResolvedValue('{"attachment_id":1}'),
      headers: { get: () => null },
    });
    await uploadAttachment(makeConfig(), "add_attachment_to_case/99", "/tmp/test.png");
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toBe("https://example.testrail.io/index.php?/api/v2/add_attachment_to_case/99");
  });
});
