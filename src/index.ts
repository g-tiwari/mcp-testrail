#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { zodToJsonSchema } from "zod-to-json-schema";
import type { ZodTypeAny } from "zod";

import * as schemas from "./schemas.js";
import {
  loadConfig,
  testRailRequest,
  testRailPaginatedRequest,
  uploadAttachment,
} from "./client.js";
import type {
  TestRailConfig,
  ToolsetDefinition,
  ToolDefinition,
  ProjectScope,
} from "./types.js";

const SERVER_VERSION = "1.0.0";

// ================================================================
// SCHEMA CONVERTER
// ================================================================

function toJSONSchema(schema: ZodTypeAny): Record<string, unknown> {
  const jsonSchema = zodToJsonSchema(schema, { target: "openApi3" });
  // Remove $schema key for compatibility with some LLM clients
  if ("$schema" in jsonSchema) {
    const { $schema, ...rest } = jsonSchema as Record<string, unknown>;
    return rest;
  }
  return jsonSchema as Record<string, unknown>;
}

// ================================================================
// ALL TOOL DEFINITIONS (107 tools)
// ================================================================

export const allTools: ToolDefinition[] = [
  // ---- Projects ----
  { name: "get_project", description: "Get a project by ID", inputSchema: toJSONSchema(schemas.GetProjectSchema) },
  { name: "get_projects", description: "List all projects", inputSchema: toJSONSchema(schemas.GetProjectsSchema) },
  { name: "add_project", description: "Create a new project", inputSchema: toJSONSchema(schemas.AddProjectSchema) },
  { name: "update_project", description: "Update an existing project", inputSchema: toJSONSchema(schemas.UpdateProjectSchema) },
  { name: "delete_project", description: "Delete a project by ID", inputSchema: toJSONSchema(schemas.DeleteProjectSchema) },

  // ---- Suites ----
  { name: "get_suite", description: "Get a test suite by ID", inputSchema: toJSONSchema(schemas.GetSuiteSchema) },
  { name: "get_suites", description: "List suites for a project", inputSchema: toJSONSchema(schemas.GetSuitesSchema) },
  { name: "add_suite", description: "Create a test suite", inputSchema: toJSONSchema(schemas.AddSuiteSchema) },
  { name: "update_suite", description: "Update a test suite", inputSchema: toJSONSchema(schemas.UpdateSuiteSchema) },
  { name: "delete_suite", description: "Delete a test suite", inputSchema: toJSONSchema(schemas.DeleteSuiteSchema) },

  // ---- Sections ----
  { name: "get_section", description: "Get a section by ID", inputSchema: toJSONSchema(schemas.GetSectionSchema) },
  { name: "get_sections", description: "List sections in a project/suite", inputSchema: toJSONSchema(schemas.GetSectionsSchema) },
  { name: "add_section", description: "Create a section", inputSchema: toJSONSchema(schemas.AddSectionSchema) },
  { name: "move_section", description: "Move a section to a new parent", inputSchema: toJSONSchema(schemas.MoveSectionSchema) },
  { name: "update_section", description: "Update a section", inputSchema: toJSONSchema(schemas.UpdateSectionSchema) },
  { name: "delete_section", description: "Delete a section", inputSchema: toJSONSchema(schemas.DeleteSectionSchema) },

  // ---- Cases ----
  { name: "get_case", description: "Get a test case by ID", inputSchema: toJSONSchema(schemas.GetCaseSchema) },
  { name: "get_cases", description: "List test cases with filters", inputSchema: toJSONSchema(schemas.GetCasesSchema) },
  { name: "get_history_for_case", description: "Get change history for a case", inputSchema: toJSONSchema(schemas.GetHistoryForCaseSchema) },
  { name: "add_case", description: "Create a test case in a section", inputSchema: toJSONSchema(schemas.AddCaseSchema) },
  { name: "update_case", description: "Update a test case", inputSchema: toJSONSchema(schemas.UpdateCaseSchema) },
  { name: "update_cases", description: "Bulk update multiple test cases", inputSchema: toJSONSchema(schemas.UpdateCasesBulkSchema) },
  { name: "delete_case", description: "Delete a test case", inputSchema: toJSONSchema(schemas.DeleteCaseSchema) },
  { name: "delete_cases", description: "Bulk delete multiple test cases", inputSchema: toJSONSchema(schemas.DeleteCasesBulkSchema) },
  { name: "copy_cases_to_section", description: "Copy cases to another section", inputSchema: toJSONSchema(schemas.CopyCasesToSectionSchema) },
  { name: "move_cases_to_section", description: "Move cases to another section", inputSchema: toJSONSchema(schemas.MoveCasesToSectionSchema) },

  // ---- Case Fields & Types ----
  { name: "get_case_fields", description: "List available case fields", inputSchema: toJSONSchema(schemas.GetCaseFieldsSchema) },
  { name: "add_case_field", description: "Create a custom case field", inputSchema: toJSONSchema(schemas.AddCaseFieldSchema) },
  { name: "get_case_types", description: "List available case types", inputSchema: toJSONSchema(schemas.GetCaseTypesSchema) },

  // ---- Runs ----
  { name: "get_run", description: "Get a test run by ID", inputSchema: toJSONSchema(schemas.GetRunSchema) },
  { name: "get_runs", description: "List test runs for a project", inputSchema: toJSONSchema(schemas.GetRunsSchema) },
  { name: "add_run", description: "Create a test run", inputSchema: toJSONSchema(schemas.AddRunSchema) },
  { name: "update_run", description: "Update a test run", inputSchema: toJSONSchema(schemas.UpdateRunSchema) },
  { name: "close_run", description: "Close a test run", inputSchema: toJSONSchema(schemas.CloseRunSchema) },
  { name: "delete_run", description: "Delete a test run", inputSchema: toJSONSchema(schemas.DeleteRunSchema) },

  // ---- Tests ----
  { name: "get_test", description: "Get a test by ID", inputSchema: toJSONSchema(schemas.GetTestSchema) },
  { name: "get_tests", description: "List tests in a run", inputSchema: toJSONSchema(schemas.GetTestsSchema) },

  // ---- Results ----
  { name: "get_results", description: "Get results for a test", inputSchema: toJSONSchema(schemas.GetResultsSchema) },
  { name: "get_results_for_case", description: "Get results for a case in a run", inputSchema: toJSONSchema(schemas.GetResultsForCaseSchema) },
  { name: "get_results_for_run", description: "Get all results for a run", inputSchema: toJSONSchema(schemas.GetResultsForRunSchema) },
  { name: "add_result", description: "Add a result for a test", inputSchema: toJSONSchema(schemas.AddResultSchema) },
  { name: "add_result_for_case", description: "Add a result for a case in a run", inputSchema: toJSONSchema(schemas.AddResultForCaseSchema) },
  { name: "add_results", description: "Bulk add results for a run", inputSchema: toJSONSchema(schemas.AddResultsBulkSchema) },
  { name: "add_results_for_cases", description: "Bulk add results by case for a run", inputSchema: toJSONSchema(schemas.AddResultsForCasesBulkSchema) },

  // ---- Result Fields ----
  { name: "get_result_fields", description: "List available result fields", inputSchema: toJSONSchema(schemas.GetResultFieldsSchema) },

  // ---- Plans ----
  { name: "get_plan", description: "Get a test plan by ID", inputSchema: toJSONSchema(schemas.GetPlanSchema) },
  { name: "get_plans", description: "List test plans for a project", inputSchema: toJSONSchema(schemas.GetPlansSchema) },
  { name: "add_plan", description: "Create a test plan", inputSchema: toJSONSchema(schemas.AddPlanSchema) },
  { name: "add_plan_entry", description: "Add a suite entry to a plan", inputSchema: toJSONSchema(schemas.AddPlanEntrySchema) },
  { name: "add_run_to_plan_entry", description: "Add a run to a plan entry", inputSchema: toJSONSchema(schemas.AddRunToPlanEntrySchema) },
  { name: "update_plan", description: "Update a test plan", inputSchema: toJSONSchema(schemas.UpdatePlanSchema) },
  { name: "update_plan_entry", description: "Update a plan entry", inputSchema: toJSONSchema(schemas.UpdatePlanEntrySchema) },
  { name: "update_run_in_plan_entry", description: "Update a run in a plan entry", inputSchema: toJSONSchema(schemas.UpdateRunInPlanEntrySchema) },
  { name: "close_plan", description: "Close a test plan", inputSchema: toJSONSchema(schemas.ClosePlanSchema) },
  { name: "delete_plan", description: "Delete a test plan", inputSchema: toJSONSchema(schemas.DeletePlanSchema) },
  { name: "delete_plan_entry", description: "Delete a plan entry", inputSchema: toJSONSchema(schemas.DeletePlanEntrySchema) },
  { name: "delete_run_from_plan_entry", description: "Delete a run from a plan entry", inputSchema: toJSONSchema(schemas.DeleteRunFromPlanEntrySchema) },

  // ---- Milestones ----
  { name: "get_milestone", description: "Get a milestone by ID", inputSchema: toJSONSchema(schemas.GetMilestoneSchema) },
  { name: "get_milestones", description: "List milestones for a project", inputSchema: toJSONSchema(schemas.GetMilestonesSchema) },
  { name: "add_milestone", description: "Create a milestone", inputSchema: toJSONSchema(schemas.AddMilestoneSchema) },
  { name: "update_milestone", description: "Update a milestone", inputSchema: toJSONSchema(schemas.UpdateMilestoneSchema) },
  { name: "delete_milestone", description: "Delete a milestone", inputSchema: toJSONSchema(schemas.DeleteMilestoneSchema) },

  // ---- Users & Roles ----
  { name: "get_user", description: "Get a user by ID", inputSchema: toJSONSchema(schemas.GetUserSchema) },
  { name: "get_current_user", description: "Get the authenticated user", inputSchema: toJSONSchema(schemas.GetCurrentUserSchema) },
  { name: "get_user_by_email", description: "Find a user by email", inputSchema: toJSONSchema(schemas.GetUserByEmailSchema) },
  { name: "get_users", description: "List users", inputSchema: toJSONSchema(schemas.GetUsersSchema) },
  { name: "get_roles", description: "List available user roles", inputSchema: toJSONSchema(schemas.GetRolesSchema) },

  // ---- Groups ----
  { name: "get_group", description: "Get a group by ID", inputSchema: toJSONSchema(schemas.GetGroupSchema) },
  { name: "get_groups", description: "List all groups", inputSchema: toJSONSchema(schemas.GetGroupsSchema) },
  { name: "add_group", description: "Create a user group", inputSchema: toJSONSchema(schemas.AddGroupSchema) },
  { name: "update_group", description: "Update a user group", inputSchema: toJSONSchema(schemas.UpdateGroupSchema) },
  { name: "delete_group", description: "Delete a user group", inputSchema: toJSONSchema(schemas.DeleteGroupSchema) },

  // ---- Attachments ----
  { name: "add_attachment_to_plan", description: "Attach a file to a test plan", inputSchema: toJSONSchema(schemas.AddAttachmentToPlanSchema) },
  { name: "add_attachment_to_result", description: "Attach a file to a result", inputSchema: toJSONSchema(schemas.AddAttachmentToResultSchema) },
  { name: "add_attachment_to_run", description: "Attach a file to a run", inputSchema: toJSONSchema(schemas.AddAttachmentToRunSchema) },
  { name: "add_attachment_to_case", description: "Attach a file to a case", inputSchema: toJSONSchema(schemas.AddAttachmentToCaseSchema) },
  { name: "get_attachments_for_case", description: "List attachments for a case", inputSchema: toJSONSchema(schemas.GetAttachmentsForCaseSchema) },
  { name: "get_attachments_for_run", description: "List attachments for a run", inputSchema: toJSONSchema(schemas.GetAttachmentsForRunSchema) },
  { name: "get_attachment", description: "Get attachment metadata by ID", inputSchema: toJSONSchema(schemas.GetAttachmentSchema) },
  { name: "delete_attachment", description: "Delete an attachment", inputSchema: toJSONSchema(schemas.DeleteAttachmentSchema) },

  // ---- Configurations ----
  { name: "get_configs", description: "List configurations for a project", inputSchema: toJSONSchema(schemas.GetConfigsSchema) },
  { name: "add_config_group", description: "Create a configuration group", inputSchema: toJSONSchema(schemas.AddConfigGroupSchema) },
  { name: "add_config", description: "Add a config to a group", inputSchema: toJSONSchema(schemas.AddConfigSchema) },
  { name: "update_config_group", description: "Update a configuration group", inputSchema: toJSONSchema(schemas.UpdateConfigGroupSchema) },
  { name: "update_config", description: "Update a configuration", inputSchema: toJSONSchema(schemas.UpdateConfigSchema) },
  { name: "delete_config_group", description: "Delete a configuration group", inputSchema: toJSONSchema(schemas.DeleteConfigGroupSchema) },
  { name: "delete_config", description: "Delete a configuration", inputSchema: toJSONSchema(schemas.DeleteConfigSchema) },

  // ---- Metadata ----
  { name: "get_priorities", description: "List available priorities", inputSchema: toJSONSchema(schemas.GetPrioritiesSchema) },
  { name: "get_statuses", description: "List available test statuses", inputSchema: toJSONSchema(schemas.GetStatusesSchema) },
  { name: "get_case_statuses", description: "List available case statuses", inputSchema: toJSONSchema(schemas.GetCaseStatusesSchema) },
  { name: "get_templates", description: "List templates for a project", inputSchema: toJSONSchema(schemas.GetTemplatesSchema) },

  // ---- Reports ----
  { name: "get_reports", description: "List reports for a project", inputSchema: toJSONSchema(schemas.GetReportsSchema) },
  { name: "run_report", description: "Execute a report template", inputSchema: toJSONSchema(schemas.RunReportSchema) },

  // ---- Shared Steps ----
  { name: "get_shared_step", description: "Get a shared step by ID", inputSchema: toJSONSchema(schemas.GetSharedStepSchema) },
  { name: "get_shared_steps", description: "List shared steps for a project", inputSchema: toJSONSchema(schemas.GetSharedStepsSchema) },
  { name: "add_shared_step", description: "Create a shared step", inputSchema: toJSONSchema(schemas.AddSharedStepSchema) },
  { name: "update_shared_step", description: "Update a shared step", inputSchema: toJSONSchema(schemas.UpdateSharedStepSchema) },
  { name: "delete_shared_step", description: "Delete a shared step", inputSchema: toJSONSchema(schemas.DeleteSharedStepSchema) },

  // ---- Variables ----
  { name: "get_variables", description: "List variables for a project", inputSchema: toJSONSchema(schemas.GetVariablesSchema) },
  { name: "add_variable", description: "Create a variable", inputSchema: toJSONSchema(schemas.AddVariableSchema) },
  { name: "update_variable", description: "Update a variable", inputSchema: toJSONSchema(schemas.UpdateVariableSchema) },
  { name: "delete_variable", description: "Delete a variable", inputSchema: toJSONSchema(schemas.DeleteVariableSchema) },

  // ---- Datasets ----
  { name: "get_dataset", description: "Get a dataset by ID", inputSchema: toJSONSchema(schemas.GetDatasetSchema) },
  { name: "get_datasets", description: "List datasets for a project", inputSchema: toJSONSchema(schemas.GetDatasetsSchema) },
  { name: "add_dataset", description: "Create a dataset", inputSchema: toJSONSchema(schemas.AddDatasetSchema) },
  { name: "update_dataset", description: "Update a dataset", inputSchema: toJSONSchema(schemas.UpdateDatasetSchema) },
  { name: "delete_dataset", description: "Delete a dataset", inputSchema: toJSONSchema(schemas.DeleteDatasetSchema) },
];

