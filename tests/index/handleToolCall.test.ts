import { describe, it, expect, beforeEach, vi } from "vitest";
import type { TestRailConfig } from "../../src/types.js";

// Mock client module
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
const { handleToolCall } = await import("../../src/index.js");

const mockTestRailRequest = clientMock.testRailRequest as ReturnType<typeof vi.fn>;
const mockPaginatedRequest = clientMock.testRailPaginatedRequest as ReturnType<typeof vi.fn>;
const mockUploadAttachment = clientMock.uploadAttachment as ReturnType<typeof vi.fn>;

const config: TestRailConfig = {
  baseUrl: "https://example.testrail.io",
  email: "user@example.com",
  credential: "abc123",
  cookiePath: null,
};

describe("handleToolCall", () => {
  beforeEach(() => {
    mockTestRailRequest.mockReset();
    mockPaginatedRequest.mockReset();
    mockUploadAttachment.mockReset();
  });

  // Pattern 1: GET-by-ID
  describe("GET-by-ID pattern (get_project)", () => {
    it("calls testRailRequest with correct endpoint", async () => {
      mockTestRailRequest.mockResolvedValue({ id: 1, name: "Project" });
      const result = await handleToolCall(config, { name: "get_project", arguments: { project_id: 1 } });
      expect(mockTestRailRequest).toHaveBeenCalledWith(config, "GET", "get_project/1");
      expect(result.content[0].text).toContain('"id": 1');
    });

    it("coerces string project_id", async () => {
      mockTestRailRequest.mockResolvedValue({ id: 42 });
      await handleToolCall(config, { name: "get_project", arguments: { project_id: "42" } });
      expect(mockTestRailRequest).toHaveBeenCalledWith(config, "GET", "get_project/42");
    });
  });

  // Pattern 2: Paginated list
  describe("paginated-list pattern (get_projects)", () => {
    it("calls testRailPaginatedRequest", async () => {
      mockPaginatedRequest.mockResolvedValue({ items: [], offset: 0, limit: 250, size: 0, _links: { next: null, prev: null } });
      await handleToolCall(config, { name: "get_projects", arguments: {} });
      expect(mockPaginatedRequest).toHaveBeenCalledWith(
        config, "get_projects", "projects",
        expect.objectContaining({}),
      );
    });

    it("passes pagination params", async () => {
      mockPaginatedRequest.mockResolvedValue({ items: [], offset: 0, limit: 10, size: 0, _links: { next: null, prev: null } });
      await handleToolCall(config, { name: "get_projects", arguments: { limit: 10, offset: 5 } });
      expect(mockPaginatedRequest).toHaveBeenCalledWith(
        config, "get_projects", "projects",
        expect.objectContaining({ limit: 10, offset: 5 }),
      );
    });
  });

  // Pattern 3: POST-create
  describe("POST-create pattern (add_project)", () => {
    it("calls testRailRequest with POST and body", async () => {
      mockTestRailRequest.mockResolvedValue({ id: 99, name: "New" });
      await handleToolCall(config, { name: "add_project", arguments: { name: "New" } });
      expect(mockTestRailRequest).toHaveBeenCalledWith(
        config, "POST", "add_project",
        expect.objectContaining({ name: "New" }),
      );
    });
  });

  // Pattern 4: POST-delete (returns successResponse)
  describe("POST-delete pattern (delete_project)", () => {
    it("calls testRailRequest with POST and returns success", async () => {
      mockTestRailRequest.mockResolvedValue(undefined);
      const result = await handleToolCall(config, { name: "delete_project", arguments: { project_id: 1 } });
      expect(mockTestRailRequest).toHaveBeenCalledWith(config, "POST", "delete_project/1");
      expect(result.content[0].text).toContain('"success": true');
    });
  });

  // Pattern 5: Upload
  describe("upload pattern (add_attachment_to_case)", () => {
    it("calls uploadAttachment with correct params", async () => {
      mockUploadAttachment.mockResolvedValue({ attachment_id: 1 });
      const result = await handleToolCall(config, {
        name: "add_attachment_to_case",
        arguments: { case_id: 5, file_path: "/tmp/file.png" },
      });
      expect(mockUploadAttachment).toHaveBeenCalledWith(config, "add_attachment_to_case/5", "/tmp/file.png");
      expect(result.content[0].text).toContain("attachment_id");
    });
  });

  // Composite endpoint
  describe("composite endpoint (get_results_for_case)", () => {
    it("constructs endpoint with run_id and case_id", async () => {
      mockPaginatedRequest.mockResolvedValue({ items: [], offset: 0, limit: 250, size: 0, _links: { next: null, prev: null } });
      await handleToolCall(config, {
        name: "get_results_for_case",
        arguments: { run_id: 10, case_id: 20 },
      });
      expect(mockPaginatedRequest).toHaveBeenCalledWith(
        config, "get_results_for_case/10/20", "results",
        expect.anything(),
      );
    });
  });

  // Conditional endpoint (update_cases with suite_id)
  describe("conditional endpoint (update_cases)", () => {
    it("appends suite_id when provided", async () => {
      mockTestRailRequest.mockResolvedValue({});
      await handleToolCall(config, {
        name: "update_cases",
        arguments: { project_id: 1, suite_id: 2, case_ids: [10] },
      });
      expect(mockTestRailRequest).toHaveBeenCalledWith(
        config, "POST", "update_cases/1&suite_id=2",
        expect.objectContaining({ case_ids: [10] }),
      );
    });

    it("omits suite_id when not provided", async () => {
      mockTestRailRequest.mockResolvedValue({});
      await handleToolCall(config, {
        name: "update_cases",
        arguments: { project_id: 1, case_ids: [10] },
      });
      expect(mockTestRailRequest).toHaveBeenCalledWith(
        config, "POST", "update_cases/1",
        expect.objectContaining({ case_ids: [10] }),
      );
    });
  });

  // Unknown tool
  describe("unknown tool", () => {
    it("throws for unknown tool name", async () => {
      await expect(handleToolCall(config, { name: "nonexistent_tool", arguments: {} })).rejects.toThrow(
        "Unknown tool: nonexistent_tool",
      );
    });
  });

  // Additional handler patterns
  describe("additional handlers", () => {
    it("get_user_by_email passes email as query param", async () => {
      mockTestRailRequest.mockResolvedValue({ id: 1, email: "a@b.com" });
      await handleToolCall(config, { name: "get_user_by_email", arguments: { email: "a@b.com" } });
      expect(mockTestRailRequest).toHaveBeenCalledWith(
        config, "GET", "get_user_by_email", undefined, { email: "a@b.com" },
      );
    });

    it("get_users with project_id uses dynamic endpoint", async () => {
      mockPaginatedRequest.mockResolvedValue({ items: [], offset: 0, limit: 250, size: 0, _links: { next: null, prev: null } });
      await handleToolCall(config, { name: "get_users", arguments: { project_id: 5 } });
      expect(mockPaginatedRequest).toHaveBeenCalledWith(
        config, "get_users/5", "users",
        expect.anything(),
      );
    });

    it("get_users without project_id uses base endpoint", async () => {
      mockPaginatedRequest.mockResolvedValue({ items: [], offset: 0, limit: 250, size: 0, _links: { next: null, prev: null } });
      await handleToolCall(config, { name: "get_users", arguments: {} });
      expect(mockPaginatedRequest).toHaveBeenCalledWith(
        config, "get_users", "users",
        expect.anything(),
      );
    });

    it("add_plan_entry uses plan_id in endpoint", async () => {
      mockTestRailRequest.mockResolvedValue({ id: 1 });
      await handleToolCall(config, {
        name: "add_plan_entry",
        arguments: { plan_id: 10, suite_id: 1 },
      });
      expect(mockTestRailRequest).toHaveBeenCalledWith(
        config, "POST", "add_plan_entry/10",
        expect.objectContaining({ suite_id: 1 }),
      );
    });

    it("delete_plan_entry uses plan_id and entry_id", async () => {
      mockTestRailRequest.mockResolvedValue(undefined);
      await handleToolCall(config, {
        name: "delete_plan_entry",
        arguments: { plan_id: 10, entry_id: "uuid-abc" },
      });
      expect(mockTestRailRequest).toHaveBeenCalledWith(
        config, "POST", "delete_plan_entry/10/uuid-abc",
      );
    });

    it("close_run uses POST with no body", async () => {
      mockTestRailRequest.mockResolvedValue({ id: 1 });
      await handleToolCall(config, { name: "close_run", arguments: { run_id: 5 } });
      expect(mockTestRailRequest).toHaveBeenCalledWith(config, "POST", "close_run/5");
    });

    it("handles missing arguments gracefully (defaults to empty)", async () => {
      mockTestRailRequest.mockResolvedValue([]);
      await handleToolCall(config, { name: "get_case_fields" });
      expect(mockTestRailRequest).toHaveBeenCalledWith(config, "GET", "get_case_fields");
    });
  });
});
