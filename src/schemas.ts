import { z } from "zod";

// ============================================================
// BASE SCHEMAS (reused across many tools)
// ============================================================

export const PaginationSchema = z.object({
  limit: z.coerce.number().optional().describe("Max items (max 250, default 250)"),
  offset: z.coerce.number().optional().describe("Offset for pagination (default 0)"),
});

export const ProjectIdSchema = z.object({
  project_id: z.coerce.number().describe("Project ID"),
});

export const SuiteIdSchema = z.object({
  suite_id: z.coerce.number().describe("Suite ID"),
});

export const ProjectSuiteSchema = ProjectIdSchema.extend({
  suite_id: z.coerce.number().optional().describe("Suite ID (required for multi-suite projects)"),
});

export const RunIdSchema = z.object({
  run_id: z.coerce.number().describe("Test run ID"),
});

export const CaseIdSchema = z.object({
  case_id: z.coerce.number().describe("Test case ID"),
});

export const TestIdSchema = z.object({
  test_id: z.coerce.number().describe("Test ID"),
});

export const PlanIdSchema = z.object({
  plan_id: z.coerce.number().describe("Test plan ID"),
});

export const MilestoneIdSchema = z.object({
  milestone_id: z.coerce.number().describe("Milestone ID"),
});

export const SectionIdSchema = z.object({
  section_id: z.coerce.number().describe("Section ID"),
});

export const DateFilterSchema = z.object({
  created_after: z.coerce.number().optional().describe("Created after timestamp"),
  created_before: z.coerce.number().optional().describe("Created before timestamp"),
  updated_after: z.coerce.number().optional().describe("Updated after timestamp"),
  updated_before: z.coerce.number().optional().describe("Updated before timestamp"),
});

export const StatusFilterSchema = z.object({
  status_id: z.coerce
    .string()
    .optional()
    .describe("Comma-separated status IDs (1=Passed,2=Blocked,3=Untested,4=Retest,5=Failed)"),
});

// ============================================================
// PROJECTS
// ============================================================

export const GetProjectSchema = ProjectIdSchema;

export const GetProjectsSchema = PaginationSchema.extend({
  is_completed: z.coerce.number().optional().describe("1=completed, 0=active"),
});

export const AddProjectSchema = z.object({
  name: z.string().describe("Project name"),
  announcement: z.string().optional().describe("Project description/announcement"),
  show_announcement: z.boolean().optional().describe("Show announcement on overview page"),
  suite_mode: z.coerce.number().optional().describe("Suite mode (1=single, 2=single+baselines, 3=multiple)"),
});

export const UpdateProjectSchema = ProjectIdSchema.extend({
  name: z.string().optional().describe("Project name"),
  announcement: z.string().optional().describe("Project description/announcement"),
  show_announcement: z.boolean().optional().describe("Show announcement"),
  is_completed: z.boolean().optional().describe("Mark project as completed"),
});

export const DeleteProjectSchema = ProjectIdSchema;

// ============================================================
// SUITES
// ============================================================

export const GetSuiteSchema = SuiteIdSchema;

export const GetSuitesSchema = ProjectIdSchema;

export const AddSuiteSchema = ProjectIdSchema.extend({
  name: z.string().describe("Suite name"),
  description: z.string().optional().describe("Suite description"),
});

export const UpdateSuiteSchema = SuiteIdSchema.extend({
  name: z.string().optional().describe("Suite name"),
  description: z.string().optional().describe("Suite description"),
});

export const DeleteSuiteSchema = SuiteIdSchema;

// ============================================================
// SECTIONS
// ============================================================

export const GetSectionSchema = SectionIdSchema;

export const GetSectionsSchema = ProjectSuiteSchema.merge(PaginationSchema);

export const AddSectionSchema = ProjectIdSchema.extend({
  name: z.string().describe("Section name"),
  description: z.string().optional().describe("Section description"),
  suite_id: z.coerce.number().optional().describe("Suite ID (for multi-suite projects)"),
  parent_id: z.coerce.number().optional().describe("Parent section ID"),
});