// ================================================================
// TOOLSET DEFINITIONS
// ================================================================

export const TOOLSET_DEFINITIONS: readonly ToolsetDefinition[] = [
  {
    id: "projects",
    isDefault: true,
    tools: new Set(["get_project", "get_projects", "add_project", "update_project", "delete_project"]),
  },
  {
    id: "suites",
    isDefault: true,
    tools: new Set(["get_suite", "get_suites", "add_suite", "update_suite", "delete_suite"]),
  },
  {
    id: "sections",
    isDefault: true,
    tools: new Set(["get_section", "get_sections", "add_section", "move_section", "update_section", "delete_section"]),
  },
  {
    id: "cases",
    isDefault: true,
    tools: new Set([
      "get_case", "get_cases", "get_history_for_case", "add_case", "update_case",
      "update_cases", "delete_case", "delete_cases", "copy_cases_to_section", "move_cases_to_section",
      "get_case_fields", "add_case_field", "get_case_types",
    ]),
  },
  {
    id: "runs",
    isDefault: true,
    tools: new Set(["get_run", "get_runs", "add_run", "update_run", "close_run", "delete_run"]),
  },
  {
    id: "tests",
    isDefault: true,
    tools: new Set(["get_test", "get_tests"]),
  },
  {
    id: "results",
    isDefault: true,
    tools: new Set([
      "get_results", "get_results_for_case", "get_results_for_run",
      "add_result", "add_result_for_case", "add_results", "add_results_for_cases",
      "get_result_fields",
    ]),
  },
  {
    id: "plans",
    isDefault: false,
    tools: new Set([
      "get_plan", "get_plans", "add_plan", "add_plan_entry", "add_run_to_plan_entry",
      "update_plan", "update_plan_entry", "update_run_in_plan_entry",
      "close_plan", "delete_plan", "delete_plan_entry", "delete_run_from_plan_entry",
    ]),
  },
  {
    id: "milestones",
    isDefault: false,
    tools: new Set(["get_milestone", "get_milestones", "add_milestone", "update_milestone", "delete_milestone"]),
  },
  {
    id: "users",
    isDefault: true,
    tools: new Set(["get_user", "get_current_user", "get_user_by_email", "get_users", "get_roles"]),
  },
  {
    id: "groups",
    isDefault: false,
    tools: new Set(["get_group", "get_groups", "add_group", "update_group", "delete_group"]),
  },
  {
    id: "attachments",
    isDefault: false,
    tools: new Set([
      "add_attachment_to_plan", "add_attachment_to_result", "add_attachment_to_run",
      "add_attachment_to_case", "get_attachments_for_case", "get_attachments_for_run",
      "get_attachment", "delete_attachment",
    ]),
  },
  {
    id: "configurations",
    isDefault: false,
    tools: new Set([
      "get_configs", "add_config_group", "add_config",
      "update_config_group", "update_config", "delete_config_group", "delete_config",
    ]),
  },
  {
    id: "metadata",
    isDefault: true,
    tools: new Set(["get_priorities", "get_statuses", "get_case_statuses", "get_templates"]),
  },
  {
    id: "reports",
    isDefault: false,
    tools: new Set(["get_reports", "run_report"]),
  },
  {
    id: "shared_steps",
    isDefault: false,
    tools: new Set(["get_shared_step", "get_shared_steps", "add_shared_step", "update_shared_step", "delete_shared_step"]),
  },
  {
    id: "variables",
    isDefault: false,
    tools: new Set(["get_variables", "add_variable", "update_variable", "delete_variable"]),
  },
  {
    id: "datasets",
    isDefault: false,
    tools: new Set(["get_dataset", "get_datasets", "add_dataset", "update_dataset", "delete_dataset"]),
  },
];

