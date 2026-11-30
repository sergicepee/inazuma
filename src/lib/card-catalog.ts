import {
  fetchAllPlayerRecords,
  fetchCatalog,
  fetchTeamVersions,
  getPlayerCardMetrics,
  getPlayerImage,
  getRecordName,
  InazumaApiError,
  type ApiRecord,
  type CatalogEntry,
} from "@/lib/inazuma-api";
import {
  getCatalogKey,
  normalizeCardName,
  type CatalogCardType,
  type CardRarityMetadata,
  type GameRarityCode,
  type SpecialEditionCode,
  gameRarities,
} from "@/lib/card-rarity";
import {
  cardRarityMetadataCount,
  getCardRarityMetadata,
} from "@/lib/card-rarity-data";

export type CatalogCard = {
  key: string;
  baseKey: string;
  type: CatalogCardType;
  characterId: string;
  variationId: string;
  ageGroup: string;
  course: string;
  total: number | null;
  techniqueCount: number | null;
  sourceApiIds: number[];
  sourceVersionIds: string[];
  legacyKeys: string[];
  name: string;
  rarityCode: GameRarityCode;
  editionCodes: SpecialEditionCode[];
  specialEditionCode: SpecialEditionCode | null;
  isCatalogPreview?: boolean;
  versionId?: number;
  gameCode?: string | null;
  edition?: string | null;
  teamName?: string | null;
  teamLogoUrl?: string | null;
  imageUrl: string | null;
  element: string | null;
  detail: string | null;
  game: string | null;
};

type PlayerCatalogResult = {
  cards: CatalogCard[];
  error: string | null;
};

type TeamLookupResult = {
  name: string;
  versions: ApiRecord[];
  error: string | null;
};

type TeamAssignment = {
  name: string;
  logoUrl: string | null;
  priority: number;
};

type PlayerSource = {
  record: ApiRecord;
  apiId: number;
  metadata: CardRarityMetadata;
};

