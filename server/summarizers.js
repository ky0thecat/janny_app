const PROVIDER_LABELS = {
  openai: "OpenAI",
  openrouter: "OpenRouter",
  anthropic: "Anthropic",
  google: "Google Gemini",
  nanogpt: "NanoGPT",
  compatible: "OpenAI-compatible"
};

export async function summarizeCharacter({ provider, apiKey, model, baseUrl, character }) {
  const promptText = String(character?.promptText ?? "").trim();
  if (!promptText) {
    throw new Error("Fetch a character before summarizing.");
  }

  const input = truncate(promptText, 55000, "Input truncated before summarization.");
  const system = [
    "You summarize roleplay chatbot character cards for a user deciding what the bot is about.",
    "Be concise, neutral, and specific. Do not imitate the bot or continue the roleplay.",
    "If the card contains sexual, violent, coercive, or other mature material, describe it at a high level without erotic detail.",
    "Return Markdown with these headings: Overview, Premise, Character, User Role, Themes, Content Notes."
  ].join(" ");

  return generateWithProvider({
    provider,
    apiKey,
    model,
    baseUrl,
    system,
    messages: [{ role: "user", content: `Summarize this bot card.\n\n${input}` }],
    maxTokens: 900,
    emptyResponseError: "The provider response did not include a summary."
  });
}

export async function answerCharacterQuestion({
  provider,
  apiKey,
  model,
  baseUrl,
  character,
  messages
}) {
  const promptText = String(character?.promptText ?? "").trim();
  if (!promptText) {
    throw new Error("Fetch a character before asking questions.");
  }

  const history = normalizeChatMessages(messages);
  if (!history.length || history.at(-1)?.role !== "user") {
    throw new Error("Ask a question before sending.");
  }

  const context = truncate(promptText, 55000, "Character context truncated before Q&A.");
  const system = [
    "You answer questions about a roleplay chatbot character card.",
    "Use only the supplied character card as evidence.",
    "If the answer is directly stated, say so plainly.",
    "If it is not directly stated but can be reasonably inferred, label it as an inference or speculation and explain the clue.",
    "If the card does not support an answer, say that it is not stated.",
    "Do not imitate the character, continue the roleplay, or invent unsupported canon.",
    "For mature or sexual content, keep answers high-level and non-erotic."
  ].join(" ");

  return generateWithProvider({
    provider,
    apiKey,
    model,
    baseUrl,
    system,
    messages: [
      {
        role: "user",
        content: `Character card context:\n\n${context}`
      },
      {
        role: "assistant",
        content:
          "I have the character card context and will answer using direct evidence or clearly labeled inference."
      },
      ...history
    ],
    maxTokens: 700,
    emptyResponseError: "The provider response did not include an answer."
  });
}

async function generateWithProvider({
  provider,
  apiKey,
  model,
  baseUrl,
  system,
  messages,
  maxTokens,
  emptyResponseError
}) {
  const normalizedProvider = String(provider ?? "").trim().toLowerCase();
  const trimmedKey = String(apiKey ?? "").trim();
  const trimmedModel = String(model ?? "").trim();

  if (!PROVIDER_LABELS[normalizedProvider]) {
    throw new Error("Choose a supported AI provider.");
  }

  if (!trimmedKey) {
    throw new Error("Enter an API key for the selected provider.");
  }

  if (!trimmedModel) {
    throw new Error("Enter the model name to use.");
  }

  if (normalizedProvider === "anthropic") {
    return callAnthropic({
      apiKey: trimmedKey,
      model: trimmedModel,
      system,
      messages,
      maxTokens,
      emptyResponseError
    });
  }

  if (normalizedProvider === "google") {
    return callGemini({
      apiKey: trimmedKey,
      model: trimmedModel,
      system,
      messages,
      maxTokens,
      emptyResponseError
    });
  }

  return callOpenAiCompatible({
    apiKey: trimmedKey,
    model: trimmedModel,
    endpoint: providerEndpoint(normalizedProvider, baseUrl),
    system,
    messages,
    maxTokens,
    provider: normalizedProvider,
    emptyResponseError
  });
}