// ================================================================
// READ-ONLY TOOLS
// ================================================================

export const READ_ONLY_TOOLS = new Set([
  "get_project", "get_projects",
  "get_suite", "get_suites",
  "get_section", "get_sections",
  "get_case", "get_cases", "get_history_for_case",
  "get_case_fields", "get_case_types",
  "get_run", "get_runs",
  "get_test", "get_tests",
  "get_results", "get_results_for_case", "get_results_for_run",
  "get_result_fields",
  "get_plan", "get_plans",
  "get_milestone", "get_milestones",
  "get_user", "get_current_user", "get_user_by_email", "get_users", "get_roles",
  "get_group", "get_groups",
  "get_attachments_for_case", "get_attachments_for_run", "get_attachment",
  "get_configs",
  "get_priorities", "get_statuses", "get_case_statuses", "get_templates",
  "get_reports",
  "get_shared_step", "get_shared_steps",
  "get_variables",
  "get_dataset", "get_datasets",
]);

// ================================================================
// PROJECT-SCOPED TOOLS
// ================================================================

export const PROJECT_SCOPED_TOOLS = new Set([
  "get_project", "update_project", "delete_project",
  "get_suites", "add_suite",
  "get_sections", "add_section",
  "get_cases", "update_cases", "delete_cases",
  "get_runs", "add_run",
  "get_plans", "add_plan",
  "get_milestones", "add_milestone",
  "get_configs", "add_config_group",
  "get_templates",
  "get_reports",
  "get_shared_steps", "add_shared_step",
  "get_variables", "add_variable",
  "get_datasets", "add_dataset",
]);