export const MoveSectionSchema = SectionIdSchema.extend({
  parent_id: z.coerce.number().optional().describe("New parent section ID (null for root)"),
  after_id: z.coerce.number().optional().describe("Section ID to insert after"),
});

export const UpdateSectionSchema = SectionIdSchema.extend({
  name: z.string().optional().describe("Section name"),
  description: z.string().optional().describe("Section description"),
});

export const DeleteSectionSchema = SectionIdSchema;

// ============================================================
// CASES
// ============================================================

export const GetCaseSchema = CaseIdSchema;

export const GetCasesSchema = ProjectSuiteSchema.merge(PaginationSchema)
  .merge(DateFilterSchema)
  .merge(StatusFilterSchema)
  .extend({
    section_id: z.coerce.number().optional().describe("Section ID filter"),
    priority_id: z.coerce.string().optional().describe("Comma-separated priority IDs"),
    type_id: z.coerce.string().optional().describe("Comma-separated case type IDs"),
    milestone_id: z.coerce.string().optional().describe("Comma-separated milestone IDs"),
    template_id: z.coerce.string().optional().describe("Comma-separated template IDs"),
    created_by: z.coerce.string().optional().describe("Comma-separated creator user IDs"),
    updated_by: z.coerce.string().optional().describe("Comma-separated updater user IDs"),
    refs: z.string().optional().describe("Comma-separated reference IDs"),
    filter: z.string().optional().describe("Full text search filter"),
  });

export const GetHistoryForCaseSchema = CaseIdSchema.merge(PaginationSchema);

export const AddCaseSchema = SectionIdSchema.extend({
  title: z.string().describe("Case title"),
  template_id: z.coerce.number().optional().describe("Template ID"),
  type_id: z.coerce.number().optional().describe("Case type ID"),
  priority_id: z.coerce.number().optional().describe("Priority ID"),
  estimate: z.string().optional().describe("Estimated time (e.g. '30s', '1m 45s')"),
  milestone_id: z.coerce.number().optional().describe("Milestone ID"),
  refs: z.string().optional().describe("Comma-separated references"),
}).passthrough();

export const UpdateCaseSchema = CaseIdSchema.extend({
  title: z.string().optional().describe("Case title"),
  template_id: z.coerce.number().optional().describe("Template ID"),
  type_id: z.coerce.number().optional().describe("Case type ID"),
  priority_id: z.coerce.number().optional().describe("Priority ID"),
  estimate: z.string().optional().describe("Estimated time"),
  milestone_id: z.coerce.number().optional().describe("Milestone ID"),
  refs: z.string().optional().describe("Comma-separated references"),
}).passthrough();

export const UpdateCasesBulkSchema = ProjectSuiteSchema.extend({
  case_ids: z.array(z.coerce.number()).describe("Array of case IDs to update"),
  priority_id: z.coerce.number().optional().describe("Priority ID"),
  type_id: z.coerce.number().optional().describe("Case type ID"),
  milestone_id: z.coerce.number().optional().describe("Milestone ID"),
  template_id: z.coerce.number().optional().describe("Template ID"),
}).passthrough();

export const DeleteCaseSchema = CaseIdSchema;

export const DeleteCasesBulkSchema = ProjectSuiteSchema.extend({
  case_ids: z.array(z.coerce.number()).describe("Array of case IDs to delete"),
});

export const CopyCasesToSectionSchema = SectionIdSchema.extend({
  case_ids: z.array(z.coerce.number()).describe("Array of case IDs to copy"),
});

export const MoveCasesToSectionSchema = SectionIdSchema.extend({
  suite_id: z.coerce.number().optional().describe("Suite ID"),
  case_ids: z.array(z.coerce.number()).describe("Array of case IDs to move"),
});

// ============================================================
// CASE FIELDS & TYPES
// ============================================================

export const GetCaseFieldsSchema = z.object({});

