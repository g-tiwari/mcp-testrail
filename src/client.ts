import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import nodeFetch from "node-fetch";
import fetchCookie from "fetch-cookie";
import { CookieJar, Cookie } from "tough-cookie";
import type { TestRailConfig, PaginatedResponse } from "./types.js";

// ---- Types for fetch ----

type FetchFn = typeof nodeFetch;

// ---- Cookie State ----

let cookieJar: CookieJar | null = null;
let activeFetch: FetchFn = nodeFetch;
let lastCookieMtime = 0;
let cookieReloadLock: Promise<void> | null = null;
let initialSessionRequestMade = false;

// ---- Test helper: reset module-level mutable state ----

export function _resetState(): void {
  cookieJar = null;
  activeFetch = nodeFetch;
  lastCookieMtime = 0;
  cookieReloadLock = null;
  initialSessionRequestMade = false;
}

// ---- Configuration from Environment ----

export function loadConfig(): TestRailConfig {
  const baseUrl = process.env.TESTRAIL_URL;
  const email = process.env.TESTRAIL_EMAIL ?? "";
  const apiKey = process.env.TESTRAIL_API_KEY;
  const password = process.env.TESTRAIL_PASSWORD;

  // Cookie path: supports ~ expansion
  const rawCookiePath = process.env.TESTRAIL_COOKIE_PATH?.trim() ?? "";
  let cookiePath: string | null = null;
  if (rawCookiePath) {
    cookiePath = rawCookiePath.startsWith("~/")
      ? path.join(os.homedir(), rawCookiePath.slice(2))
      : rawCookiePath;
  }

  if (!baseUrl) throw new Error("TESTRAIL_URL environment variable is required");

  // With cookie auth, email/credential are optional
  const credential = apiKey || password || "";

  if (!cookiePath && !credential) {
    throw new Error(
      "Authentication required. Set one of:\n" +
        "  - TESTRAIL_COOKIE_PATH (for SSO cookie auth)\n" +
        "  - TESTRAIL_API_KEY (for API key auth)\n" +
        "  - TESTRAIL_PASSWORD (for basic auth)",
    );
  }

  if (cookiePath) {
    console.error(`Cookie auth enabled: ${cookiePath}`);
  }

  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    email,
    credential,
    cookiePath,
  };
}

// ---- Netscape Cookie File Parser ----

export function parseCookieFile(filePath: string, baseUrl: string): CookieJar | null {
  let content: string;
  try {
    content = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    console.error(`Failed to read cookie file: ${filePath}`, error);
    return null;
  }

  // IMPORTANT: allowSpecialUseDomain + looseMode to handle enterprise domains
  // that tough-cookie would normally reject as public suffixes (common with enterprise domains)
  const jar = new CookieJar(undefined, {
    rejectPublicSuffixes: false,
    allowSpecialUseDomain: true,
    looseMode: true,
  });

  const parsedBaseUrl = new URL(baseUrl);
  const baseHost = parsedBaseUrl.hostname;
  let cookieCount = 0;

  for (let line of content.split("\n")) {
    // Handle #HttpOnly_ prefix
    if (line.startsWith("#HttpOnly_")) {
      line = line.slice(10);
    }
    // Skip comments and empty lines
    if (line.startsWith("#") || !line.trim()) {
      continue;
    }

    // Netscape format: domain \t flag \t path \t secure \t expires \t name \t value
    const parts = line.split("\t");
    if (parts.length >= 7) {
      const [domain, , cookiePath, secure, expires, name, value] = parts;

      // Build cookie URL — the domain the cookie belongs to
      const cleanDomain = domain.startsWith(".") ? domain.slice(1) : domain;
      const cookieUrl = `${secure === "TRUE" ? "https" : "http"}://${cleanDomain}`;

      // Build the Set-Cookie string
      let cookieStr = `${name}=${value}; Path=${cookiePath}`;
      if (domain.startsWith(".")) {
        cookieStr += `; Domain=${domain}`;
      }
      if (secure === "TRUE") {
        cookieStr += "; Secure";
      }
      if (expires !== "0") {
        cookieStr += `; Expires=${new Date(Number.parseInt(expires, 10) * 1000).toUTCString()}`;
      }

      try {
        const cookie = Cookie.parse(cookieStr);
        if (cookie) {
          jar.setCookieSync(cookie, cookieUrl);
          cookieCount++;
        }
      } catch {
        // Skip invalid cookies
      }
    }
  }

  console.error(`Loaded ${cookieCount} cookies from ${filePath}`);

  // Debug: show cookies that match our target domain
  try {
    const matchingCookies = jar.getCookiesSync(baseUrl);
    console.error(`Cookies matching ${baseHost}: ${matchingCookies.map((c) => c.key).join(", ") || "(none)"}`);
  } catch {
    console.error(`Warning: could not check cookie matching for ${baseUrl}`);
  }

  return jar;
}