export const PROJECT_OPTIONAL_TOOLS = new Set([
  "get_users",
]);

// ================================================================
// PROJECT SCOPE PARSING
// ================================================================

export function parseProjectScope(): ProjectScope | null {
  const raw = process.env.TESTRAIL_PROJECT_IDS?.trim() ?? "";
  if (!raw) return null;

  const ids: number[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const num = Number(trimmed);
    if (Number.isInteger(num) && num > 0) {
      ids.push(num);
    } else {
      console.error(`TESTRAIL_PROJECT_IDS: skipping invalid value "${trimmed}"`);
    }
  }

  if (ids.length === 0) return null;

  const projectIds = new Set(ids);
  const isSingle = projectIds.size === 1;
  const singleId = isSingle ? ids[0] : null;
  const label = [...projectIds].join(", ");

  return { projectIds, isSingle, singleId, label };
}

// ================================================================
// TOOL FILTERING
// ================================================================

export function filterTools(scope?: ProjectScope | null): ToolDefinition[] {
  const toolsetsRaw = process.env.TESTRAIL_TOOLSETS?.trim() ?? "";
  const individualToolsRaw = process.env.TESTRAIL_TOOLS?.trim() ?? "";
  const readOnlyMode = process.env.TESTRAIL_READ_ONLY_MODE?.toLowerCase() === "true";
  const deniedRegexRaw = process.env.TESTRAIL_DENIED_TOOLS_REGEX?.trim() ?? "";

  // Step 1: Determine enabled toolsets
  let enabledToolsets: Set<string>;
  if (toolsetsRaw === "all") {
    enabledToolsets = new Set(TOOLSET_DEFINITIONS.map((t) => t.id));
  } else if (toolsetsRaw === "") {
    enabledToolsets = new Set(TOOLSET_DEFINITIONS.filter((t) => t.isDefault).map((t) => t.id));
  } else {
    enabledToolsets = new Set(toolsetsRaw.split(",").map((s) => s.trim()).filter(Boolean));
  }

  // Build set of tool names from enabled toolsets
  const enabledToolNames = new Set<string>();
  for (const toolset of TOOLSET_DEFINITIONS) {
    if (enabledToolsets.has(toolset.id)) {
      for (const tool of toolset.tools) {
        enabledToolNames.add(tool);
      }
    }
  }

  // Step 2: Add individually enabled tools
  if (individualToolsRaw) {
    for (const name of individualToolsRaw.split(",").map((s) => s.trim()).filter(Boolean)) {
      enabledToolNames.add(name);
    }
  }

  // Step 3: Filter allTools
  let filtered = allTools.filter((t) => enabledToolNames.has(t.name));

  // Step 4: Read-only filter
  if (readOnlyMode) {
    filtered = filtered.filter((t) => READ_ONLY_TOOLS.has(t.name));
  }

  // Step 5: Regex denial filter
  if (deniedRegexRaw) {
    // Safety: limit regex length to prevent ReDoS
    if (deniedRegexRaw.length > 200) {
      console.error("TESTRAIL_DENIED_TOOLS_REGEX too long (max 200 chars), ignoring");
    } else {
      try {
        const deniedRegex = new RegExp(deniedRegexRaw);
        filtered = filtered.filter((t) => !deniedRegex.test(t.name));
      } catch {
        console.error("Invalid TESTRAIL_DENIED_TOOLS_REGEX, ignoring");
      }
    }
  }

  // Step 6: Project scope description hints
  if (scope) {
    const suffix = scope.isSingle
      ? ` [Project ${scope.singleId}]`
      : ` [Allowed projects: ${scope.label}]`;
    filtered = filtered.map((t) =>
      PROJECT_SCOPED_TOOLS.has(t.name) || PROJECT_OPTIONAL_TOOLS.has(t.name)
        ? { ...t, description: t.description + suffix }
        : t,
    );
  }

  return filtered;
}

