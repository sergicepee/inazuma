import {
  fetchPlayerVersionById,
  fetchPlayerVersions,
  getPlayerImage,
  InazumaApiError,
} from "@/lib/inazuma-api";

const officialCodexUrl = "https://zukan.inazuma.jp";
const officialImageHost = "dxi4wb638ujep.cloudfront.net";

class OfficialCodexError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfficialCodexError";
  }
}

function getHtmlAttribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(tag);
  return match?.[2] ?? null;
}

function decodeHtmlAttribute(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(x[\da-f]+|\d+);/gi, (entity, code: string) => {
      const point = Number.parseInt(
        code.startsWith("x") ? code.slice(1) : code,
        code.startsWith("x") ? 16 : 10,
      );
      return point >= 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : entity;
    });
}

function normalizePlayerName(name: string): string {
  return decodeHtmlAttribute(name)
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("en-US");
}

async function fetchOfficialPlayerImage(name: string): Promise<string | null> {
  const searchUrl = new URL("/en/chara_list/", officialCodexUrl);
  searchUrl.searchParams.set("name_search", name);

  let response: Response;
  try {
    response = await fetch(searchUrl, {
      headers: { Accept: "text/html" },
      signal: AbortSignal.timeout(10_000),
      next: { revalidate: 86400 },
    });
  } catch (error) {
    throw new OfficialCodexError(
      `No se pudo consultar el codex oficial: ${error instanceof Error ? error.message : "error desconocido"}`,
    );
  }

  if (!response.ok) {
    throw new OfficialCodexError(
      `El codex oficial respondió con HTTP ${response.status}.`,
    );
  }

  const html = await response.text();
  const expectedName = normalizePlayerName(name);
  const imageTags = html.match(/<img\b[^>]*>/gi) ?? [];

  for (const tag of imageTags) {
    const alt = getHtmlAttribute(tag, "alt");
    const src = getHtmlAttribute(tag, "src");
    if (
      !alt ||
      !src ||
      normalizePlayerName(alt) !== expectedName
    ) {
      continue;
    }

    try {
      const imageUrl = new URL(decodeHtmlAttribute(src), officialCodexUrl);
      if (
        imageUrl.protocol === "https:" &&
        imageUrl.hostname === officialImageHost &&
        imageUrl.pathname.startsWith("/1/")
      ) {
        return imageUrl.toString();
      }
    } catch {
      continue;
    }
  }

  return null;
}

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim();
  if (!name || name.length > 120) {
    return Response.json(
      { error: "Indica un nombre de jugador válido." },
      { status: 400 },
    );
  }

  const idValue = new URL(request.url).searchParams.get("id");
  const versionId = idValue === null ? null : Number(idValue);
  if (
    versionId !== null &&
    (!Number.isSafeInteger(versionId) || versionId < 1)
  ) {
    return Response.json(
      { error: "El identificador de versión no es válido." },
      { status: 400 },
    );
  }

  try {
    const versions = versionId
      ? [await fetchPlayerVersionById(versionId)]
      : await fetchPlayerVersions(name);
    const version =
      versions.find((candidate) => candidate["Game code"] === "VR") ??
      versions[0];

    if (!version) {
      return Response.json(
        { error: `La API no tiene versiones para ${name}.` },
        { status: 404 },
      );
    }

    const imageVersions =
      getPlayerImage(version) || !versionId
        ? versions
        : await fetchPlayerVersions(name);
    const imageUrl =
      getPlayerImage(version, imageVersions) ??
      (typeof version.Name === "string"
        ? await fetchOfficialPlayerImage(version.Name)
        : await fetchOfficialPlayerImage(name));

    return Response.json(
      {
        imageUrl,
        game: typeof version.Game === "string" ? version.Game : null,
        position:
          typeof version.Position === "string" ? version.Position : null,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (error) {
    if (error instanceof InazumaApiError) {
      return Response.json({ error: error.message }, { status: 502 });
    }
    if (error instanceof OfficialCodexError) {
      return Response.json({ error: error.message }, { status: 502 });
    }
    throw error;
  }
}