export const AddCaseFieldSchema = z.object({
  type: z.string().describe("Field type (String, Integer, Text, URL, Checkbox, Dropdown, User, Date, Milestone, Steps, Multiselect)"),
  name: z.string().describe("Field system name"),
  label: z.string().describe("Field display label"),
  description: z.string().optional().describe("Field description"),
  include_all: z.boolean().optional().describe("Include in all projects"),
  template_ids: z.array(z.coerce.number()).optional().describe("Template IDs to include field in"),
  configs: z
    .array(
      z.object({
        context: z.object({
          is_global: z.boolean(),
          project_ids: z.array(z.coerce.number()).optional(),
        }),
        options: z.object({
          is_required: z.boolean().optional(),
          default_value: z.string().optional(),
          items: z.string().optional(),
        }),
      }),
    )
    .optional()
    .describe("Field configuration per context"),
});

export const GetCaseTypesSchema = z.object({});

// ============================================================
// RUNS
// ============================================================

export const GetRunSchema = RunIdSchema;

export const GetRunsSchema = ProjectIdSchema.merge(PaginationSchema)
  .merge(DateFilterSchema)
  .extend({
    is_completed: z.coerce.number().optional().describe("1=completed, 0=active"),
    milestone_id: z.coerce.string().optional().describe("Comma-separated milestone IDs"),
    suite_id: z.coerce.number().optional().describe("Suite ID filter"),
    refs_filter: z.string().optional().describe("Reference filter"),
  });

export const AddRunSchema = ProjectIdSchema.extend({
  suite_id: z.coerce.number().optional().describe("Suite ID (for multi-suite projects)"),
  name: z.string().describe("Run name"),
  description: z.string().optional().describe("Run description"),
  milestone_id: z.coerce.number().optional().describe("Milestone ID"),
  assignedto_id: z.coerce.number().optional().describe("User ID to assign"),
  include_all: z.boolean().optional().describe("Include all test cases"),
  case_ids: z.array(z.coerce.number()).optional().describe("Case IDs (when include_all=false)"),
  refs: z.string().optional().describe("Comma-separated references"),
});

export const UpdateRunSchema = RunIdSchema.extend({
  name: z.string().optional().describe("Run name"),
  description: z.string().optional().describe("Run description"),
  milestone_id: z.coerce.number().optional().describe("Milestone ID"),
  include_all: z.boolean().optional().describe("Include all test cases"),
  case_ids: z.array(z.coerce.number()).optional().describe("Case IDs"),
  refs: z.string().optional().describe("Comma-separated references"),
});

export const CloseRunSchema = RunIdSchema;
export const DeleteRunSchema = RunIdSchema;

// ============================================================
// TESTS
// ============================================================

export const GetTestSchema = TestIdSchema;

export const GetTestsSchema = RunIdSchema.merge(PaginationSchema).merge(StatusFilterSchema);

// ============================================================
// RESULTS
// ============================================================

export const GetResultsSchema = TestIdSchema.merge(PaginationSchema)
  .merge(DateFilterSchema)
  .merge(StatusFilterSchema);

export const GetResultsForCaseSchema = RunIdSchema.merge(CaseIdSchema)
  .merge(PaginationSchema)
  .merge(DateFilterSchema)
  .merge(StatusFilterSchema);

export const GetResultsForRunSchema = RunIdSchema.merge(PaginationSchema)
  .merge(DateFilterSchema)
  .merge(StatusFilterSchema);

const ResultFieldsSchema = z
  .object({
    status_id: z.coerce.number().describe("Status ID (1=Passed,2=Blocked,3=Untested,4=Retest,5=Failed)"),
    comment: z.string().optional().describe("Result comment/notes"),
    version: z.string().optional().describe("Version or build tested"),
    elapsed: z.string().optional().describe("Time spent (e.g. '30s', '1m 45s')"),
    defects: z.string().optional().describe("Comma-separated defect IDs"),
    assignedto_id: z.coerce.number().optional().describe("Reassign to user ID"),
  })
  .passthrough();

export const AddResultSchema = TestIdSchema.merge(ResultFieldsSchema);

export const AddResultForCaseSchema = RunIdSchema.merge(CaseIdSchema).merge(ResultFieldsSchema);

