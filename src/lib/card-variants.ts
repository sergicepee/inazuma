import type { CatalogCard } from "@/lib/card-catalog";
import {
  getEditionCardKey,
  parseEditionCardKey,
  parseVariantCardKey,
  type SpecialEditionCode,
} from "@/lib/card-rarity";

export function createCardVariant(
  card: CatalogCard,
  specialEditionCode: SpecialEditionCode | null,
): CatalogCard {
  return {
    ...card,
    key: getEditionCardKey(card.baseKey, specialEditionCode),
    rarityCode: card.rarityCode,
    specialEditionCode,
    isCatalogPreview: false,
  };
}

export function migrateOwnedCardKeys(
  cards: CatalogCard[],
  ownedKeys: string[],
): string[] {
  const cardsByBaseKey = new Map(
    cards.map((card) => [card.baseKey, card] as const),
  );
  const cardsByLegacyKey = new Map<string, CatalogCard>();
  for (const card of cards) {
    for (const legacyKey of card.legacyKeys) {
      cardsByLegacyKey.set(legacyKey, card);
    }
  }

  const migratedKeys: string[] = [];
  for (const key of ownedKeys) {
    const newEdition = parseEditionCardKey(key);
    if (newEdition) {
      const card =
        cardsByBaseKey.get(newEdition.baseKey) ??
        cardsByLegacyKey.get(newEdition.baseKey);
      if (!card) {
        migratedKeys.push(key);
      } else {
        migratedKeys.push(
          card.editionCodes.includes(newEdition.editionCode)
            ? getEditionCardKey(card.baseKey, newEdition.editionCode)
            : card.baseKey,
        );
      }
      continue;
    }

    const oldVariant = parseVariantCardKey(key);
    if (oldVariant) {
      const card = cardsByLegacyKey.get(oldVariant.baseKey);
      if (!card) {
        migratedKeys.push(key);
      } else {
        migratedKeys.push(
          oldVariant.editionCode &&
            card.editionCodes.includes(oldVariant.editionCode)
            ? getEditionCardKey(card.baseKey, oldVariant.editionCode)
            : card.baseKey,
        );
      }
      continue;
    }

    const currentCard =
      cardsByBaseKey.get(key) ?? cardsByLegacyKey.get(key);
    migratedKeys.push(currentCard?.baseKey ?? key);
  }

  return migratedKeys;
}
