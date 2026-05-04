import * as cheerio from "cheerio";
import { Defuddle } from "defuddle/node";
import { parseHTML } from "linkedom";

const HOSTS = new Set(["janitorai.com", "jannyai.com", "api.jannyai.com"]);
const SECTION_LABELS = ["Personality", "Scenario", "First Message", "Example Dialogs"];

export async function fetchCharacterFromUrl(rawUrl) {
  const urls = buildJannyUrls(rawUrl);
  const response = await fetch(urls.apiUrl, {
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "JannyBotSummarizer/0.1 (+local app)"
    }
  });

  if (!response.ok) {
    throw new Error(`JannyAI returned ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const astro = extractAstroCharacter($);
  const dom = extractDomCharacter($);
  const defuddled = await defuddlePage(html, urls.apiUrl);

  const definition = {
    personality: firstText(astro?.personality, dom.definition.personality),
    scenario: firstText(astro?.scenario, dom.definition.scenario),
    firstMessage: firstText(astro?.firstMessage, dom.definition.firstMessage),
    exampleDialogs: firstText(astro?.exampleDialogs, dom.definition.exampleDialogs)
  };

  const tags = normalizeTags(astro?.tags ?? dom.tags);
  const publicDescription = firstText(
    htmlToText(astro?.description),
    dom.publicDescription,
    defuddled.description
  );

  const character = {
    id: astro?.id ?? urls.characterId,
    slug: urls.slug,
    name: firstText(astro?.name, dom.name, defuddled.title, "Untitled character"),
    creatorName: firstText(astro?.creatorName, dom.creatorName),
    avatarUrl: firstText(astro?.imageUrl, dom.avatarUrl),
    isNsfw: Boolean(astro?.isNsfw || tags.some((tag) => tag.toLowerCase().includes("nsfw"))),
    tags,
    tokens: {
      permanent: toNullableNumber(astro?.permanentToken),
      total: toNullableNumber(astro?.totalToken)
    },
    stats: normalizeStats(astro?.stats),
    publicDescription,
    definition,
    rawDefinitionText: composeDefinitionText(definition),
    source: urls,
    defuddled: {
      title: defuddled.title,
      author: defuddled.author,
      description: defuddled.description,
      wordCount: defuddled.wordCount,
      extractedText: defuddled.extractedText
    },
    fetchedAt: new Date().toISOString()
  };

  character.promptText = composePromptText(character);
  return character;
}

export function buildJannyUrls(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new Error("Enter a JanitorAI or JannyAI character link.");
  }

  const withProtocol = /^https?:\/\//i.test(rawUrl.trim())
    ? rawUrl.trim()
    : `https://${rawUrl.trim()}`;

  let parsed;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error("That does not look like a valid URL.");
  }

  const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
  if (!HOSTS.has(host)) {
    throw new Error("Use a janitorai.com or jannyai.com character URL.");
  }

  const parts = parsed.pathname.split("/").filter(Boolean);
  const characterIndex = parts.findIndex((part) => part.toLowerCase() === "characters");
  const slug = parts[characterIndex + 1];
  if (characterIndex < 0 || !slug) {
    throw new Error("The URL needs a /characters/... path.");
  }

  const idMatch = slug.match(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  );

  return {
    characterId: idMatch?.[0] ?? null,
    slug,
    janitorUrl: `https://janitorai.com/characters/${slug}`,
    jannyUrl: `https://jannyai.com/characters/${slug}`,
    apiUrl: `https://api.jannyai.com/characters/${slug}`
  };
}

function extractAstroCharacter($) {
  let decoded = null;

  $("astro-island[props]").each((_, element) => {
    const propsText = $(element).attr("props");
    if (!propsText || !propsText.includes('"character"')) {
      return;
    }

    try {
      const props = decodeAstroValue(JSON.parse(propsText));
      if (props?.character?.name || props?.character?.id) {
        decoded = {
          ...props.character,
          imageUrl: props.imageUrl ?? props.character.imageUrl
        };
        return false;
      }
    } catch {
      return;
    }
  });

  return decoded;
}

function decodeAstroValue(value) {
  if (!Array.isArray(value) || value.length < 2 || typeof value[0] !== "number") {
    return value;
  }

  const [type, payload] = value;
  if (type === 1) {
    return Array.isArray(payload) ? payload.map(decodeAstroValue) : [];
  }

  if (type === 4) {
    return new Map(Array.isArray(payload) ? payload.map(decodeAstroValue) : []);
  }

  if (type === 5) {
    return new Set(Array.isArray(payload) ? payload.map(decodeAstroValue) : []);
  }

  return decodePlainAstroPayload(payload);
}

function decodePlainAstroPayload(payload) {
  if (!payload || typeof payload !== "object" || payload instanceof Date) {
    return payload;
  }

  if (Array.isArray(payload)) {
    return payload.map(decodeAstroValue);
  }

  return Object.fromEntries(
    Object.entries(payload).map(([key, value]) => [key, decodeAstroValue(value)])
  );
}