function getString(record: ApiRecord, field: string): string | null {
  const value = record[field];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function getNumber(record: ApiRecord, field: string): number | null {
  const value = record[field];
  return typeof value === "number" && Number.isSafeInteger(value)
    ? value
    : null;
}

function isRecord(value: unknown): value is ApiRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getAgeGroupKey(metadata: CardRarityMetadata): string {
  return normalizeCardName(metadata.ageGroup) || "unknown";
}

function getCourseKey(metadata: CardRarityMetadata): string {
  return normalizeCardName(metadata.course) || "unknown";
}

function getAgeGroupId(metadata: CardRarityMetadata): string {
  return `${metadata.characterId}:${getAgeGroupKey(metadata)}`;
}

function getAgeCourseId(metadata: CardRarityMetadata): string {
  return `${getAgeGroupId(metadata)}:${getCourseKey(metadata)}`;
}

function getCanonicalApiId(sources: PlayerSource[]): number {
  const orderedSources = [...sources].sort(
    (left, right) => left.apiId - right.apiId,
  );
  const canonicalSource =
    orderedSources.find(
      ({ record }) => getString(record, "Game code") === "VR",
    ) ?? orderedSources[0];
  return canonicalSource.apiId;
}

export function getPlayerEditionLabel(
  gameCode: string | null,
  gameTitle: string | null,
  duplicateNumber?: number,
): string {
  const labels: Record<string, string> = {
    IE: "INAZUMA ELEVEN",
    GO: "INAZUMA GO",
    CS: "CHRONO STONES",
    GX: "GO GALAXY",
    ARES: "ARES",
    ORION: "ORION",
    VR: "VICTORY ROAD",
  };
  const label =
    (gameCode && labels[gameCode.toUpperCase()]) ??
    gameTitle?.toUpperCase() ??
    "EDICIÓN";
  return duplicateNumber ? `${label} · ${duplicateNumber}` : label;
}

function makePlayerCards(records: ApiRecord[]): CatalogCard[] {
  const sources: PlayerSource[] = [];
  const recordsByVariation = new Map<string, PlayerSource[]>();
  const recordsByCharacter = new Map<string, PlayerSource[]>();
  const recordsByAgeGroup = new Map<string, PlayerSource[]>();
  const recordsByName = new Map<string, PlayerSource[]>();
  const usedIds = new Set<number>();
  const usedVersionIds = new Set<string>();

  for (const record of records) {
    const name = getRecordName(record);
    const apiId = getNumber(record, "ID");
    if (name === "Registro sin nombre" || apiId === null || apiId < 1) {
      throw new InazumaApiError(
        "La lista completa contiene una versión de jugador sin nombre o ID válido.",
      );
    }
    if (usedIds.has(apiId)) {
      throw new InazumaApiError(
        `La API ha repetido el identificador de jugador ${apiId}.`,
      );
    }
    usedIds.add(apiId);

    let metadata: CardRarityMetadata;
    try {
      metadata = getCardRarityMetadata(apiId);
    } catch (error) {
      throw new InazumaApiError(
        error instanceof Error
          ? error.message
          : `No hay metadatos de CSV para el ID API ${apiId}.`,
      );
    }
    if (
      metadata.versionId !== `VR-${apiId}` ||
      usedVersionIds.has(metadata.versionId)
    ) {
      throw new InazumaApiError(
        `El CSV contiene un identificador de versión duplicado o incoherente para el ID API ${apiId}.`,
      );
    }
    usedVersionIds.add(metadata.versionId);

    const source: PlayerSource = { record, apiId, metadata };
    sources.push(source);
    const ageGroupId = getAgeGroupId(metadata);
    const variationId = getAgeCourseId(metadata);
    const variationRecords = recordsByVariation.get(variationId);
    if (variationRecords) variationRecords.push(source);
    else recordsByVariation.set(variationId, [source]);

    const characterRecords = recordsByCharacter.get(metadata.characterId);
    if (characterRecords) characterRecords.push(source);
    else recordsByCharacter.set(metadata.characterId, [source]);

    const ageGroupRecords = recordsByAgeGroup.get(ageGroupId);
    if (ageGroupRecords) ageGroupRecords.push(source);
    else recordsByAgeGroup.set(ageGroupId, [source]);

    const legacyNameKey = getCatalogKey("player", name);
    const nameRecords = recordsByName.get(legacyNameKey);
    if (nameRecords) nameRecords.push(source);
    else recordsByName.set(legacyNameKey, [source]);
  }

  if (records.length !== cardRarityMetadataCount) {
    throw new InazumaApiError(
      `La API devuelve ${records.length} registros y el CSV contiene ${cardRarityMetadataCount}; no se puede asegurar la procedencia completa del catálogo.`,
    );
  }

  const legacyKeysByApiId = new Map<number, string>();
  for (const [legacyNameKey, nameRecords] of recordsByName) {
    const canonicalApiId = getCanonicalApiId(nameRecords);
    for (const source of nameRecords) {
      legacyKeysByApiId.set(
        source.apiId,
        source.apiId === canonicalApiId
          ? legacyNameKey
          : `${legacyNameKey}:version:${source.apiId}`,
      );
    }
  }

  const canonicalApiIdByCharacter = new Map<string, number>();
  for (const [characterId, characterRecords] of recordsByCharacter) {
    canonicalApiIdByCharacter.set(
      characterId,
      getCanonicalApiId(characterRecords),
    );
  }

  const canonicalApiIdByAgeGroup = new Map<string, number>();
  for (const [ageGroupId, ageGroupRecords] of recordsByAgeGroup) {
    canonicalApiIdByAgeGroup.set(
      ageGroupId,
      getCanonicalApiId(ageGroupRecords),
    );
  }

  const canonicalApiIdByAgeCourse = new Map<string, number>();
  for (const [variationId, variationRecords] of recordsByVariation) {
    canonicalApiIdByAgeCourse.set(
      variationId,
      getCanonicalApiId(variationRecords),
    );
  }

  const rarityByVariation = new Map<string, GameRarityCode>();
  for (const [variationId, variationSources] of recordsByVariation) {
    const rarityCode = variationSources.reduce<GameRarityCode>(
      (highest, source) =>
        gameRarities.findIndex(({ code }) => code === source.metadata.rarityCode) >
        gameRarities.findIndex(({ code }) => code === highest)
          ? source.metadata.rarityCode
          : highest,
      variationSources[0].metadata.rarityCode,
    );
    rarityByVariation.set(variationId, rarityCode);
  }

  const appearanceCounts = new Map<string, number>();
  for (const source of sources) {
    const appearanceKey = [
      getAgeCourseId(source.metadata),
      normalizeCardName(getString(source.record, "Game code") ?? "other"),
      normalizeCardName(getString(source.record, "Game") ?? "other"),
    ].join(":");
    appearanceCounts.set(
      appearanceKey,
      (appearanceCounts.get(appearanceKey) ?? 0) + 1,
    );
  }
  const appearanceOrdinals = new Map<string, number>();

  const cards = [...sources]
    .sort((left, right) => left.apiId - right.apiId)
    .map((source): CatalogCard => {
    const { record, apiId, metadata } = source;
    const variationGroupId = getAgeCourseId(metadata);
    const ageGroupKey = getAgeGroupKey(metadata);
    const courseKey = getCourseKey(metadata);
    const characterBaseKey = getCatalogKey("player", metadata.characterId);
    const baseKey = `${characterBaseKey}:version:${apiId}`;
    const ageGroupId = getAgeGroupId(metadata);
    const gameCode = getString(record, "Game code");
    const game = getString(record, "Game");
    const appearanceKey = [
      variationGroupId,
      normalizeCardName(gameCode ?? "other"),
      normalizeCardName(game ?? "other"),
    ].join(":");
    const appearanceOrdinal =
      (appearanceOrdinals.get(appearanceKey) ?? 0) + 1;
    appearanceOrdinals.set(appearanceKey, appearanceOrdinal);
    const duplicateNumber =
      (appearanceCounts.get(appearanceKey) ?? 0) > 1
        ? appearanceOrdinal
        : undefined;
    const ageCourseBaseKey = `${characterBaseKey}:form:${ageGroupKey}:course:${courseKey}`;
    const legacyKey = legacyKeysByApiId.get(apiId);
    if (!legacyKey) {
      throw new InazumaApiError(
        `No se pudo conservar la clave anterior del ID API ${apiId}.`,
      );
    }
    const rarityCode = rarityByVariation.get(variationGroupId);
    if (!rarityCode) {
      throw new InazumaApiError(
        `No hay rareza agregada para la versión ${metadata.versionId}.`,
      );
    }

    return {
      key: baseKey,
      baseKey,
      type: "player",
      characterId: metadata.characterId,
      variationId: `${variationGroupId}:${metadata.versionId}`,
      ageGroup: getString(record, "Age group") ?? "Etapa no especificada",
      course: getString(record, "School year") ?? "-",
      ...getPlayerCardMetrics(record),
      sourceApiIds: [apiId],
      sourceVersionIds: [metadata.versionId],
      legacyKeys: [
        legacyKey,
        ...(canonicalApiIdByCharacter.get(metadata.characterId) === apiId
          ? [characterBaseKey]
          : []),
        ...(canonicalApiIdByAgeGroup.get(ageGroupId) === apiId
          ? [`${characterBaseKey}:form:${ageGroupKey}`]
          : []),
        ...(canonicalApiIdByAgeCourse.get(variationGroupId) === apiId
          ? [ageCourseBaseKey]
          : []),
      ],
      name: getRecordName(record),
      rarityCode,
      editionCodes: metadata.editionCodes,
      specialEditionCode: null,
      isCatalogPreview: true,
      versionId: apiId,
      gameCode,
      edition: [
        metadata.ageGroup,
        metadata.course === "-" ? null : metadata.course,
        getPlayerEditionLabel(gameCode, game, duplicateNumber),
      ]
        .filter(Boolean)
        .join(" · ")
        .toUpperCase(),
      teamName: getString(record, "Team"),
      teamLogoUrl: null,
      imageUrl: getPlayerImage(record, records),
      element: getString(record, "Element"),
      detail: getString(record, "Position"),
      game,
    };
    });

  return cards.sort(
    (left, right) =>
      left.name.localeCompare(right.name, "es") ||
      left.ageGroup.localeCompare(right.ageGroup, "es") ||
      left.course.localeCompare(right.course, "es") ||
      left.characterId.localeCompare(right.characterId, "es") ||
      (left.versionId ?? 0) - (right.versionId ?? 0),
  );
}

export async function fetchPlayerCardCatalog(): Promise<PlayerCatalogResult> {
  try {
    const records = await fetchAllPlayerRecords();
    return { cards: makePlayerCards(records), error: null };
  } catch (error) {
    if (error instanceof InazumaApiError) {
      return { cards: [], error: error.message };
    }
    throw error;
  }
}

export async function fetchPlayerTeamCatalog(): Promise<PlayerCatalogResult> {
  const playerCatalog = await fetchPlayerCardCatalog();
  if (playerCatalog.error || playerCatalog.cards.length === 0) {
    return playerCatalog;
  }

  let teamEntries: CatalogEntry[];
  try {
    teamEntries = await fetchCatalog("teams");
  } catch (error) {
    if (error instanceof InazumaApiError) {
      return {
        ...playerCatalog,
        error: `No se pudieron cargar los equipos y sus escudos: ${error.message}`,
      };
    }
    throw error;
  }

  const uniqueTeams = new Map<string, string>();
  for (const entry of teamEntries) {
    const name = getRecordName(entry);
    if (name !== "Registro sin nombre") {
      uniqueTeams.set(normalizeCardName(name), name);
    }
  }

  const teamNames = [...uniqueTeams.values()];
  const teamResults: TeamLookupResult[] = [];
  for (let offset = 0; offset < teamNames.length; offset += 8) {
    const teamBatch = teamNames.slice(offset, offset + 8);
    const batchResults = await Promise.all(
      teamBatch.map(async (name): Promise<TeamLookupResult> => {
        try {
          return {
            name,
            versions: await fetchTeamVersions(name),
            error: null,
          };
        } catch (error) {
          if (error instanceof InazumaApiError) {
            return { name, versions: [], error: error.message };
          }
          throw error;
        }
      }),
    );
    teamResults.push(...batchResults);
  }

  const playersById = new Map(
    playerCatalog.cards
      .filter((card): card is CatalogCard & { versionId: number } =>
        Number.isSafeInteger(card.versionId),
      )
      .map((card) => [card.versionId, card]),
  );
  const assignments = new Map<number, TeamAssignment>();
  const teamLogoByName = new Map<string, string>();
  const teamLogoByNameAndGame = new Map<string, string>();
  for (const teamResult of teamResults) {
    for (const version of teamResult.versions) {
      const teamName = getString(version, "Team") ?? teamResult.name;
      const gameCode = getString(version, "Game code");
      const logoUrl = getPlayerImage(version);
      if (logoUrl) {
        const normalizedTeamName = normalizeCardName(teamName);
        teamLogoByName.set(
          normalizedTeamName,
          teamLogoByName.get(normalizedTeamName) ?? logoUrl,
        );
        if (gameCode) {
          const teamGameKey = `${normalizedTeamName}:${normalizeCardName(gameCode)}`;
          teamLogoByNameAndGame.set(
            teamGameKey,
            teamLogoByNameAndGame.get(teamGameKey) ?? logoUrl,
          );
        }
      }
      const players = version.Players;
      if (!Array.isArray(players)) continue;

      for (const player of players) {
        if (!isRecord(player)) continue;
        const playerId = getNumber(player, "ID");
        const catalogCard = playerId === null ? undefined : playersById.get(playerId);
        if (
          playerId === null ||
          !catalogCard ||
          (gameCode && catalogCard.gameCode && gameCode !== catalogCard.gameCode)
        ) {
          continue;
        }

        const primaryTeam =
          normalizeCardName(teamName) ===
          normalizeCardName(catalogCard.teamName ?? "");
        const priority = primaryTeam ? 1 : 0;
        const current = assignments.get(playerId);
        if (!current || priority > current.priority) {
          assignments.set(playerId, {
            name: teamName,
            logoUrl,
            priority,
          });
        }
      }
    }
  }

  const failedTeams = teamResults.filter((team) => team.error);
  const cards = playerCatalog.cards
    .map((card) => {
      const assignment =
        card.versionId === undefined ? undefined : assignments.get(card.versionId);
      const teamName = assignment?.name ?? card.teamName ?? "SIN EQUIPO";
      const normalizedTeamName = normalizeCardName(teamName);
      const teamGameKey = card.gameCode
        ? `${normalizedTeamName}:${normalizeCardName(card.gameCode)}`
        : null;
      return {
        ...card,
        teamName,
        teamLogoUrl:
          assignment?.logoUrl ??
          (teamGameKey
            ? teamLogoByNameAndGame.get(teamGameKey)
            : undefined) ??
          teamLogoByName.get(normalizedTeamName) ??
          null,
      };
    })
    .sort(
      (left, right) =>
        (left.teamName ?? "").localeCompare(right.teamName ?? "", "es") ||
        left.name.localeCompare(right.name, "es") ||
        (left.versionId ?? 0) - (right.versionId ?? 0),
    );

  return {
    cards,
    error: failedTeams.length
      ? `No se pudieron cargar ${failedTeams.length} de ${teamNames.length} escudos y plantillas; esos jugadores podrían aparecer en «SIN EQUIPO». ${failedTeams[0].error}`
      : null,
  };
}