// ---- Cookie Hot-Reload ----

export async function reloadCookiesIfChanged(config: TestRailConfig): Promise<void> {
  if (!config.cookiePath) return;

  if (cookieReloadLock) {
    await cookieReloadLock;
    return;
  }

  cookieReloadLock = (async () => {
    try {
      const stat = fs.statSync(config.cookiePath!);
      const mtime = stat.mtimeMs;

      if (mtime !== lastCookieMtime) {
        console.error(
          lastCookieMtime === 0
            ? `Loading cookie file: ${config.cookiePath}`
            : `Cookie file changed, reloading: ${config.cookiePath}`,
        );
        lastCookieMtime = mtime;
        const newJar = parseCookieFile(config.cookiePath!, config.baseUrl);
        cookieJar = newJar;
        activeFetch = newJar ? (fetchCookie(nodeFetch, newJar) as unknown as FetchFn) : nodeFetch;
        initialSessionRequestMade = false;
      }
    } catch {
      if (cookieJar) {
        console.error("Cookie file removed, clearing cached cookies");
        cookieJar = null;
        activeFetch = nodeFetch;
        lastCookieMtime = 0;
        initialSessionRequestMade = false;
      }
    }
  })();

  try {
    await cookieReloadLock;
  } finally {
    cookieReloadLock = null;
  }
}

// ---- Session Warmup (handles SSO redirects, captures TestRail session cookie) ----

/**
 * Check if we already have a valid tr_session cookie. Returns true if API is accessible.
 */
export async function checkExistingSession(config: TestRailConfig): Promise<boolean> {
  if (!cookieJar) return false;

  try {
    const cookies = cookieJar.getCookiesSync(config.baseUrl);
    const hasSession = cookies.some((c) => c.key === "tr_session");
    if (!hasSession) return false;

    // Verify the session is actually valid with a lightweight API call
    const apiUrl = `${config.baseUrl}/index.php?/api/v2/get_current_user`;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (config.email && config.credential) {
      headers.Authorization = buildAuthHeader(config);
    }
    const resp = await activeFetch(apiUrl, { headers, redirect: "follow" });
    if (resp.ok) {
      console.error("Existing tr_session cookie is valid");
      return true;
    }
    // Consume body to free resources
    await resp.text();
  } catch {
    // Fall through to SSO flow
  }
  return false;
}

/**
 * Parse an HTML page for auto-submit form (SAML IDP intermediate pages).
 * Returns null if no form found.
 */
