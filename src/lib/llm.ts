// Single place that talks to an LLM provider. Swap providers via env only.
// Uses plain fetch, no SDKs. Never logs prompts, messages or keys.

type Provider = "gemini" | "openai" | "anthropic";

const DEFAULT_MODELS: Record<Provider, string> = {
  gemini: "gemini-3.5-flash", // gemini-2.0/2.5-flash are retired for new keys
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
};

function config(): { provider: Provider; key: string; model: string } | null {
  const key = process.env.LLM_API_KEY?.trim();
  if (!key) return null;
  const raw = (process.env.LLM_PROVIDER || "gemini").trim().toLowerCase();
  const provider: Provider = raw === "openai" || raw === "anthropic" ? raw : "gemini";
  const model = process.env.LLM_MODEL?.trim() || DEFAULT_MODELS[provider];
  return { provider, key, model };
}

export type LlmFeature = "draft" | "extract" | "ask";

/** Which features use the LLM. LLM_FEATURES=draft,extract,ask (default: all). Others use the local engine. */
function features(): Set<LlmFeature> {
  const raw = process.env.LLM_FEATURES?.trim();
  if (!raw) return new Set(["draft", "extract", "ask"]);
  return new Set(raw.split(",").map((s) => s.trim().toLowerCase()).filter((s): s is LlmFeature => s === "draft" || s === "extract" || s === "ask"));
}

export function llmInfo(): { mode: "local" | "llm"; label: string } {
  const c = config();
  if (!c || features().size === 0) return { mode: "local", label: "Built-in local engine" };
  const f = features();
  const names = { draft: "replies", extract: "schedule", ask: "Ask" } as const;
  const scope = f.size === 3 ? "" : ` (${[...f].map((x) => names[x]).join(", ")}; rest local)`;
  return { mode: "llm", label: `${c.provider} · ${c.model}${scope}` };
}

export function llmEnabledFor(feature: LlmFeature): boolean {
  return config() !== null && features().has(feature);
}

export async function complete(opts: { system: string; user: string; json?: boolean; maxTokens?: number }): Promise<string> {
  const c = config();
  if (!c) throw new Error("LLM not configured");
  // Newer models spend part of the output budget on internal reasoning, so keep this generous.
  const maxTokens = opts.maxTokens ?? 2048;
  const signal = AbortSignal.timeout(15000);

  if (c.provider === "gemini") {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": c.key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts: [{ text: opts.user }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0.4, ...(opts.json ? { responseMimeType: "application/json" } : {}) },
      }),
      signal,
    });
    if (!res.ok) throw new Error(`Gemini error ${res.status}`);
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  }

  if (c.provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.key}` },
      body: JSON.stringify({
        model: c.model,
        max_tokens: maxTokens,
        temperature: 0.4,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal,
    });
    if (!res.ok) throw new Error(`OpenAI error ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? "";
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": c.key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: c.model,
      max_tokens: maxTokens,
      temperature: 0.4,
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
    }),
    signal,
  });
  if (!res.ok) throw new Error(`Anthropic error ${res.status}`);
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  return data.content?.filter((b) => b.type === "text").map((b) => b.text ?? "").join("") ?? "";
}
