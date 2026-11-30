export const DEFAULT_API_BASE_URL = "https://inazumaeleven-api.vercel.app";

export const catalogResources = {
  players: {
    label: "Jugadores",
    description:
      "Fichas de jugadores, con cada versión publicada para un videojuego.",
    endpoint: "/players",
    collectionKey: null,
  },
  teams: {
    label: "Equipos",
    description: "Equipos y plantillas organizados por videojuego.",
    endpoint: "/teams/",
    collectionKey: "Teams",
  },
  techniques: {
    label: "Técnicas",
    description:
      "Técnicas especiales con categorías, elementos, detalles y personajes que las aprenden.",
    endpoint: "/techniques",
    collectionKey: "Techniques",
  },
  keshins: {
    label: "Keshins",
    description: "Keshins, sus tipos, elementos y jugadores asociados.",
    endpoint: "/keshins",
    collectionKey: "Keshins",
  },
  tactics: {
    label: "Tácticas",
    description: "Tácticas disponibles y sus categorías.",
    endpoint: "/tactics",
    collectionKey: "Tactics",
  },
  formations: {
    label: "Formaciones",
    description: "Formaciones de equipo disponibles en la API.",
    endpoint: "/formations/",
    collectionKey: "Formations",
  },
  coaches: {
    label: "Entrenadores",
    description: "Entrenadores con su equipo y videojuego asociados.",
    endpoint: "/coaches",
    collectionKey: "Coaches",
  },
} as const;

export type CatalogResource = keyof typeof catalogResources;
export type ApiRecord = Record<string, unknown>;
export type CatalogEntry = ApiRecord | string;

export class InazumaApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InazumaApiError";
  }
}

type CachedPlayerRecords = {
  expiresAt: number;
  records: ApiRecord[];
};

const playerRecordCacheDurationMs = 60 * 60 * 1000;
const playerCardFields = [
  "ID",
  "Name",
  "Game",
  "Game code",
  "Image",
  "Position",
  "Element",
  "Age group",
  "School year",
  "Team",
  "Teams",
  "Total",
  "Power",
  "Control",
  "Technique",
  "Pressure",
  "Physical",
  "Agility",
  "Intelligence",
  "Legendary",
  "Techniques",
] as const;
let cachedPlayerRecords: CachedPlayerRecords | null = null;
let pendingPlayerRecordsRequest: Promise<ApiRecord[]> | null = null;

export function getApiConfiguration() {
  const baseUrl = process.env.INAZUMA_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL;
  return { configured: true, baseUrl };
}

function getApiBaseUrl() {
  const baseUrl = getApiConfiguration().baseUrl;
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new InazumaApiError(
      "INAZUMA_API_BASE_URL debe ser una URL HTTP o HTTPS válida.",
    );
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InazumaApiError(
      "INAZUMA_API_BASE_URL debe utilizar HTTP o HTTPS.",
    );
  }

  return url.toString().replace(/\/+$/, "");
}

function isRecord(value: unknown): value is ApiRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCatalogEntry(value: unknown): value is CatalogEntry {
  return typeof value === "string" || isRecord(value);
}

async function fetchJson(path: string, useNextCache = true): Promise<unknown> {
  const url = `${getApiBaseUrl()}${path}`;
  let response: Response;

  try {
    const requestOptions = {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    };
    response = useNextCache
      ? await fetch(url, { ...requestOptions, next: { revalidate: 3600 } })
      : await fetch(url, { ...requestOptions, cache: "no-store" });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new InazumaApiError(
        "La API pública no respondió dentro del tiempo esperado.",
      );
    }
    throw new InazumaApiError(
      `No se pudo conectar con la API pública: ${error instanceof Error ? error.message : "error desconocido"}`,
    );
  }

  if (!response.ok) {
    throw new InazumaApiError(
      `La API respondió con HTTP ${response.status} al consultar ${path}.`,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new InazumaApiError(
      `La API devolvió JSON no válido para ${path}.`,
    );
  }
}

function extractEntries(payload: unknown, resource: CatalogResource): CatalogEntry[] {
  const collectionKey = catalogResources[resource].collectionKey;

  if (Array.isArray(payload)) {
    return payload.filter(isCatalogEntry);
  }

  if (isRecord(payload) && collectionKey && Array.isArray(payload[collectionKey])) {
    return payload[collectionKey].filter(isCatalogEntry);
  }

  throw new InazumaApiError(
    `La respuesta de ${catalogResources[resource].endpoint} no tiene el formato documentado.`,
  );
}

export async function fetchCatalog(
  resource: CatalogResource,
): Promise<CatalogEntry[]> {
  const payload = await fetchJson(catalogResources[resource].endpoint);
  return extractEntries(payload, resource);
}

