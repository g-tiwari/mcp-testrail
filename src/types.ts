export interface TestRailConfig {
  baseUrl: string;
  email: string;
  credential: string;
  cookiePath: string | null;
}

export interface PaginatedResponse<T> {
  offset: number;
  limit: number;
  size: number;
  _links: { next: string | null; prev: string | null };
  items: T[];
}

export type ToolsetId =
  | "projects"
  | "suites"
  | "sections"
  | "cases"
  | "runs"
  | "tests"
  | "results"
  | "plans"
  | "milestones"
  | "users"
  | "groups"
  | "attachments"
  | "configurations"
  | "metadata"
  | "reports"
  | "shared_steps"
  | "variables"
  | "datasets";

export interface ToolsetDefinition {
  readonly id: ToolsetId;
  readonly isDefault: boolean;
  readonly tools: ReadonlySet<string>;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ProjectScope {
  readonly projectIds: ReadonlySet<number>;
  readonly isSingle: boolean;
  readonly singleId: number | null;
  readonly label: string;
}
