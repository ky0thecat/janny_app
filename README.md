# Janny Bot Summarizer

A local React app for reading JanitorAI/JannyAI character cards, extracting the character definition from JannyAI, summarizing the bot with your chosen AI provider, and asking follow-up questions about the card.

## Features

- Paste a JanitorAI or JannyAI character URL.
- Automatically maps JanitorAI links to the corresponding JannyAI character page.
- Extracts public description, tags, creator, token info, and hidden character definition fields.
- Uses Defuddle as a cleanup/fallback parser for readable page text.
- Summarizes the bot with OpenAI, OpenRouter, Anthropic, Gemini, NanoGPT, or any OpenAI-compatible API.
- Lets you chat with the extracted bot card, asking evidence-based questions and getting direct answers or labeled speculation.
- Saves API settings to `api-settings.json` and reloads them when the app starts.
- Includes a Windows batch file for starting the app locally.

## Requirements

- Node.js with npm
- Internet access for fetching JannyAI pages and calling your selected AI provider

## Quick Start

On Windows, double-click:

```bat
run-localhost.bat
```

That script installs dependencies if needed, starts the app on `http://localhost:5173`, and opens it in your browser.

## Manual Setup

Install dependencies:

```bash
npm install
```

Start the local app:

```bash
npm run dev -- --port 5173
```

Open:

```text
http://localhost:5173
```

Build the production client:

```bash
npm run build
```

Run the production preview server:

```bash
npm run preview -- --port 5173
```

## API Settings

Use the provider panel in the app to choose a provider, enter a model, and add your API key. Click **Save settings** to write those values to:

```text
api-settings.json
```

This file is ignored by Git because it may contain secrets. Do not share it.

NanoGPT uses the OpenAI-compatible endpoint:

```text
https://nano-gpt.com/api/v1/chat/completions
```

For custom OpenAI-compatible providers, enter the provider base URL. The app will normalize common forms like `/v1` and `/chat/completions`.

## How To Use

1. Paste a JanitorAI or JannyAI character link.
2. Click **Read bot**.
3. Review the extracted card details.
4. Select an AI provider and model.
5. Click **Summarize** to generate a bot summary.
6. Use **Ask the card** to ask questions about the extracted definition.

The Q&A feature is designed to answer from the card only. If something is not stated directly, the model should label it as inference or speculation.

## Project Structure

```text
server/
  index.js        Express server and API routes
  janny.js        JannyAI fetching and character extraction
  settings.js     api-settings.json persistence
  summarizers.js  AI provider adapters for summary and Q&A
src/
  App.jsx         React UI
  main.jsx        React entrypoint
  styles.css      App styling
run-localhost.bat Windows launcher
```

## Notes

- The app runs locally, but AI requests are sent to the provider you select.
- API keys are not bundled into the client build, but saving settings writes them to a local JSON file.
- If the page looks stale after a code change, refresh with `Ctrl+Shift+R`.
