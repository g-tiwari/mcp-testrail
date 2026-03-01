import { describe, it, expect } from "vitest";
import {
  PaginationSchema,
  ProjectIdSchema,
  DateFilterSchema,
  StatusFilterSchema,
  SuiteIdSchema,
  RunIdSchema,
  CaseIdSchema,
  TestIdSchema,
  PlanIdSchema,
  MilestoneIdSchema,
  SectionIdSchema,
  ProjectSuiteSchema,
} from "../../src/schemas.js";

describe("PaginationSchema", () => {
  it("accepts empty object (all optional)", () => {
    expect(PaginationSchema.parse({})).toEqual({});
  });

  it("accepts valid limit and offset", () => {
    const result = PaginationSchema.parse({ limit: 50, offset: 10 });
    expect(result.limit).toBe(50);
    expect(result.offset).toBe(10);
  });

  it("coerces string limit to number", () => {
    const result = PaginationSchema.parse({ limit: "100" });
    expect(result.limit).toBe(100);
  });

  it("coerces string offset to number", () => {
    const result = PaginationSchema.parse({ offset: "25" });
    expect(result.offset).toBe(25);
  });
});

describe("ProjectIdSchema", () => {
  it("requires project_id", () => {
    expect(() => ProjectIdSchema.parse({})).toThrow();
  });

  it("coerces string to number", () => {
    const result = ProjectIdSchema.parse({ project_id: "42" });
    expect(result.project_id).toBe(42);
  });

  it("accepts number directly", () => {
    const result = ProjectIdSchema.parse({ project_id: 7 });
    expect(result.project_id).toBe(7);
  });

  it("rejects non-numeric string", () => {
    expect(() => ProjectIdSchema.parse({ project_id: "abc" })).toThrow();
  });
});

describe("DateFilterSchema", () => {
  it("accepts empty object (all optional)", () => {
    expect(DateFilterSchema.parse({})).toEqual({});
  });

  it("accepts all four timestamp fields", () => {
    const result = DateFilterSchema.parse({
      created_after: 1000, created_before: 2000,
      updated_after: 3000, updated_before: 4000,
    });
    expect(result.created_after).toBe(1000);
    expect(result.created_before).toBe(2000);
    expect(result.updated_after).toBe(3000);
    expect(result.updated_before).toBe(4000);
  });

  it("coerces string timestamps", () => {
    const result = DateFilterSchema.parse({ created_after: "12345" });
    expect(result.created_after).toBe(12345);
  });
});

describe("StatusFilterSchema", () => {
  it("accepts empty object", () => {
    expect(StatusFilterSchema.parse({})).toEqual({});
  });

  it("coerces number to string", () => {
    const result = StatusFilterSchema.parse({ status_id: 123 });
    expect(result.status_id).toBe("123");
  });

  it("accepts string directly", () => {
    const result = StatusFilterSchema.parse({ status_id: "1,2,3" });
    expect(result.status_id).toBe("1,2,3");
  });
});

describe("ID schemas", () => {
  it("SuiteIdSchema coerces string", () => {
    expect(SuiteIdSchema.parse({ suite_id: "5" }).suite_id).toBe(5);
  });

  it("RunIdSchema coerces string", () => {
    expect(RunIdSchema.parse({ run_id: "10" }).run_id).toBe(10);
  });

  it("CaseIdSchema coerces string", () => {
    expect(CaseIdSchema.parse({ case_id: "20" }).case_id).toBe(20);
  });

  it("TestIdSchema coerces string", () => {
    expect(TestIdSchema.parse({ test_id: "30" }).test_id).toBe(30);
  });

  it("PlanIdSchema coerces string", () => {
    expect(PlanIdSchema.parse({ plan_id: "40" }).plan_id).toBe(40);
  });

  it("MilestoneIdSchema coerces string", () => {
    expect(MilestoneIdSchema.parse({ milestone_id: "50" }).milestone_id).toBe(50);
  });

  it("SectionIdSchema coerces string", () => {
    expect(SectionIdSchema.parse({ section_id: "60" }).section_id).toBe(60);
  });
});

describe("ProjectSuiteSchema", () => {
  it("requires project_id, suite_id is optional", () => {
    const result = ProjectSuiteSchema.parse({ project_id: 1 });
    expect(result.project_id).toBe(1);
    expect(result.suite_id).toBeUndefined();
  });

  it("accepts both project_id and suite_id", () => {
    const result = ProjectSuiteSchema.parse({ project_id: 1, suite_id: 2 });
    expect(result.project_id).toBe(1);
    expect(result.suite_id).toBe(2);
  });
});
