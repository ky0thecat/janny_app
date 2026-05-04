import {
  Clipboard,
  ExternalLink,
  Eye,
  EyeOff,
  FileSearch,
  KeyRound,
  Loader2,
  MessageCircle,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Wand2
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";

const PROVIDERS = [
  {
    id: "openai",
    label: "OpenAI",
    modelPlaceholder: "gpt-4.1-mini",
    keyPlaceholder: "sk-..."
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    modelPlaceholder: "openai/gpt-4.1-mini",
    keyPlaceholder: "sk-or-..."
  },
  {
    id: "anthropic",
    label: "Anthropic",
    modelPlaceholder: "claude-...",
    keyPlaceholder: "sk-ant-..."
  },
  {
    id: "google",
    label: "Gemini",
    modelPlaceholder: "gemini-...",
    keyPlaceholder: "AIza..."
  },
  {
    id: "nanogpt",
    label: "NanoGPT",
    modelPlaceholder: "openai/gpt-5.2",
    keyPlaceholder: "NanoGPT key"
  },
  {
    id: "compatible",
    label: "Compatible",
    modelPlaceholder: "model-id",
    keyPlaceholder: "provider key"
  }
];

export default function App() {
  const [url, setUrl] = useState("");
  const [character, setCharacter] = useState(null);
  const [summary, setSummary] = useState("");
  const [provider, setProvider] = useState("openai");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [status, setStatus] = useState({ type: "idle", message: "" });
  const [isFetching, setIsFetching] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatDraft, setChatDraft] = useState("");

  useEffect(() => {
    let alive = true;

    fetch("/api/settings")
      .then((response) => response.json())
      .then((data) => {
        if (!alive || !data?.settings) {
          return;
        }

        setProvider(data.settings.provider || "openai");
        setModel(data.settings.model || "");
        setApiKey(data.settings.apiKey || "");
        setBaseUrl(data.settings.baseUrl || "");
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, []);

  const selectedProvider = useMemo(
    () => PROVIDERS.find((item) => item.id === provider) ?? PROVIDERS[0],
    [provider]
  );

  const definitionRows = useMemo(() => {
    if (!character?.definition) {
      return [];
    }

    return [
      ["Personality", character.definition.personality],
      ["Scenario", character.definition.scenario],
      ["First Message", character.definition.firstMessage],
      ["Example Dialogs", character.definition.exampleDialogs]
    ].filter(([, value]) => value);
  }, [character]);

  async function fetchCharacter(event) {
    event?.preventDefault();
    setStatus({ type: "idle", message: "" });
    setSummary("");
    setChatMessages([]);
    setCopied(false);
    setIsFetching(true);

    try {
      const data = await postJson("/api/character", { url });
      setCharacter(data.character);
      setStatus({
        type: "success",
        message: `Read ${data.character.name} from JannyAI.`
      });
    } catch (error) {
      setCharacter(null);
      setStatus({ type: "error", message: error.message });
    } finally {
      setIsFetching(false);
    }
  }

  async function summarize(event) {
    event?.preventDefault();
    setCopied(false);

    if (!character) {
      setStatus({ type: "error", message: "Fetch a character first." });
      return;
    }

    setStatus({ type: "idle", message: "" });
    setIsSummarizing(true);

    try {
      const data = await postJson("/api/summarize", {
        provider,
        apiKey,
        model,
        baseUrl,
        character
      });
      setSummary(data.summary);
      setStatus({ type: "success", message: "Summary ready." });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    } finally {
      setIsSummarizing(false);
    }
  }

  async function saveSettings() {
    setIsSavingSettings(true);
    setStatus({ type: "idle", message: "" });

    try {
      await postJson("/api/settings", {
        settings: {
          provider,
          model,
          apiKey,
          baseUrl
        }
      });
      setStatus({ type: "success", message: "Saved API settings to api-settings.json." });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    } finally {
      setIsSavingSettings(false);
    }
  }

  async function askCharacter(event) {
    event?.preventDefault();
    const question = chatDraft.trim();

    if (!character) {
      setStatus({ type: "error", message: "Fetch a character first." });
      return;
    }

    if (!question) {
      return;
    }

    const outgoing = [...chatMessages, { role: "user", content: question }];
    setChatMessages(outgoing);
    setChatDraft("");
    setIsAsking(true);
    setStatus({ type: "idle", message: "" });

    try {
      const data = await postJson("/api/chat", {
        provider,
        apiKey,
        model,
        baseUrl,
        character,
        messages: outgoing
      });
      setChatMessages([...outgoing, { role: "assistant", content: data.answer }]);
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    } finally {
      setIsAsking(false);
    }
  }

  async function copySummary() {
    if (!summary) {
      return;
    }

    await navigator.clipboard.writeText(summary);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  function resetAll() {
    setUrl("");
    setCharacter(null);
    setSummary("");
    setChatMessages([]);
    setChatDraft("");
    setStatus({ type: "idle", message: "" });
    setCopied(false);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">JanitorAI to JannyAI</p>
          <h1>Janny Bot Summarizer</h1>
        </div>
        <button className="ghost-button" type="button" onClick={resetAll}>
          <RotateCcw aria-hidden="true" size={18} />
          Reset
        </button>
      </header>

      <section className="workspace">
        <form className="panel link-panel" onSubmit={fetchCharacter}>
          <div className="panel-heading">
            <FileSearch aria-hidden="true" size={20} />
            <h2>Character Link</h2>
          </div>
          <label className="field">
            <span>JanitorAI or JannyAI URL</span>
            <input
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://janitorai.com/characters/..."
              required
            />
          </label>
          <div className="action-row">
            <button className="primary-button" type="submit" disabled={isFetching}>
              {isFetching ? (
                <Loader2 className="spin" aria-hidden="true" size={18} />
              ) : (
                <Wand2 aria-hidden="true" size={18} />
              )}
              Read bot
            </button>
            {character?.source?.jannyUrl ? (
              <a className="text-link" href={character.source.jannyUrl} target="_blank" rel="noreferrer">
                Open JannyAI
                <ExternalLink aria-hidden="true" size={15} />
              </a>
            ) : null}
          </div>
        </form>

        <form className="panel provider-panel" onSubmit={summarize}>
          <div className="panel-heading">
            <KeyRound aria-hidden="true" size={20} />
            <h2>Summarizer</h2>
          </div>

          <div className="segmented" role="tablist" aria-label="AI provider">
            {PROVIDERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={provider === item.id}
                className={provider === item.id ? "active" : ""}
                onClick={() => setProvider(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="provider-fields">
            <label className="field">
              <span>Model</span>
              <input
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder={selectedProvider.modelPlaceholder}
                required
              />
            </label>

            <label className="field key-field">
              <span>API key</span>
              <div className="password-wrap">
                <input
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder={selectedProvider.keyPlaceholder}
                  autoComplete="off"
                  required
                />
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setShowKey((value) => !value)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                </button>
              </div>
            </label>
          </div>

          {provider === "compatible" ? (
            <label className="field">
              <span>Base URL</span>
              <input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="https://provider.example.com/v1"
                required
              />
            </label>
          ) : null}

          <div className="provider-actions">
            <button
              className="ghost-button"
              type="button"
              onClick={saveSettings}
              disabled={isSavingSettings}
            >
              {isSavingSettings ? (
                <Loader2 className="spin" aria-hidden="true" size={18} />
              ) : (
                <Save aria-hidden="true" size={18} />
              )}
              Save settings
            </button>
            <button className="primary-button" type="submit" disabled={isSummarizing || !character}>
              {isSummarizing ? (
                <Loader2 className="spin" aria-hidden="true" size={18} />
              ) : (
                <Sparkles aria-hidden="true" size={18} />
              )}
              Summarize
            </button>
          </div>
        </form>
      </section>

      {status.message ? <div className={`status ${status.type}`}>{status.message}</div> : null}

      <section className="results-grid">
        <article className="panel character-panel">
          <div className="panel-heading split">
            <div>
              <p className="eyebrow">Extracted bot</p>
              <h2>{character?.name ?? "No character loaded"}</h2>
            </div>
            {character?.isNsfw ? <span className="badge warning">NSFW</span> : null}
          </div>

          {character ? (
            <>
              <div className="identity-row">
                {character.avatarUrl ? (
                  <img className="avatar" src={character.avatarUrl} alt="" />
                ) : (
                  <div className="avatar empty" />
                )}
                <div className="facts">
                  {character.creatorName ? <span>Creator: {character.creatorName}</span> : null}
                  {character.tokens?.total ? (
                    <span>
                      Tokens: {formatNumber(character.tokens.permanent)} /{" "}
                      {formatNumber(character.tokens.total)}
                    </span>
                  ) : null}
                  {character.defuddled?.wordCount ? (
                    <span>Defuddled words: {formatNumber(character.defuddled.wordCount)}</span>
                  ) : null}
                </div>
              </div>

              {character.tags?.length ? (
                <div className="tag-row">
                  {character.tags.map((tag) => (
                    <span className="tag" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}

              {character.publicDescription ? (
                <section className="readout">
                  <h3>Description</h3>
                  <p>{character.publicDescription}</p>
                </section>
              ) : null}

              {definitionRows.length ? (
                <details className="definition">
                  <summary>Character definition</summary>
                  {definitionRows.map(([label, value]) => (
                    <section className="readout" key={label}>
                      <h3>{label}</h3>
                      <p>{value}</p>
                    </section>
                  ))}
                </details>
              ) : null}
            </>
          ) : (
            <div className="empty-state">Paste a link and read the bot.</div>
          )}
        </article>

        <article className="panel summary-panel">
          <div className="panel-heading split">
            <div>
              <p className="eyebrow">AI output</p>
              <h2>Summary</h2>
            </div>
            <button className="ghost-button compact" type="button" onClick={copySummary} disabled={!summary}>
              <Clipboard aria-hidden="true" size={17} />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          {summary ? (
            <pre className="summary-output">{summary}</pre>
          ) : (
            <div className="empty-state">Fetch a bot, add provider credentials, then summarize.</div>
          )}
        </article>

        <article className="panel chat-panel">
          <div className="panel-heading split">
            <div>
              <p className="eyebrow">Card Q&A</p>
              <h2>
                <MessageCircle aria-hidden="true" size={19} />
                Ask the card
              </h2>
            </div>
            <button
              className="ghost-button compact"
              type="button"
              onClick={() => setChatMessages([])}
              disabled={!chatMessages.length || isAsking}
              aria-label="Clear chat"
            >
              <Trash2 aria-hidden="true" size={17} />
              Clear
            </button>
          </div>

          <div className="chat-log">
            {chatMessages.length ? (
              chatMessages.map((message, index) => (
                <div className={`chat-message ${message.role}`} key={`${message.role}-${index}`}>
                  <span>{message.role === "assistant" ? "AI" : "You"}</span>
                  <p>{message.content}</p>
                </div>
              ))
            ) : (
              <div className="empty-state chat-empty">Ask anything about the bot card</div>
            )}
            {isAsking ? (
              <div className="chat-message assistant">
                <span>AI</span>
                <p>Thinking...</p>
              </div>
            ) : null}
          </div>

          <form className="chat-form" onSubmit={askCharacter}>
            <input
              value={chatDraft}
              onChange={(event) => setChatDraft(event.target.value)}
              placeholder="Ask anything about the bot."
              disabled={!character || isAsking}
            />
            <button
              className="primary-button"
              type="submit"
              disabled={!character || isAsking || !chatDraft.trim()}
            >
              {isAsking ? (
                <Loader2 className="spin" aria-hidden="true" size={18} />
              ) : (
                <Send aria-hidden="true" size={18} />
              )}
              Ask
            </button>
          </form>
        </article>
      </section>
    </main>
  );
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error ?? "Request failed.");
  }
  return data;
}

function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }
  return new Intl.NumberFormat().format(Number(value));
}
