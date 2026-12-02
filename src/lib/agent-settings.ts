/**
 * Agent & automation toggles.
 *
 * Stored separately from the main workspace state in localStorage
 * (`creator-hub-agent:v1`) so flipping a helper on or off never touches
 * workspace data. Everything here is deterministic and runs in the browser —
 * no API keys, no network calls, no paid services.
 */

export interface AgentSettings {
  /** On-device agent helpers (Agent page). */
  helpers: {
    dealReply: boolean;
    claimSummary: boolean;
    invoiceReminder: boolean;
    contentIdeas: boolean;
  };
  /** Built-in automations (Settings → Automations). */
  automations: {
    weeklyDigest: boolean;
    overdueInvoices: boolean;
    licenseExpiry: boolean;
    claimDeadlines: boolean;
  };
}

export const AGENT_SETTINGS_KEY = "creator-hub-agent:v1";

export const DEFAULT_AGENT_SETTINGS: AgentSettings = {
  helpers: {
    dealReply: true,
    claimSummary: true,
    invoiceReminder: true,
    contentIdeas: true,
  },
  automations: {
    weeklyDigest: true,
    overdueInvoices: true,
    licenseExpiry: true,
    claimDeadlines: true,
  },
};

export function loadAgentSettings(): AgentSettings {
  if (typeof window === "undefined") return DEFAULT_AGENT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(AGENT_SETTINGS_KEY);
    if (!raw) return DEFAULT_AGENT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AgentSettings>;
    return {
      helpers: { ...DEFAULT_AGENT_SETTINGS.helpers, ...(parsed.helpers ?? {}) },
      automations: { ...DEFAULT_AGENT_SETTINGS.automations, ...(parsed.automations ?? {}) },
    };
  } catch {
    return DEFAULT_AGENT_SETTINGS;
  }
}

export function saveAgentSettings(settings: AgentSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AGENT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be full or blocked; toggles simply won't persist.
  }
}