export const AddResultsBulkSchema = RunIdSchema.extend({
  results: z
    .array(
      ResultFieldsSchema.extend({
        test_id: z.coerce.number().describe("Test ID"),
      }),
    )
    .describe("Array of results"),
});

export const AddResultsForCasesBulkSchema = RunIdSchema.extend({
  results: z
    .array(
      ResultFieldsSchema.extend({
        case_id: z.coerce.number().describe("Case ID"),
      }),
    )
    .describe("Array of results by case"),
});

// ============================================================
// RESULT FIELDS
// ============================================================

export const GetResultFieldsSchema = z.object({});

// ============================================================
// PLANS
// ============================================================

export const GetPlanSchema = PlanIdSchema;

export const GetPlansSchema = ProjectIdSchema.merge(PaginationSchema)
  .merge(DateFilterSchema)
  .extend({
    is_completed: z.coerce.number().optional().describe("1=completed, 0=active"),
    milestone_id: z.coerce.string().optional().describe("Comma-separated milestone IDs"),
  });

const PlanRunSchema = z.object({
  config_ids: z.array(z.coerce.number()).optional().describe("Config IDs"),
  include_all: z.boolean().optional().describe("Include all cases"),
  case_ids: z.array(z.coerce.number()).optional().describe("Case IDs"),
  assignedto_id: z.coerce.number().optional().describe("User ID"),
});

const PlanEntryBodySchema = z.object({
  suite_id: z.coerce.number().describe("Suite ID"),
  name: z.string().optional().describe("Entry name"),
  description: z.string().optional().describe("Entry description"),
  assignedto_id: z.coerce.number().optional().describe("User ID"),
  include_all: z.boolean().optional().describe("Include all cases"),
  case_ids: z.array(z.coerce.number()).optional().describe("Case IDs"),
  config_ids: z.array(z.coerce.number()).optional().describe("Config IDs"),
  runs: z.array(PlanRunSchema).optional().describe("Runs within entry"),
});

export const AddPlanSchema = ProjectIdSchema.extend({
  name: z.string().describe("Plan name"),
  description: z.string().optional().describe("Plan description"),
  milestone_id: z.coerce.number().optional().describe("Milestone ID"),
  entries: z.array(PlanEntryBodySchema).optional().describe("Plan entries"),
});

export const AddPlanEntrySchema = PlanIdSchema.merge(PlanEntryBodySchema);

export const AddRunToPlanEntrySchema = PlanIdSchema.extend({
  entry_id: z.string().describe("Entry ID (UUID)"),
  config_ids: z.array(z.coerce.number()).describe("Config IDs"),
  description: z.string().optional().describe("Run description"),
  assignedto_id: z.coerce.number().optional().describe("User ID"),
  include_all: z.boolean().optional().describe("Include all cases"),
  case_ids: z.array(z.coerce.number()).optional().describe("Case IDs"),
});

export const UpdatePlanSchema = PlanIdSchema.extend({
  name: z.string().optional().describe("Plan name"),
  description: z.string().optional().describe("Plan description"),
  milestone_id: z.coerce.number().optional().describe("Milestone ID"),
});

export const UpdatePlanEntrySchema = PlanIdSchema.extend({
  entry_id: z.string().describe("Entry ID (UUID)"),
  name: z.string().optional().describe("Entry name"),
  description: z.string().optional().describe("Entry description"),
  assignedto_id: z.coerce.number().optional().describe("User ID"),
  include_all: z.boolean().optional().describe("Include all cases"),
  case_ids: z.array(z.coerce.number()).optional().describe("Case IDs"),
});

export const UpdateRunInPlanEntrySchema = RunIdSchema.extend({
  description: z.string().optional().describe("Run description"),
  assignedto_id: z.coerce.number().optional().describe("User ID"),
  include_all: z.boolean().optional().describe("Include all cases"),
  case_ids: z.array(z.coerce.number()).optional().describe("Case IDs"),
});

export const ClosePlanSchema = PlanIdSchema;
export const DeletePlanSchema = PlanIdSchema;

export const DeletePlanEntrySchema = PlanIdSchema.extend({
  entry_id: z.string().describe("Entry ID (UUID)"),
});

