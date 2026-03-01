import { describe, it, expect } from "vitest";
import {
  ProjectIdSchema,
  PaginationSchema,
  AddCaseSchema,
  AddResultSchema,
  GetProjectsSchema,
  RunIdSchema,
  AddRunSchema,
} from "../../src/schemas.js";

describe("number coercion", () => {
  it('coerces string "123" to number 123 for project_id', () => {
    const result = ProjectIdSchema.parse({ project_id: "123" });
    expect(result.project_id).toBe(123);
    expect(typeof result.project_id).toBe("number");
  });

  it("rejects non-numeric string for project_id", () => {
    expect(() => ProjectIdSchema.parse({ project_id: "abc" })).toThrow();
  });

  it('coerces string "0" to number 0', () => {
    const result = PaginationSchema.parse({ offset: "0" });
    expect(result.offset).toBe(0);
  });

  it("coerces run_id from string", () => {
    const result = RunIdSchema.parse({ run_id: "42" });
    expect(result.run_id).toBe(42);
  });

  it("coerces is_completed from string", () => {
    const result = GetProjectsSchema.parse({ is_completed: "1" });
    expect(result.is_completed).toBe(1);
  });

  it("coerces nested suite_id in AddRunSchema", () => {
    const result = AddRunSchema.parse({ project_id: "1", name: "Run", suite_id: "5" });
    expect(result.suite_id).toBe(5);
  });

  it("coerces array elements in case_ids", () => {
    const result = AddRunSchema.parse({
      project_id: 1, name: "Run", case_ids: ["1", "2", "3"],
    });
    expect(result.case_ids).toEqual([1, 2, 3]);
  });
});

describe("passthrough preservation", () => {
  it("preserves extra fields on AddCaseSchema", () => {
    const result = AddCaseSchema.parse({
      section_id: 1, title: "Test",
      custom_preconds: "Setup step",
      custom_steps: "Step 1\nStep 2",
    });
    const r = result as Record<string, unknown>;
    expect(r.custom_preconds).toBe("Setup step");
    expect(r.custom_steps).toBe("Step 1\nStep 2");
  });

  it("preserves extra fields on AddResultSchema", () => {
    const result = AddResultSchema.parse({
      test_id: 1, status_id: 1,
      custom_log: "log data",
    });
    const r = result as Record<string, unknown>;
    expect(r.custom_log).toBe("log data");
  });

  it("does not strip unknown fields from passthrough schemas", () => {
    const result = AddCaseSchema.parse({
      section_id: 1, title: "Test",
      completely_unknown_field: 42,
    });
    expect((result as Record<string, unknown>).completely_unknown_field).toBe(42);
  });
});