export function parseAutoSubmitForm(html: string): { action: string; fields: [string, string][] } | null {
  const actionMatch = html.match(/action="([^"]+)"/);
  if (!actionMatch) return null;

  const fields: [string, string][] = [];
  const inputRegex = /<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"[^>]*>/g;
  let match: RegExpExecArray | null;
  while ((match = inputRegex.exec(html)) !== null) {
    fields.push([match[1], match[2]]);
  }

  // Also handle value before name order: <input value="..." name="...">
  const inputRegex2 = /<input[^>]*value="([^"]*)"[^>]*name="([^"]+)"[^>]*>/g;
  while ((match = inputRegex2.exec(html)) !== null) {
    // Only add if not already captured (check by name)
    if (!fields.some(([n]) => n === match![2])) {
      fields.push([match[2], match[1]]);
    }
  }

  if (fields.length === 0) return null;

  // Decode HTML entities in action URL
  const action = actionMatch[1].replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');

  return { action, fields };
}

/**
 * Complete the full SSO flow:
 * 1. Hit redirect_sso — follows SSO/IDP redirects, lands on IDP intermediate page
 * 2. Parse the SAML auto-submit form (SAMLResponse + RelayState)
 * 3. POST the form back to TestRail's ACS endpoint → get tr_session cookie
 */
export async function performSsoLogin(config: TestRailConfig): Promise<boolean> {
  console.error("Starting SSO login flow...");

  try {
    // Step 1: Hit the SSO redirect endpoint — SSO cookies handle the IDP auth
    const ssoUrl = `${config.baseUrl}/index.php?/auth/redirect_sso`;
    console.error(`SSO Step 1: ${ssoUrl}`);
    const r1 = await activeFetch(ssoUrl, { redirect: "follow" });
    const html1 = await r1.text();

    // Step 2: Parse the IDP intermediate form
    const form = parseAutoSubmitForm(html1);
    if (!form) {
      // If no form, check if we already landed on the dashboard
      if (html1.includes("dashboard") || html1.includes("Dashboard")) {
        console.error("SSO: Landed directly on dashboard (no form submission needed)");
        return true;
      }
      console.error("SSO: No auto-submit form found in IDP response");
      console.error(`SSO: Response URL: ${r1.url}`);
      console.error(`SSO: Response size: ${html1.length}, first 200: ${html1.substring(0, 200)}`);
      return false;
    }

    console.error(`SSO Step 2: Submitting SAML form to ${form.action} (${form.fields.map(([n]) => n).join(", ")})`);

    // Step 3: POST the SAML response back to TestRail's ACS endpoint
    const formBody = new URLSearchParams();
    for (const [name, value] of form.fields) {
      formBody.append(name, value);
    }

    const r2 = await activeFetch(form.action, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody.toString(),
      redirect: "follow",
    });
    const html2 = await r2.text();

    // Check if we need another hop (some SSO setups have multiple redirects)
    const form2 = parseAutoSubmitForm(html2);
    if (form2 && (form2.action.includes(config.baseUrl) || form2.action.includes("auth"))) {
      console.error(`SSO Step 3: Additional form hop to ${form2.action}`);
      const formBody2 = new URLSearchParams();
      for (const [name, value] of form2.fields) {
        formBody2.append(name, value);
      }
      await activeFetch(form2.action, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formBody2.toString(),
        redirect: "follow",
      });
    }

    // Verify we got a tr_session cookie
    if (cookieJar) {
      const cookies = cookieJar.getCookiesSync(config.baseUrl);
      const session = cookies.find((c) => c.key === "tr_session");
      if (session) {
        console.error("SSO login successful — tr_session cookie obtained");
        return true;
      }
    }

    console.error("SSO: Flow completed but no tr_session cookie found");
    return false;
  } catch (error) {
    console.error("SSO login flow failed:", error);
    return false;
  }
}

export async function ensureSession(config: TestRailConfig): Promise<void> {
  if (!config.cookiePath) return;

  await reloadCookiesIfChanged(config);

  if (!cookieJar || initialSessionRequestMade) return;

  try {
    // First check if we already have a valid session
    if (await checkExistingSession(config)) {
      initialSessionRequestMade = true;
      return;
    }

    // No valid session — perform full SSO login
    const success = await performSsoLogin(config);
    if (success) {
      console.error("SSO session established successfully");
    } else {
      console.error(
        "SSO login did not produce a session. API calls may fail.\n" +
          "Ensure SSO cookies are fresh (re-authenticate with your SSO provider)",
      );
    }

    initialSessionRequestMade = true;
  } catch (error) {
    console.error("Session warmup failed:", error);
    initialSessionRequestMade = true;
  }
}