export const DeleteRunFromPlanEntrySchema = RunIdSchema;

// ============================================================
// MILESTONES
// ============================================================

export const GetMilestoneSchema = MilestoneIdSchema;

export const GetMilestonesSchema = ProjectIdSchema.merge(PaginationSchema).extend({
  is_completed: z.coerce.number().optional().describe("1=completed, 0=active"),
  is_started: z.coerce.number().optional().describe("1=started, 0=not started"),
});

export const AddMilestoneSchema = ProjectIdSchema.extend({
  name: z.string().describe("Milestone name"),
  description: z.string().optional().describe("Milestone description"),
  due_on: z.coerce.number().optional().describe("Due date timestamp"),
  start_on: z.coerce.number().optional().describe("Start date timestamp"),
  parent_id: z.coerce.number().optional().describe("Parent milestone ID"),
});

export const UpdateMilestoneSchema = MilestoneIdSchema.extend({
  name: z.string().optional().describe("Milestone name"),
  description: z.string().optional().describe("Milestone description"),
  due_on: z.coerce.number().optional().describe("Due date timestamp"),
  start_on: z.coerce.number().optional().describe("Start date timestamp"),
  is_completed: z.boolean().optional().describe("Mark as completed"),
  is_started: z.boolean().optional().describe("Mark as started"),
  parent_id: z.coerce.number().optional().describe("Parent milestone ID"),
});

export const DeleteMilestoneSchema = MilestoneIdSchema;

// ============================================================
// USERS & ROLES
// ============================================================

export const GetUserSchema = z.object({
  user_id: z.coerce.number().describe("User ID"),
});

export const GetCurrentUserSchema = z.object({});

export const GetUserByEmailSchema = z.object({
  email: z.string().describe("User email address"),
});

export const GetUsersSchema = z.object({
  project_id: z.coerce.number().optional().describe("Filter by project ID"),
}).merge(PaginationSchema);

export const GetRolesSchema = z.object({});

// ============================================================
// GROUPS
// ============================================================

export const GetGroupSchema = z.object({
  group_id: z.coerce.number().describe("Group ID"),
});

export const GetGroupsSchema = z.object({});

export const AddGroupSchema = z.object({
  name: z.string().describe("Group name"),
  user_ids: z.array(z.coerce.number()).describe("User IDs to include"),
});

export const UpdateGroupSchema = z.object({
  group_id: z.coerce.number().describe("Group ID"),
  name: z.string().optional().describe("Group name"),
  user_ids: z.array(z.coerce.number()).optional().describe("User IDs"),
});

export const DeleteGroupSchema = z.object({
  group_id: z.coerce.number().describe("Group ID"),
});

// ============================================================
// ATTACHMENTS
// ============================================================

const AttachmentFileSchema = z.object({
  file_path: z.string().describe("Absolute path to file to attach"),
});

export const AddAttachmentToPlanSchema = PlanIdSchema.merge(AttachmentFileSchema);
export const AddAttachmentToResultSchema = z
  .object({ result_id: z.coerce.number().describe("Result ID") })
  .merge(AttachmentFileSchema);
export const AddAttachmentToRunSchema = RunIdSchema.merge(AttachmentFileSchema);
export const AddAttachmentToCaseSchema = CaseIdSchema.merge(AttachmentFileSchema);

export const GetAttachmentsForCaseSchema = CaseIdSchema.merge(PaginationSchema);
export const GetAttachmentsForRunSchema = RunIdSchema.merge(PaginationSchema);

export const GetAttachmentSchema = z.object({
  attachment_id: z.coerce.number().describe("Attachment ID"),
});

export const DeleteAttachmentSchema = z.object({
  attachment_id: z.coerce.number().describe("Attachment ID"),
});

// ============================================================
// CONFIGURATIONS
// ============================================================

export const GetConfigsSchema = ProjectIdSchema;

export const AddConfigGroupSchema = ProjectIdSchema.extend({
  name: z.string().describe("Configuration group name"),
});

export const AddConfigSchema = z.object({
  config_group_id: z.coerce.number().describe("Configuration group ID"),
  name: z.string().describe("Configuration name"),
});