export async function fetchAllPlayerRecords(): Promise<ApiRecord[]> {
  if (cachedPlayerRecords && cachedPlayerRecords.expiresAt > Date.now()) {
    return cachedPlayerRecords.records;
  }
  if (pendingPlayerRecordsRequest) return pendingPlayerRecordsRequest;

  const request = (async () => {
    const payload = await fetchJson("/all", false);
    if (!Array.isArray(payload)) {
      throw new InazumaApiError(
        "La respuesta de /all no contiene la lista de versiones de jugadores.",
      );
    }

    const records = payload.filter(isRecord);
    if (records.length !== payload.length) {
      throw new InazumaApiError(
        "La API devolvió fichas de jugadores con un formato no válido.",
      );
    }

    const cardRecords = records.map((record) => {
      const cardRecord: ApiRecord = {};
      for (const field of playerCardFields) {
        if (field in record) cardRecord[field] = record[field];
      }
      return cardRecord;
    });
    cachedPlayerRecords = {
      records: cardRecords,
      expiresAt: Date.now() + playerRecordCacheDurationMs,
    };
    return cardRecords;
  })();
  pendingPlayerRecordsRequest = request;

  try {
    return await request;
  } finally {
    if (pendingPlayerRecordsRequest === request) {
      pendingPlayerRecordsRequest = null;
    }
  }
}

export async function fetchTeamVersions(teamName: string): Promise<ApiRecord[]> {
  const payload = await fetchJson(
    `/teams/${encodeURIComponent(teamName)}`,
  );
  if (!isRecord(payload) || !Array.isArray(payload.Versions)) {
    throw new InazumaApiError(
      `La API devolvió un formato no reconocido para el equipo ${teamName}.`,
    );
  }

  const versions = payload.Versions.filter(isRecord);
  if (versions.length !== payload.Versions.length) {
    throw new InazumaApiError(
      `La API devolvió versiones de equipo no válidas para ${teamName}.`,
    );
  }
  return versions;
}

export async function fetchPlayerVersions(name: string): Promise<ApiRecord[]> {
  const payload = await fetchJson(`/players/${encodeURIComponent(name)}`);
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }
  if (isRecord(payload)) {
    return [payload];
  }
  throw new InazumaApiError(
    "La API devolvió un formato no reconocido para el jugador.",
  );
}

export function getPlayerCardMetrics(record: ApiRecord) {
  const legendaryStats = isRecord(record.Legendary) ? record.Legendary : null;
  const legendaryTotal = legendaryStats?.Total;
  const techniques = Array.isArray(record.Techniques)
    ? record.Techniques.filter(
        (technique) =>
          isRecord(technique) &&
          typeof technique.Name === "string" &&
          technique.Name.trim().length > 0,
      )
    : null;

  return {
    total:
      typeof legendaryTotal === "number" && Number.isFinite(legendaryTotal)
        ? legendaryTotal
        : typeof record.Total === "number" && Number.isFinite(record.Total)
          ? record.Total
          : null,
    techniqueCount: techniques?.length ?? null,
  };
}

export async function fetchPlayerVersionById(id: number): Promise<ApiRecord> {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new InazumaApiError("El identificador del jugador no es válido.");
  }

  const payload = await fetchJson(`/players/id/${id}`);
  if (Array.isArray(payload)) {
    const records = payload.filter(isRecord);
    if (records.length === payload.length && records.length === 1) {
      return records[0];
    }
  } else if (isRecord(payload)) {
    return payload;
  }

  throw new InazumaApiError(
    `La API no devolvió una versión válida para el jugador ${id}.`,
  );
}

export function getRecordName(record: CatalogEntry): string {
  if (typeof record === "string") {
    return record;
  }

  for (const field of [
    "Name",
    "name",
    "Team",
    "Technique",
    "Keshin",
    "Tactic",
    "Formation",
    "Nickname",
    "title",
  ]) {
    const value = record[field];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  for (const field of ["ID", "id"]) {
    const value = record[field];
    if (typeof value === "string" || typeof value === "number") {
      return `Registro ${value}`;
    }
  }

  return "Registro sin nombre";
}

export function getRecordDetail(record: CatalogEntry): string {
  if (typeof record === "string") {
    return "Ver versiones y datos";
  }

  const details = [
    record.Position,
    record.Element,
    record.Team,
    record.Game,
    record.Type,
  ]
    .filter((value): value is string => typeof value === "string" && Boolean(value))
    .slice(0, 2);

  return details.length > 0 ? details.join(" · ") : "Datos de la API";
}

function getValidPlayerImage(image: unknown): string | null {
  if (typeof image !== "string") {
    return null;
  }

  try {
    const url = new URL(image);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function getPlayerImage(
  record: ApiRecord,
  fallbackRecords: ApiRecord[] = [],
): string | null {
  const image = getValidPlayerImage(record.Image);
  if (image) return image;

  const recordName = getRecordName(record).toLocaleLowerCase("en-US");
  const fallbackRecord = fallbackRecords.find(
    (candidate) =>
      getRecordName(candidate).toLocaleLowerCase("en-US") === recordName &&
      getValidPlayerImage(candidate.Image) !== null,
  );
  return fallbackRecord ? getValidPlayerImage(fallbackRecord.Image) : null;
}
