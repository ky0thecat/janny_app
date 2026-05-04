import fs from "node:fs/promises";
import path from "node:path";

const DEFAULT_SETTINGS = {
  provider: "openai",
  model: "",
  apiKey: "",
  baseUrl: ""
};

export async function readApiSettings(root) {
  const filePath = settingsPath(root);
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return normalizeSettings(JSON.parse(raw));
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { ...DEFAULT_SETTINGS };
    }
    throw new Error(`Could not read api-settings.json: ${error.message}`);
  }
}

export async function writeApiSettings(root, settings) {
  const filePath = settingsPath(root);
  const normalized = normalizeSettings(settings);
  await fs.writeFile(filePath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
  return normalized;
}

function settingsPath(root) {
  return path.join(root, "api-settings.json");
}

function normalizeSettings(settings) {
  return {
    provider: stringValue(settings?.provider) || DEFAULT_SETTINGS.provider,
    model: stringValue(settings?.model),
    apiKey: stringValue(settings?.apiKey),
    baseUrl: stringValue(settings?.baseUrl)
  };
}

function stringValue(value) {
  return typeof value === "string" ? value.trim() : "";
}
