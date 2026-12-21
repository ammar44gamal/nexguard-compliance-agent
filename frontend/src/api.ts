import type {
  ApproveResponse,
  ChatResponse,
  ExtractResponse,
  FromProfileResponse,
  PolicyDraft,
  ScopeResponse,
  ValidatePdfResponse,
  WizardEnvelope,
} from "./types";

export const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";

async function requestJson<T>(url: string, init: RequestInit = {}, timeoutMs = 90000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      let detail = response.statusText;
      try {
        const body = await response.json();
        detail = body?.detail ?? JSON.stringify(body);
      } catch {
        detail = await response.text();
      }
      throw new Error(`Backend returned ${response.status}: ${detail}`);
    }
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(`Request to ${url} timed out. Please try again.`);
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Could not connect to the FastAPI backend at ${url}. Make sure the server is running (uvicorn app.main:app --reload).`,
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export function checkHealth(apiUrl: string): Promise<{ status: string; service: string }> {
  return requestJson(`${apiUrl}/health`, { method: "GET" }, 5000);
}

export function validatePdf(
  apiUrl: string,
  file: File,
  existingFrameworks: string[],
): Promise<ValidatePdfResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("existing_frameworks", existingFrameworks.join(", "));
  return requestJson(`${apiUrl}/sessions/validate-pdf`, { method: "POST", body: form }, 90000);
}

export function extractFromSession(apiUrl: string, sessionId: string): Promise<ExtractResponse> {
  return requestJson(`${apiUrl}/sessions/${sessionId}/extract`, { method: "POST" }, 90000);
}

export function createSessionFromProfile(
  apiUrl: string,
  payload: WizardEnvelope,
): Promise<FromProfileResponse> {
  return requestJson(
    `${apiUrl}/sessions/from-profile`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    60000,
  );
}

export function runScopingRules(
  apiUrl: string,
  sessionId: string,
  answers: Array<{ question_id: string; key: string; answer: boolean }>,
): Promise<ScopeResponse> {
  return requestJson(
    `${apiUrl}/sessions/${sessionId}/scope`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers }),
    },
    60000,
  );
}

export function approveFrameworks(
  apiUrl: string,
  sessionId: string,
  approvedNames: string[],
  rejectedNames: string[],
): Promise<ApproveResponse> {
  return requestJson(
    `${apiUrl}/sessions/${sessionId}/approve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved_names: approvedNames, rejected_names: rejectedNames }),
    },
    60000,
  );
}

export function generatePolicyDraft(
  apiUrl: string,
  sessionId: string,
  policyTopic: string,
): Promise<PolicyDraft> {
  return requestJson(
    `${apiUrl}/sessions/${sessionId}/policy`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ policy_topic: policyTopic }),
    },
    90000,
  );
}

export function sendChatMessage(
  apiUrl: string,
  sessionId: string,
  message: string,
): Promise<ChatResponse> {
  return requestJson(
    `${apiUrl}/sessions/${sessionId}/chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    },
    90000,
  );
}