function extractDomCharacter($) {
  const definition = {};

  $("details li p").each((_, element) => {
    const paragraph = $(element);
    const labelText = normalizeText(paragraph.find("span.font-bold").first().text())
      .replace(/:$/, "")
      .trim();
    const normalizedLabel = SECTION_LABELS.find(
      (sectionLabel) => sectionLabel.toLowerCase() === labelText.toLowerCase()
    );

    if (!normalizedLabel) {
      return;
    }

    const clone = paragraph.clone();
    clone.find("span.font-bold").remove();
    definition[toCamelCase(normalizedLabel)] = normalizeText(clone.text());
  });

  const h1 = $("h1").first();
  const publicDescription = normalizeText(h1.nextAll(".markdown").first().text());
  const creatorName = normalizeText(
    $("h2")
      .filter((_, element) => $(element).text().includes("Creator:"))
      .first()
      .text()
      .replace("Creator:", "")
  );
  const avatarUrl = $("img[alt^='Avatar of']").first().attr("src") ?? "";
  const tags = h1
    .parent()
    .find("ul li span")
    .map((_, element) => normalizeText($(element).text()))
    .get()
    .filter(Boolean);

  return {
    name: normalizeText(h1.text()),
    publicDescription,
    creatorName,
    avatarUrl,
    tags,
    definition
  };
}

async function defuddlePage(html, url) {
  try {
    const { document } = parseHTML(html);
    const result = await Defuddle(document, url, {
      markdown: true,
      removeImages: true,
      useAsync: false
    });

    return {
      title: normalizeTitle(result.title),
      author: normalizeText(result.author),
      description: normalizeText(htmlToText(result.description)),
      extractedText: normalizeText(result.contentMarkdown ?? result.content),
      wordCount: result.wordCount ?? null
    };
  } catch (error) {
    return {
      title: "",
      author: "",
      description: "",
      extractedText: "",
      wordCount: null,
      error: error instanceof Error ? error.message : "Defuddle failed"
    };
  }
}

function composePromptText(character) {
  return normalizeText(
    [
      `Name: ${character.name}`,
      character.creatorName ? `Creator: ${character.creatorName}` : "",
      character.tags.length ? `Tags: ${character.tags.join(", ")}` : "",
      character.isNsfw ? "NSFW: yes" : "NSFW: no",
      character.publicDescription ? `Public description:\n${character.publicDescription}` : "",
      character.rawDefinitionText ? `Character definition:\n${character.rawDefinitionText}` : "",
      character.defuddled.extractedText
        ? `Defuddled page text:\n${truncate(character.defuddled.extractedText, 6000)}`
        : ""
    ]
      .filter(Boolean)
      .join("\n\n")
  );
}

function composeDefinitionText(definition) {
  return normalizeText(
    [
      definition.personality ? `Personality:\n${definition.personality}` : "",
      definition.scenario ? `Scenario:\n${definition.scenario}` : "",
      definition.firstMessage ? `First Message:\n${definition.firstMessage}` : "",
      definition.exampleDialogs ? `Example Dialogs:\n${definition.exampleDialogs}` : ""
    ]
      .filter(Boolean)
      .join("\n\n")
  );
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) {
    return [];
  }

  return tags
    .map((tag) => {
      if (typeof tag === "string") {
        return tag;
      }
      return tag?.name ?? tag?.label ?? tag?.title ?? "";
    })
    .map(normalizeText)
    .filter(Boolean);
}

function normalizeStats(stats) {
  if (!stats || typeof stats !== "object") {
    return {};
  }

  return {
    chatCount: toNullableNumber(stats.chatCount),
    messageCount: toNullableNumber(stats.messageCount),
    viewCount: toNullableNumber(stats.viewCount),
    downloadCount: toNullableNumber(stats.downloadCount),
    bookmarkCount: toNullableNumber(stats.bookmarkCount)
  };
}

function htmlToText(html) {
  if (!html || typeof html !== "string") {
    return "";
  }

  const $ = cheerio.load(`<main>${html}</main>`, null, false);
  $("br").replaceWith("\n");
  $("p, div, li, h1, h2, h3, h4, h5, h6").each((_, element) => {
    $(element).append("\n");
  });
  return normalizeText($("main").text());
}

function normalizeTitle(title) {
  return normalizeText(title).replace(/^Character\s*-\s*/i, "");
}

function normalizeText(text) {
  return String(text ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function firstText(...values) {
  for (const value of values) {
    const normalized = normalizeText(value);
    if (normalized) {
      return normalized;
    }
  }
  return "";
}

function toNullableNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toCamelCase(value) {
  return value
    .replace(/^\w/, (letter) => letter.toLowerCase())
    .replace(/\s+(\w)/g, (_, letter) => letter.toUpperCase());
}

function truncate(text, maxLength) {
  if (!text || text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}\n[truncated]`;
}