// ================================================================
// TOOL HANDLER
// ================================================================

export function jsonResponse(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function successResponse() {
  return jsonResponse({ success: true });
}

export async function handleToolCall(
  config: TestRailConfig,
  params: { name: string; arguments?: Record<string, unknown> },
) {
  const args = params.arguments ?? {};

  switch (params.name) {
    // ================================================================
    // PROJECTS
    // ================================================================
    case "get_project": {
      const { project_id } = schemas.GetProjectSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_project/${project_id}`));
    }
    case "get_projects": {
      const { limit, offset, ...filters } = schemas.GetProjectsSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, "get_projects", "projects", { limit, offset, ...filters }));
    }
    case "add_project": {
      const body = schemas.AddProjectSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", "add_project", body));
    }
    case "update_project": {
      const { project_id, ...body } = schemas.UpdateProjectSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_project/${project_id}`, body));
    }
    case "delete_project": {
      const { project_id } = schemas.DeleteProjectSchema.parse(args);
      await testRailRequest(config, "POST", `delete_project/${project_id}`);
      return successResponse();
    }

    // ================================================================
    // SUITES
    // ================================================================
    case "get_suite": {
      const { suite_id } = schemas.GetSuiteSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_suite/${suite_id}`));
    }
    case "get_suites": {
      const { project_id } = schemas.GetSuitesSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_suites/${project_id}`));
    }
    case "add_suite": {
      const { project_id, ...body } = schemas.AddSuiteSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_suite/${project_id}`, body));
    }
    case "update_suite": {
      const { suite_id, ...body } = schemas.UpdateSuiteSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_suite/${suite_id}`, body));
    }
    case "delete_suite": {
      const { suite_id } = schemas.DeleteSuiteSchema.parse(args);
      await testRailRequest(config, "POST", `delete_suite/${suite_id}`);
      return successResponse();
    }

    // ================================================================
    // SECTIONS
    // ================================================================
    case "get_section": {
      const { section_id } = schemas.GetSectionSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_section/${section_id}`));
    }
    case "get_sections": {
      const { project_id, suite_id, limit, offset } = schemas.GetSectionsSchema.parse(args);
      const qp: Record<string, string | number | undefined> = { limit, offset };
      if (suite_id) qp.suite_id = suite_id;
      return jsonResponse(await testRailPaginatedRequest(config, `get_sections/${project_id}`, "sections", qp));
    }
    case "add_section": {
      const { project_id, ...body } = schemas.AddSectionSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_section/${project_id}`, body));
    }
    case "move_section": {
      const { section_id, ...body } = schemas.MoveSectionSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `move_section/${section_id}`, body));
    }
    case "update_section": {
      const { section_id, ...body } = schemas.UpdateSectionSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_section/${section_id}`, body));
    }
    case "delete_section": {
      const { section_id } = schemas.DeleteSectionSchema.parse(args);
      await testRailRequest(config, "POST", `delete_section/${section_id}`);
      return successResponse();
    }

    // ================================================================
    // CASES
    // ================================================================
    case "get_case": {
      const { case_id } = schemas.GetCaseSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_case/${case_id}`));
    }
    case "get_cases": {
      const { project_id, suite_id, limit, offset, ...filters } = schemas.GetCasesSchema.parse(args);
      const qp: Record<string, string | number | undefined> = { ...filters, limit, offset };
      if (suite_id) qp.suite_id = suite_id;
      return jsonResponse(await testRailPaginatedRequest(config, `get_cases/${project_id}`, "cases", qp));
    }
    case "get_history_for_case": {
      const { case_id, limit, offset } = schemas.GetHistoryForCaseSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_history_for_case/${case_id}`, "history", { limit, offset }));
    }
    case "add_case": {
      const { section_id, ...body } = schemas.AddCaseSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_case/${section_id}`, body));
    }
    case "update_case": {
      const { case_id, ...body } = schemas.UpdateCaseSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_case/${case_id}`, body));
    }
    case "update_cases": {
      const { project_id, suite_id, ...body } = schemas.UpdateCasesBulkSchema.parse(args);
      const endpoint = suite_id ? `update_cases/${project_id}&suite_id=${suite_id}` : `update_cases/${project_id}`;
      return jsonResponse(await testRailRequest(config, "POST", endpoint, body));
    }
    case "delete_case": {
      const { case_id } = schemas.DeleteCaseSchema.parse(args);
      await testRailRequest(config, "POST", `delete_case/${case_id}`);
      return successResponse();
    }
    case "delete_cases": {
      const { project_id, suite_id, case_ids } = schemas.DeleteCasesBulkSchema.parse(args);
      const endpoint = suite_id ? `delete_cases/${project_id}&suite_id=${suite_id}` : `delete_cases/${project_id}`;
      return jsonResponse(await testRailRequest(config, "POST", endpoint, { case_ids }));
    }
    case "copy_cases_to_section": {
      const { section_id, case_ids } = schemas.CopyCasesToSectionSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `copy_cases_to_section/${section_id}`, { case_ids }));
    }
    case "move_cases_to_section": {
      const { section_id, suite_id, case_ids } = schemas.MoveCasesToSectionSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `move_cases_to_section/${section_id}`, { suite_id, case_ids }));
    }

    // ================================================================
    // CASE FIELDS & TYPES
    // ================================================================
    case "get_case_fields": {
      return jsonResponse(await testRailRequest(config, "GET", "get_case_fields"));
    }
    case "add_case_field": {
      const body = schemas.AddCaseFieldSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", "add_case_field", body));
    }
    case "get_case_types": {
      return jsonResponse(await testRailRequest(config, "GET", "get_case_types"));
    }

    // ================================================================
    // RUNS
    // ================================================================
    case "get_run": {
      const { run_id } = schemas.GetRunSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_run/${run_id}`));
    }
    case "get_runs": {
      const { project_id, limit, offset, ...filters } = schemas.GetRunsSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_runs/${project_id}`, "runs", { limit, offset, ...filters }));
    }
    case "add_run": {
      const { project_id, ...body } = schemas.AddRunSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_run/${project_id}`, body));
    }
    case "update_run": {
      const { run_id, ...body } = schemas.UpdateRunSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_run/${run_id}`, body));
    }
    case "close_run": {
      const { run_id } = schemas.CloseRunSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `close_run/${run_id}`));
    }
    case "delete_run": {
      const { run_id } = schemas.DeleteRunSchema.parse(args);
      await testRailRequest(config, "POST", `delete_run/${run_id}`);
      return successResponse();
    }

    // ================================================================
    // TESTS
    // ================================================================
    case "get_test": {
      const { test_id } = schemas.GetTestSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_test/${test_id}`));
    }
    case "get_tests": {
      const { run_id, limit, offset, status_id } = schemas.GetTestsSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_tests/${run_id}`, "tests", { limit, offset, status_id }));
    }

    // ================================================================
    // RESULTS
    // ================================================================
    case "get_results": {
      const { test_id, limit, offset, ...filters } = schemas.GetResultsSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_results/${test_id}`, "results", { limit, offset, ...filters }));
    }
    case "get_results_for_case": {
      const { run_id, case_id, limit, offset, ...filters } = schemas.GetResultsForCaseSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_results_for_case/${run_id}/${case_id}`, "results", { limit, offset, ...filters }));
    }
    case "get_results_for_run": {
      const { run_id, limit, offset, ...filters } = schemas.GetResultsForRunSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_results_for_run/${run_id}`, "results", { limit, offset, ...filters }));
    }
    case "add_result": {
      const { test_id, ...body } = schemas.AddResultSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_result/${test_id}`, body));
    }
    case "add_result_for_case": {
      const { run_id, case_id, ...body } = schemas.AddResultForCaseSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_result_for_case/${run_id}/${case_id}`, body));
    }
    case "add_results": {
      const { run_id, results } = schemas.AddResultsBulkSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_results/${run_id}`, { results }));
    }
    case "add_results_for_cases": {
      const { run_id, results } = schemas.AddResultsForCasesBulkSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_results_for_cases/${run_id}`, { results }));
    }

    // ================================================================
    // RESULT FIELDS
    // ================================================================
    case "get_result_fields": {
      return jsonResponse(await testRailRequest(config, "GET", "get_result_fields"));
    }

    // ================================================================
    // PLANS
    // ================================================================
    case "get_plan": {
      const { plan_id } = schemas.GetPlanSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_plan/${plan_id}`));
    }
    case "get_plans": {
      const { project_id, limit, offset, ...filters } = schemas.GetPlansSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_plans/${project_id}`, "plans", { limit, offset, ...filters }));
    }
    case "add_plan": {
      const { project_id, ...body } = schemas.AddPlanSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_plan/${project_id}`, body));
    }
    case "add_plan_entry": {
      const { plan_id, ...body } = schemas.AddPlanEntrySchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_plan_entry/${plan_id}`, body));
    }
    case "add_run_to_plan_entry": {
      const { plan_id, entry_id, ...body } = schemas.AddRunToPlanEntrySchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_run_to_plan_entry/${plan_id}/${entry_id}`, body));
    }
    case "update_plan": {
      const { plan_id, ...body } = schemas.UpdatePlanSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_plan/${plan_id}`, body));
    }
    case "update_plan_entry": {
      const { plan_id, entry_id, ...body } = schemas.UpdatePlanEntrySchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_plan_entry/${plan_id}/${entry_id}`, body));
    }
    case "update_run_in_plan_entry": {
      const { run_id, ...body } = schemas.UpdateRunInPlanEntrySchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_run_in_plan_entry/${run_id}`, body));
    }
    case "close_plan": {
      const { plan_id } = schemas.ClosePlanSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `close_plan/${plan_id}`));
    }
    case "delete_plan": {
      const { plan_id } = schemas.DeletePlanSchema.parse(args);
      await testRailRequest(config, "POST", `delete_plan/${plan_id}`);
      return successResponse();
    }
    case "delete_plan_entry": {
      const { plan_id, entry_id } = schemas.DeletePlanEntrySchema.parse(args);
      await testRailRequest(config, "POST", `delete_plan_entry/${plan_id}/${entry_id}`);
      return successResponse();
    }
    case "delete_run_from_plan_entry": {
      const { run_id } = schemas.DeleteRunFromPlanEntrySchema.parse(args);
      await testRailRequest(config, "POST", `delete_run_from_plan_entry/${run_id}`);
      return successResponse();
    }

    // ================================================================
    // MILESTONES
    // ================================================================
    case "get_milestone": {
      const { milestone_id } = schemas.GetMilestoneSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_milestone/${milestone_id}`));
    }
    case "get_milestones": {
      const { project_id, limit, offset, ...filters } = schemas.GetMilestonesSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_milestones/${project_id}`, "milestones", { limit, offset, ...filters }));
    }
    case "add_milestone": {
      const { project_id, ...body } = schemas.AddMilestoneSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_milestone/${project_id}`, body));
    }
    case "update_milestone": {
      const { milestone_id, ...body } = schemas.UpdateMilestoneSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_milestone/${milestone_id}`, body));
    }
    case "delete_milestone": {
      const { milestone_id } = schemas.DeleteMilestoneSchema.parse(args);
      await testRailRequest(config, "POST", `delete_milestone/${milestone_id}`);
      return successResponse();
    }

    // ================================================================
    // USERS & ROLES
    // ================================================================
    case "get_user": {
      const { user_id } = schemas.GetUserSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_user/${user_id}`));
    }
    case "get_current_user": {
      return jsonResponse(await testRailRequest(config, "GET", "get_current_user"));
    }
    case "get_user_by_email": {
      const { email } = schemas.GetUserByEmailSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", "get_user_by_email", undefined, { email }));
    }
    case "get_users": {
      const { project_id, limit, offset } = schemas.GetUsersSchema.parse(args);
      const endpoint = project_id ? `get_users/${project_id}` : "get_users";
      return jsonResponse(await testRailPaginatedRequest(config, endpoint, "users", { limit, offset }));
    }
    case "get_roles": {
      return jsonResponse(await testRailRequest(config, "GET", "get_roles"));
    }

    // ================================================================
    // GROUPS
    // ================================================================
    case "get_group": {
      const { group_id } = schemas.GetGroupSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_group/${group_id}`));
    }
    case "get_groups": {
      return jsonResponse(await testRailRequest(config, "GET", "get_groups"));
    }
    case "add_group": {
      const body = schemas.AddGroupSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", "add_group", body));
    }
    case "update_group": {
      const { group_id, ...body } = schemas.UpdateGroupSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_group/${group_id}`, body));
    }
    case "delete_group": {
      const { group_id } = schemas.DeleteGroupSchema.parse(args);
      await testRailRequest(config, "POST", `delete_group/${group_id}`);
      return successResponse();
    }

    // ================================================================
    // ATTACHMENTS
    // ================================================================
    case "add_attachment_to_plan": {
      const { plan_id, file_path } = schemas.AddAttachmentToPlanSchema.parse(args);
      return jsonResponse(await uploadAttachment(config, `add_attachment_to_plan/${plan_id}`, file_path));
    }
    case "add_attachment_to_result": {
      const { result_id, file_path } = schemas.AddAttachmentToResultSchema.parse(args);
      return jsonResponse(await uploadAttachment(config, `add_attachment_to_result/${result_id}`, file_path));
    }
    case "add_attachment_to_run": {
      const { run_id, file_path } = schemas.AddAttachmentToRunSchema.parse(args);
      return jsonResponse(await uploadAttachment(config, `add_attachment_to_run/${run_id}`, file_path));
    }
    case "add_attachment_to_case": {
      const { case_id, file_path } = schemas.AddAttachmentToCaseSchema.parse(args);
      return jsonResponse(await uploadAttachment(config, `add_attachment_to_case/${case_id}`, file_path));
    }
    case "get_attachments_for_case": {
      const { case_id, limit, offset } = schemas.GetAttachmentsForCaseSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_attachments_for_case/${case_id}`, "attachments", { limit, offset }));
    }
    case "get_attachments_for_run": {
      const { run_id, limit, offset } = schemas.GetAttachmentsForRunSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_attachments_for_run/${run_id}`, "attachments", { limit, offset }));
    }
    case "get_attachment": {
      const { attachment_id } = schemas.GetAttachmentSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_attachment/${attachment_id}`));
    }
    case "delete_attachment": {
      const { attachment_id } = schemas.DeleteAttachmentSchema.parse(args);
      await testRailRequest(config, "POST", `delete_attachment/${attachment_id}`);
      return successResponse();
    }

    // ================================================================
    // CONFIGURATIONS
    // ================================================================
    case "get_configs": {
      const { project_id } = schemas.GetConfigsSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_configs/${project_id}`));
    }
    case "add_config_group": {
      const { project_id, ...body } = schemas.AddConfigGroupSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_config_group/${project_id}`, body));
    }
    case "add_config": {
      const { config_group_id, ...body } = schemas.AddConfigSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_config/${config_group_id}`, body));
    }
    case "update_config_group": {
      const { config_group_id, ...body } = schemas.UpdateConfigGroupSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_config_group/${config_group_id}`, body));
    }
    case "update_config": {
      const { config_id, ...body } = schemas.UpdateConfigSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_config/${config_id}`, body));
    }
    case "delete_config_group": {
      const { config_group_id } = schemas.DeleteConfigGroupSchema.parse(args);
      await testRailRequest(config, "POST", `delete_config_group/${config_group_id}`);
      return successResponse();
    }
    case "delete_config": {
      const { config_id } = schemas.DeleteConfigSchema.parse(args);
      await testRailRequest(config, "POST", `delete_config/${config_id}`);
      return successResponse();
    }

    // ================================================================
    // METADATA (PRIORITIES, STATUSES, TEMPLATES)
    // ================================================================
    case "get_priorities": {
      return jsonResponse(await testRailRequest(config, "GET", "get_priorities"));
    }
    case "get_statuses": {
      return jsonResponse(await testRailRequest(config, "GET", "get_statuses"));
    }
    case "get_case_statuses": {
      return jsonResponse(await testRailRequest(config, "GET", "get_case_statuses"));
    }
    case "get_templates": {
      const { project_id } = schemas.GetTemplatesSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_templates/${project_id}`));
    }

    // ================================================================
    // REPORTS
    // ================================================================
    case "get_reports": {
      const { project_id } = schemas.GetReportsSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_reports/${project_id}`));
    }
    case "run_report": {
      const { report_template_id } = schemas.RunReportSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `run_report/${report_template_id}`));
    }

    // ================================================================
    // SHARED STEPS
    // ================================================================
    case "get_shared_step": {
      const { shared_step_id } = schemas.GetSharedStepSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_shared_step/${shared_step_id}`));
    }
    case "get_shared_steps": {
      const { project_id, limit, offset, ...filters } = schemas.GetSharedStepsSchema.parse(args);
      return jsonResponse(await testRailPaginatedRequest(config, `get_shared_steps/${project_id}`, "shared_steps", { limit, offset, ...filters }));
    }
    case "add_shared_step": {
      const { project_id, ...body } = schemas.AddSharedStepSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_shared_step/${project_id}`, body));
    }
    case "update_shared_step": {
      const { shared_step_id, ...body } = schemas.UpdateSharedStepSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_shared_step/${shared_step_id}`, body));
    }
    case "delete_shared_step": {
      const { shared_step_id, ...body } = schemas.DeleteSharedStepSchema.parse(args);
      await testRailRequest(config, "POST", `delete_shared_step/${shared_step_id}`, body);
      return successResponse();
    }

    // ================================================================
    // VARIABLES
    // ================================================================
    case "get_variables": {
      const { project_id } = schemas.GetVariablesSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_variables/${project_id}`));
    }
    case "add_variable": {
      const { project_id, ...body } = schemas.AddVariableSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_variable/${project_id}`, body));
    }
    case "update_variable": {
      const { variable_id, ...body } = schemas.UpdateVariableSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_variable/${variable_id}`, body));
    }
    case "delete_variable": {
      const { variable_id } = schemas.DeleteVariableSchema.parse(args);
      await testRailRequest(config, "POST", `delete_variable/${variable_id}`);
      return successResponse();
    }

    // ================================================================
    // DATASETS
    // ================================================================
    case "get_dataset": {
      const { dataset_id } = schemas.GetDatasetSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_dataset/${dataset_id}`));
    }
    case "get_datasets": {
      const { project_id } = schemas.GetDatasetsSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "GET", `get_datasets/${project_id}`));
    }
    case "add_dataset": {
      const { project_id, ...body } = schemas.AddDatasetSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `add_dataset/${project_id}`, body));
    }
    case "update_dataset": {
      const { dataset_id, ...body } = schemas.UpdateDatasetSchema.parse(args);
      return jsonResponse(await testRailRequest(config, "POST", `update_dataset/${dataset_id}`, body));
    }
    case "delete_dataset": {
      const { dataset_id } = schemas.DeleteDatasetSchema.parse(args);
      await testRailRequest(config, "POST", `delete_dataset/${dataset_id}`);
      return successResponse();
    }

    default:
      throw new Error(`Unknown tool: ${params.name}`);
  }
}