export const UpdateConfigGroupSchema = z.object({
  config_group_id: z.coerce.number().describe("Configuration group ID"),
  name: z.string().describe("Configuration group name"),
});

export const UpdateConfigSchema = z.object({
  config_id: z.coerce.number().describe("Configuration ID"),
  name: z.string().describe("Configuration name"),
});

export const DeleteConfigGroupSchema = z.object({
  config_group_id: z.coerce.number().describe("Configuration group ID"),
});

export const DeleteConfigSchema = z.object({
  config_id: z.coerce.number().describe("Configuration ID"),
});

// ============================================================
// PRIORITIES, STATUSES, TEMPLATES
// ============================================================

export const GetPrioritiesSchema = z.object({});
export const GetStatusesSchema = z.object({});
export const GetCaseStatusesSchema = z.object({});

export const GetTemplatesSchema = ProjectIdSchema;

// ============================================================
// REPORTS
// ============================================================

export const GetReportsSchema = ProjectIdSchema;

export const RunReportSchema = z.object({
  report_template_id: z.coerce.number().describe("Report template ID"),
});

// ============================================================
// SHARED STEPS
// ============================================================

export const GetSharedStepSchema = z.object({
  shared_step_id: z.coerce.number().describe("Shared step ID"),
});

export const GetSharedStepsSchema = ProjectIdSchema.merge(PaginationSchema).extend({
  created_after: z.coerce.number().optional().describe("Created after timestamp"),
  created_before: z.coerce.number().optional().describe("Created before timestamp"),
});

export const AddSharedStepSchema = ProjectIdSchema.extend({
  title: z.string().describe("Shared step title"),
  custom_steps_separated: z
    .array(
      z.object({
        content: z.string().optional().describe("Step description"),
        expected: z.string().optional().describe("Expected result"),
      }),
    )
    .describe("Step definitions"),
});

export const UpdateSharedStepSchema = z.object({
  shared_step_id: z.coerce.number().describe("Shared step ID"),
  title: z.string().optional().describe("Shared step title"),
  custom_steps_separated: z
    .array(
      z.object({
        content: z.string().optional().describe("Step description"),
        expected: z.string().optional().describe("Expected result"),
      }),
    )
    .optional()
    .describe("Step definitions"),
});

export const DeleteSharedStepSchema = z.object({
  shared_step_id: z.coerce.number().describe("Shared step ID"),
  keep_in_cases: z.boolean().optional().describe("Keep steps in cases that use them"),
});

// ============================================================
// VARIABLES
// ============================================================

export const GetVariablesSchema = ProjectIdSchema;

export const AddVariableSchema = ProjectIdSchema.extend({
  name: z.string().describe("Variable name"),
});

export const UpdateVariableSchema = z.object({
  variable_id: z.coerce.number().describe("Variable ID"),
  name: z.string().describe("Variable name"),
});

export const DeleteVariableSchema = z.object({
  variable_id: z.coerce.number().describe("Variable ID"),
});

// ============================================================
// DATASETS
// ============================================================

export const GetDatasetSchema = z.object({
  dataset_id: z.coerce.number().describe("Dataset ID"),
});

export const GetDatasetsSchema = ProjectIdSchema;

export const AddDatasetSchema = ProjectIdSchema.extend({
  name: z.string().describe("Dataset name"),
  variables: z
    .array(
      z.object({
        id: z.coerce.number().describe("Variable ID"),
        value: z.string().describe("Variable value"),
      }),
    )
    .describe("Variable values"),
});

export const UpdateDatasetSchema = z.object({
  dataset_id: z.coerce.number().describe("Dataset ID"),
  name: z.string().optional().describe("Dataset name"),
  variables: z
    .array(
      z.object({
        id: z.coerce.number().describe("Variable ID"),
        value: z.string().describe("Variable value"),
      }),
    )
    .optional()
    .describe("Variable values"),
});

export const DeleteDatasetSchema = z.object({
  dataset_id: z.coerce.number().describe("Dataset ID"),
});
