import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchCharacterFromUrl } from "./janny.js";
import { readApiSettings, writeApiSettings } from "./settings.js";
import { answerCharacterQuestion, summarizeCharacter } from "./summarizers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const isProduction = process.env.NODE_ENV === "production" || process.argv.includes("--prod");
const port = readPort();

const app = express();
app.use(express.json({ limit: "1.5mb" }));

app.get("/api/health", (_, res) => {
  res.json({ ok: true });
});

app.post("/api/character", async (req, res) => {
  try {
    const character = await fetchCharacterFromUrl(req.body?.url);
    res.json({ character });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

app.get("/api/settings", async (_, res) => {
  try {
    const settings = await readApiSettings(root);
    res.json({ settings });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

app.post("/api/settings", async (req, res) => {
  try {
    const settings = await writeApiSettings(root, req.body?.settings);
    res.json({ settings });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

app.post("/api/summarize", async (req, res) => {
  try {
    const summary = await summarizeCharacter({
      provider: req.body?.provider,
      apiKey: req.body?.apiKey,
      model: req.body?.model,
      baseUrl: req.body?.baseUrl,
      character: req.body?.character
    });
    res.json({ summary });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    const answer = await answerCharacterQuestion({
      provider: req.body?.provider,
      apiKey: req.body?.apiKey,
      model: req.body?.model,
      baseUrl: req.body?.baseUrl,
      character: req.body?.character,
      messages: req.body?.messages
    });
    res.json({ answer });
  } catch (error) {
    res.status(400).json({ error: errorMessage(error) });
  }
});

if (isProduction) {
  app.use(express.static(path.join(root, "dist")));
  app.get(/.*/, (_, res) => {
    res.sendFile(path.join(root, "dist", "index.html"));
  });
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root,
    server: { middlewareMode: true },
    appType: "spa"
  });
  app.use(vite.middlewares);
}

app.listen(port, () => {
  console.log(`Janny Bot Summarizer running at http://localhost:${port}`);
});

function errorMessage(error) {
  if (error instanceof Error) {
    return error.message;
  }
  return "Something went wrong.";
}

function readPort() {
  const portArgIndex = process.argv.findIndex((arg) => arg === "--port");
  const cliPort = portArgIndex >= 0 ? Number(process.argv[portArgIndex + 1]) : NaN;
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(cliPort) && cliPort > 0) {
    return cliPort;
  }
  if (Number.isFinite(envPort) && envPort > 0) {
    return envPort;
  }
  return 5173;
}
