import { describe, it, expect } from "vitest";
import {
  AddProjectSchema,
  UpdateProjectSchema,
  GetProjectsSchema,
  AddCaseSchema,
  UpdateCaseSchema,
  AddResultsBulkSchema,
  AddResultForCaseSchema,
  AddPlanSchema,
  AddDatasetSchema,
  AddSuiteSchema,
  AddRunSchema,
  AddMilestoneSchema,
  AddGroupSchema,
  AddSectionSchema,
  AddSharedStepSchema,
  AddVariableSchema,
  GetCasesSchema,
  GetRunsSchema,
  DeleteCasesBulkSchema,
  UpdateCasesBulkSchema,
} from "../../src/schemas.js";

describe("AddProjectSchema", () => {
  it("requires name", () => {
    expect(() => AddProjectSchema.parse({})).toThrow();
  });

  it("accepts valid project", () => {
    const result = AddProjectSchema.parse({ name: "My Project" });
    expect(result.name).toBe("My Project");
  });

  it("accepts optional fields", () => {
    const result = AddProjectSchema.parse({
      name: "P", announcement: "Hello", show_announcement: true, suite_mode: 1,
    });
    expect(result.announcement).toBe("Hello");
    expect(result.show_announcement).toBe(true);
    expect(result.suite_mode).toBe(1);
  });
});

describe("UpdateProjectSchema", () => {
  it("requires project_id", () => {
    expect(() => UpdateProjectSchema.parse({ name: "Test" })).toThrow();
  });

  it("all fields optional except project_id", () => {
    const result = UpdateProjectSchema.parse({ project_id: 1 });
    expect(result.project_id).toBe(1);
  });
});

describe("GetProjectsSchema", () => {
  it("accepts empty object", () => {
    expect(() => GetProjectsSchema.parse({})).not.toThrow();
  });

  it("coerces is_completed", () => {
    const result = GetProjectsSchema.parse({ is_completed: "1" });
    expect(result.is_completed).toBe(1);
  });
});

describe("AddCaseSchema", () => {
  it("requires section_id and title", () => {
    expect(() => AddCaseSchema.parse({})).toThrow();
    expect(() => AddCaseSchema.parse({ section_id: 1 })).toThrow();
  });

  it("accepts valid case", () => {
    const result = AddCaseSchema.parse({ section_id: 1, title: "Test Case" });
    expect(result.section_id).toBe(1);
    expect(result.title).toBe("Test Case");
  });

  it("uses passthrough for custom fields", () => {
    const result = AddCaseSchema.parse({
      section_id: 1, title: "TC",
      custom_steps: "Step 1", custom_expected: "Result 1",
    });
    expect((result as Record<string, unknown>).custom_steps).toBe("Step 1");
    expect((result as Record<string, unknown>).custom_expected).toBe("Result 1");
  });
});

describe("UpdateCaseSchema", () => {
  it("requires case_id", () => {
    expect(() => UpdateCaseSchema.parse({})).toThrow();
  });

  it("uses passthrough for custom fields", () => {
    const result = UpdateCaseSchema.parse({ case_id: 1, custom_field: "value" });
    expect((result as Record<string, unknown>).custom_field).toBe("value");
  });
});

describe("AddResultsBulkSchema", () => {
  it("requires run_id and results array", () => {
    expect(() => AddResultsBulkSchema.parse({})).toThrow();
  });

  it("accepts valid bulk results", () => {
    const result = AddResultsBulkSchema.parse({
      run_id: 1,
      results: [{ test_id: 100, status_id: 1 }],
    });
    expect(result.run_id).toBe(1);
    expect(result.results).toHaveLength(1);
    expect(result.results[0].test_id).toBe(100);
    expect(result.results[0].status_id).toBe(1);
  });

  it("results support passthrough for custom fields", () => {
    const result = AddResultsBulkSchema.parse({
      run_id: 1,
      results: [{ test_id: 1, status_id: 1, custom_field: "v" }],
    });
    expect((result.results[0] as Record<string, unknown>).custom_field).toBe("v");
  });
});

describe("AddResultForCaseSchema", () => {
  it("requires run_id, case_id, and status_id", () => {
    expect(() => AddResultForCaseSchema.parse({})).toThrow();
  });

  it("accepts valid result", () => {
    const result = AddResultForCaseSchema.parse({ run_id: 1, case_id: 2, status_id: 5 });
    expect(result.run_id).toBe(1);
    expect(result.case_id).toBe(2);
    expect(result.status_id).toBe(5);
  });
});

describe("AddPlanSchema", () => {
  it("requires project_id and name", () => {
    expect(() => AddPlanSchema.parse({})).toThrow();
  });

  it("accepts nested entries", () => {
    const result = AddPlanSchema.parse({
      project_id: 1, name: "Plan",
      entries: [{ suite_id: 1, name: "Entry 1" }],
    });
    expect(result.entries).toHaveLength(1);
    expect(result.entries![0].suite_id).toBe(1);
  });

  it("entries with runs", () => {
    const result = AddPlanSchema.parse({
      project_id: 1, name: "Plan",
      entries: [{
        suite_id: 1,
        runs: [{ config_ids: [1, 2], include_all: true }],
      }],
    });
    expect(result.entries![0].runs).toHaveLength(1);
  });
});