async function callOpenAiCompatible({
  apiKey,
  model,
  endpoint,
  system,
  messages,
  maxTokens,
  provider,
  emptyResponseError
}) {
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json"
  };

  if (provider === "openrouter") {
    headers["X-Title"] = "Janny Bot Summarizer";
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.25,
      max_tokens: maxTokens,
      stream: false,
      messages: [{ role: "system", content: system }, ...messages]
    })
  });

  const data = await parseProviderResponse(response, apiKey);
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error(emptyResponseError);
  }
  return content.trim();
}

async function callAnthropic({ apiKey, model, system, messages, maxTokens, emptyResponseError }) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      system,
      max_tokens: maxTokens,
      temperature: 0.25,
      messages: mergeConsecutiveMessages(messages)
    })
  });

  const data = await parseProviderResponse(response, apiKey);
  const content = data?.content
    ?.map((part) => (part?.type === "text" ? part.text : ""))
    .join("")
    .trim();

  if (!content) {
    throw new Error(emptyResponseError);
  }
  return content;
}

async function callGemini({ apiKey, model, system, messages, maxTokens, emptyResponseError }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: system }]
      },
      contents: messages.map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }]
      })),
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: maxTokens
      }
    })
  });

  const data = await parseProviderResponse(response, apiKey);
  const content = data?.candidates?.[0]?.content?.parts
    ?.map((part) => part?.text ?? "")
    .join("")
    .trim();

  if (!content) {
    throw new Error(emptyResponseError);
  }
  return content;
}

function providerEndpoint(provider, baseUrl) {
  if (provider === "openai") {
    return "https://api.openai.com/v1/chat/completions";
  }

  if (provider === "openrouter") {
    return "https://openrouter.ai/api/v1/chat/completions";
  }

  if (provider === "nanogpt") {
    return "https://nano-gpt.com/api/v1/chat/completions";
  }

  return openAiCompatibleChatUrl(baseUrl);
}

function openAiCompatibleChatUrl(baseUrl) {
  const trimmed = String(baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error("Enter a base URL for the OpenAI-compatible provider.");
  }

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("The compatible provider base URL is not valid.");
  }

  if (!/^https?:$/i.test(url.protocol)) {
    throw new Error("The compatible provider base URL must start with http or https.");
  }

  if (url.pathname.endsWith("/chat/completions")) {
    return url.toString();
  }

  if (url.pathname.endsWith("/v1")) {
    return `${url.toString().replace(/\/+$/, "")}/chat/completions`;
  }

  return `${url.toString().replace(/\/+$/, "")}/v1/chat/completions`;
}

function normalizeChatMessages(messages) {
  if (!Array.isArray(messages)) {
    return [];
  }

  return messages
    .map((message) => ({
      role: message?.role === "assistant" ? "assistant" : "user",
      content: String(message?.content ?? "").trim()
    }))
    .filter((message) => message.content)
    .slice(-12);
}

function mergeConsecutiveMessages(messages) {
  const merged = [];

  for (const message of messages) {
    const previous = merged.at(-1);
    if (previous?.role === message.role) {
      previous.content = `${previous.content}\n\n${message.content}`;
    } else {
      merged.push({ ...message });
    }
  }

  return merged;
}

async function parseProviderResponse(response, apiKey) {
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const message =
      data?.error?.message ??
      data?.error ??
      data?.message ??
      data?.raw ??
      `${response.status} ${response.statusText}`;
    throw new Error(sanitizeProviderError(String(message), apiKey));
  }

  return data;
}

function sanitizeProviderError(message, apiKey) {
  const trimmed = message.slice(0, 1000);
  return apiKey ? trimmed.replaceAll(apiKey, "[redacted]") : trimmed;
}

function truncate(text, maxLength, note) {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}\n\n[${note}]`;
}
