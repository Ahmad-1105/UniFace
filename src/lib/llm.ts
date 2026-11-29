// Single place that talks to an LLM provider. Swap providers via env only.
// Uses plain fetch, no SDKs. Never logs prompts, messages or keys.

type Provider = "gemini" | "openai" | "anthropic";

const DEFAULT_MODELS: Record<Provider, string> = {
  gemini: "gemini-2.0-flash",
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

export function llmInfo(): { mode: "local" | "llm"; label: string } {
  const c = config();
  return c ? { mode: "llm", label: `${c.provider} · ${c.model}` } : { mode: "local", label: "Built-in local engine" };
}

export function llmAvailable(): boolean {
  return config() !== null;
}

export async function complete(opts: { system: string; user: string; json?: boolean; maxTokens?: number }): Promise<string> {
  const c = config();
  if (!c) throw new Error("LLM not configured");
  const maxTokens = opts.maxTokens ?? 600;
  const signal = AbortSignal.timeout(20000);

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