describe("AddDatasetSchema", () => {
  it("requires project_id, name, and variables array", () => {
    expect(() => AddDatasetSchema.parse({})).toThrow();
  });

  it("accepts valid dataset", () => {
    const result = AddDatasetSchema.parse({
      project_id: 1, name: "DS",
      variables: [{ id: 1, value: "val1" }],
    });
    expect(result.name).toBe("DS");
    expect(result.variables).toHaveLength(1);
  });
});

describe("AddSuiteSchema", () => {
  it("requires project_id and name", () => {
    expect(() => AddSuiteSchema.parse({})).toThrow();
    expect(() => AddSuiteSchema.parse({ project_id: 1 })).toThrow();
  });

  it("accepts valid suite", () => {
    const result = AddSuiteSchema.parse({ project_id: 1, name: "Suite" });
    expect(result.name).toBe("Suite");
  });
});

describe("AddRunSchema", () => {
  it("requires project_id and name", () => {
    expect(() => AddRunSchema.parse({})).toThrow();
  });

  it("accepts case_ids array", () => {
    const result = AddRunSchema.parse({
      project_id: 1, name: "Run", include_all: false, case_ids: [1, 2, 3],
    });
    expect(result.case_ids).toEqual([1, 2, 3]);
  });
});

describe("AddMilestoneSchema", () => {
  it("requires project_id and name", () => {
    expect(() => AddMilestoneSchema.parse({})).toThrow();
  });

  it("accepts timestamps", () => {
    const result = AddMilestoneSchema.parse({
      project_id: 1, name: "MS", due_on: 1234567890,
    });
    expect(result.due_on).toBe(1234567890);
  });
});

describe("AddGroupSchema", () => {
  it("requires name and user_ids", () => {
    expect(() => AddGroupSchema.parse({})).toThrow();
  });

  it("accepts valid group", () => {
    const result = AddGroupSchema.parse({ name: "QA", user_ids: [1, 2] });
    expect(result.user_ids).toEqual([1, 2]);
  });
});

describe("AddSectionSchema", () => {
  it("requires project_id and name", () => {
    expect(() => AddSectionSchema.parse({})).toThrow();
  });

  it("accepts parent_id", () => {
    const result = AddSectionSchema.parse({ project_id: 1, name: "Sec", parent_id: 5 });
    expect(result.parent_id).toBe(5);
  });
});

describe("AddSharedStepSchema", () => {
  it("requires project_id, title, and steps array", () => {
    expect(() => AddSharedStepSchema.parse({})).toThrow();
  });

  it("accepts valid shared step", () => {
    const result = AddSharedStepSchema.parse({
      project_id: 1, title: "Login",
      custom_steps_separated: [{ content: "Enter creds", expected: "Logged in" }],
    });
    expect(result.custom_steps_separated).toHaveLength(1);
  });
});

describe("AddVariableSchema", () => {
  it("requires project_id and name", () => {
    expect(() => AddVariableSchema.parse({})).toThrow();
  });

  it("accepts valid variable", () => {
    const result = AddVariableSchema.parse({ project_id: 1, name: "browser" });
    expect(result.name).toBe("browser");
  });
});

describe("GetCasesSchema", () => {
  it("requires project_id", () => {
    expect(() => GetCasesSchema.parse({})).toThrow();
  });

  it("accepts all filter fields", () => {
    const result = GetCasesSchema.parse({
      project_id: 1, suite_id: 2, limit: 50, offset: 0,
      created_after: 1000, status_id: "1,2", filter: "search term",
    });
    expect(result.filter).toBe("search term");
    expect(result.status_id).toBe("1,2");
  });
});

describe("GetRunsSchema", () => {
  it("accepts date filters", () => {
    const result = GetRunsSchema.parse({
      project_id: 1, created_after: 1000, is_completed: 1,
    });
    expect(result.is_completed).toBe(1);
  });
});

describe("DeleteCasesBulkSchema", () => {
  it("requires project_id and case_ids", () => {
    expect(() => DeleteCasesBulkSchema.parse({})).toThrow();
  });

  it("accepts array of case_ids", () => {
    const result = DeleteCasesBulkSchema.parse({ project_id: 1, case_ids: [10, 20] });
    expect(result.case_ids).toEqual([10, 20]);
  });
});

describe("UpdateCasesBulkSchema", () => {
  it("requires project_id and case_ids", () => {
    expect(() => UpdateCasesBulkSchema.parse({})).toThrow();
  });

  it("supports passthrough for custom fields", () => {
    const result = UpdateCasesBulkSchema.parse({
      project_id: 1, case_ids: [1], custom_field: "val",
    });
    expect((result as Record<string, unknown>).custom_field).toBe("val");
  });
});