// ================================================================
// SERVER
// ================================================================

export function createServer(config: TestRailConfig): Server {
  const scope = parseProjectScope();
  const filteredTools = filterTools(scope);
  const toolNames = new Set(filteredTools.map((t) => t.name));

  console.error(`mcp-testrail v${SERVER_VERSION}: ${filteredTools.length} tools enabled`);
  if (scope) {
    console.error(`Project scope: ${scope.label}`);
  }

  const server = new Server(
    { name: "mcp-testrail", version: SERVER_VERSION },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: filteredTools,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name } = request.params;

    if (!toolNames.has(name)) {
      return {
        content: [{ type: "text" as const, text: JSON.stringify({ error: `Tool "${name}" is not enabled` }) }],
        isError: true,
      };
    }

    // Project scope enforcement
    if (scope) {
      const args = (request.params.arguments ?? {}) as Record<string, unknown>;

      if (PROJECT_SCOPED_TOOLS.has(name)) {
        const pid = args.project_id as number | undefined;
        if (pid == null && scope.isSingle) {
          args.project_id = scope.singleId!;
          request.params.arguments = args;
        } else if (pid != null && !scope.projectIds.has(pid)) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({ error: `Project ${pid} is not in the allowed list. Allowed projects: ${scope.label}` }) }],
            isError: true,
          };
        }
      } else if (PROJECT_OPTIONAL_TOOLS.has(name)) {
        const pid = args.project_id as number | undefined;
        if (pid != null && !scope.projectIds.has(pid)) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({ error: `Project ${pid} is not in the allowed list. Allowed projects: ${scope.label}` }) }],
            isError: true,
          };
        }
      }
    }

    try {
      return await handleToolCall(config, request.params);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text" as const, text: JSON.stringify({ error: message }) }],
        isError: true,
      };
    }
  });

  return server;
}

// ================================================================
// MAIN
// ================================================================

async function main() {
  const config = loadConfig();
  const server = createServer(config);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`mcp-testrail v${SERVER_VERSION} connected via stdio`);
}

// Only auto-run when executed directly (not when imported for testing)
const isDirectRun = typeof process.env.VITEST === "undefined";
if (isDirectRun) {
  main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
  });
}
