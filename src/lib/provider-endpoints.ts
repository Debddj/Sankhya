import type { AIProvider } from "@/db/types";

const ALLOWED_HOSTS: Record<Exclude<AIProvider, "NONE">, readonly string[]> = {
  OPENAI: ["api.openai.com"],
  ANTHROPIC: ["api.anthropic.com"],
  GEMINI: ["generativelanguage.googleapis.com"],
  OLLAMA: ["localhost", "127.0.0.1", "::1", "[::1]"],
};

/** Endpoints are locked to each provider's official host; Ollama may only target localhost. */
export function isAllowedProviderEndpoint(provider: AIProvider, endpoint: string | undefined) {
  const value = endpoint?.trim();
  if (!value) return true;
  if (provider === "NONE") return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (provider === "OLLAMA") {
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return ALLOWED_HOSTS.OLLAMA.includes(url.hostname.toLowerCase());
  }
  if (url.protocol !== "https:") return false;
  return ALLOWED_HOSTS[provider].includes(url.hostname.toLowerCase());
}