// ---- Auth Header ----

export function buildAuthHeader(config: TestRailConfig): string {
  const encoded = Buffer.from(`${config.email}:${config.credential}`).toString("base64");
  return `Basic ${encoded}`;
}

// ---- Build Headers ----

export function buildHeaders(config: TestRailConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.email && config.credential) {
    headers.Authorization = buildAuthHeader(config);
  }
  return headers;
}

// ---- Core Request ----

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000;

export async function testRailRequest<T>(
  config: TestRailConfig,
  method: "GET" | "POST",
  endpoint: string,
  body?: Record<string, unknown>,
  queryParams?: Record<string, string | number | boolean | undefined>,
): Promise<T> {
  await ensureSession(config);

  const url = new URL(`${config.baseUrl}/index.php?/api/v2/${endpoint}`);

  if (queryParams) {
    for (const [key, value] of Object.entries(queryParams)) {
      if (value !== undefined && value !== null) {
        url.searchParams.append(key, String(value));
      }
    }
  }

  const headers = buildHeaders(config);

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const response = await activeFetch(url.toString(), {
      method,
      headers,
      body: method === "POST" && body ? JSON.stringify(body) : undefined,
      redirect: "follow",
    });

    if (response.status === 429) {
      const retryAfter = response.headers.get("Retry-After");
      const waitMs = retryAfter
        ? parseInt(retryAfter, 10) * 1000
        : INITIAL_BACKOFF_MS * Math.pow(2, attempt);

      if (attempt < MAX_RETRIES) {
        console.error(`Rate limited. Retrying in ${waitMs}ms (attempt ${attempt + 1}/${MAX_RETRIES})`);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }
    }

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`TestRail API error ${response.status}: ${errorBody}`);
    }

    const text = await response.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  }

  throw new Error("Max retries exceeded for TestRail API request");
}

// ---- Paginated List Helper ----

export async function testRailPaginatedRequest<T>(
  config: TestRailConfig,
  endpoint: string,
  dataKey: string,
  queryParams?: Record<string, string | number | boolean | undefined>,
): Promise<PaginatedResponse<T>> {
  const raw = await testRailRequest<Record<string, unknown>>(
    config,
    "GET",
    endpoint,
    undefined,
    queryParams,
  );

  if (Array.isArray(raw)) {
    return {
      offset: 0,
      limit: raw.length,
      size: raw.length,
      _links: { next: null, prev: null },
      items: raw as T[],
    };
  }

  return {
    offset: (raw.offset as number) ?? 0,
    limit: (raw.limit as number) ?? 250,
    size: (raw.size as number) ?? 0,
    _links: (raw._links as { next: string | null; prev: string | null }) ?? {
      next: null,
      prev: null,
    },
    items: (raw[dataKey] as T[]) ?? [],
  };
}

// ---- File Upload (multipart/form-data) ----

export async function uploadAttachment(
  config: TestRailConfig,
  endpoint: string,
  filePath: string,
): Promise<unknown> {
  await ensureSession(config);

  const url = `${config.baseUrl}/index.php?/api/v2/${endpoint}`;
  const fileData = fs.readFileSync(filePath);
  const fileName = path.basename(filePath);

  const boundary = `----FormBoundary${Date.now()}`;
  const bodyBuffer = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="attachment"; filename="${fileName}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    ),
    fileData,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);

  const headers: Record<string, string> = {
    "Content-Type": `multipart/form-data; boundary=${boundary}`,
  };
  if (config.email && config.credential) {
    headers.Authorization = buildAuthHeader(config);
  }

  const response = await activeFetch(url, {
    method: "POST",
    headers,
    body: bodyBuffer,
    redirect: "follow",
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`TestRail upload error ${response.status}: ${errorBody}`);
  }

  const text = await response.text();
  if (!text) return { success: true };
  return JSON.parse(text);
}
