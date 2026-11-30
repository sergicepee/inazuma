import rarityData from "@/lib/card-rarity-data.json";
import {
  gameRarities,
  specialEditions,
  type CardRarityMetadata,
  type GameRarityCode,
  type SpecialEditionCode,
} from "@/lib/card-rarity";

const rarityCodes = new Set(gameRarities.map(({ code }) => code));
const editionCodes = new Set(specialEditions.map(({ code }) => code));
const rarityMetadataByApiId = new Map<number, CardRarityMetadata>();

for (const record of rarityData) {
  if (
    !Number.isSafeInteger(record.apiId) ||
    record.apiId < 1 ||
    rarityMetadataByApiId.has(record.apiId)
  ) {
    throw new Error(`ID duplicado o inválido en el CSV: ${record.apiId}.`);
  }
  if (
    !record.characterId.trim() ||
    !record.ageGroup.trim() ||
    !record.course.trim() ||
    !record.versionId.trim() ||
    !rarityCodes.has(record.rarityCode as GameRarityCode) ||
    !Array.isArray(record.editionCodes) ||
    !record.editionCodes.every((code) =>
      editionCodes.has(code as SpecialEditionCode),
    ) ||
    new Set(record.editionCodes).size !== record.editionCodes.length
  ) {
    throw new Error(
      `Metadatos de carta inválidos en el CSV para el ID ${record.apiId}.`,
    );
  }

  rarityMetadataByApiId.set(record.apiId, {
    characterId: record.characterId,
    ageGroup: record.ageGroup,
    course: record.course,
    versionId: record.versionId,
    rarityCode: record.rarityCode as GameRarityCode,
    editionCodes: record.editionCodes as SpecialEditionCode[],
  });
}

export const cardRarityMetadataCount = rarityMetadataByApiId.size;

export function getCardRarityMetadata(apiId: number): CardRarityMetadata {
  const metadata = rarityMetadataByApiId.get(apiId);
  if (!metadata) {
    throw new Error(`El CSV no contiene metadatos para el ID API ${apiId}.`);
  }
  return metadata;
}
