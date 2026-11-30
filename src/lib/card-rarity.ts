export const gameRarities = [
  { code: "N", label: "COMÚN", className: "common" },
  { code: "R", label: "RARA", className: "rare" },
  { code: "SR", label: "ÉPICA", className: "epic" },
  { code: "EX", label: "LEGENDARIA", className: "legendary" },
  { code: "H", label: "HOLOGRÁFICA", className: "holographic" },
  { code: "D", label: "DIVINA", className: "divine" },
] as const;

export const specialEditions = [
  { code: "RADIANT", label: "RADIANT", className: "radiant" },
  {
    code: "FFI_ALL_STARS",
    label: "FFI ALL-STARS",
    className: "ffi-all-stars",
  },
  { code: "TIME_RIFT", label: "TIME RIFT", className: "time-rift" },
  {
    code: "HISSATSU_EVENT",
    label: "HISSATSU EVENT",
    className: "hissatsu-event",
  },
  {
    code: "INAZUMA_LEGACY",
    label: "INAZUMA LEGACY",
    className: "inazuma-legacy",
  },
  { code: "FINAL_FORM", label: "FINAL FORM", className: "final-form" },
] as const;

export type GameRarityCode = (typeof gameRarities)[number]["code"];
export type SpecialEditionCode = (typeof specialEditions)[number]["code"];
export type CardHierarchyCode = GameRarityCode | SpecialEditionCode;
export type CatalogCardType = "player";

type CardHierarchyTier =
  | { kind: "rarity"; code: GameRarityCode }
  | { kind: "edition"; code: SpecialEditionCode };

export const cardHierarchy = [
  { kind: "rarity", code: "N" },
  { kind: "rarity", code: "R" },
  { kind: "rarity", code: "SR" },
  { kind: "rarity", code: "EX" },
  { kind: "rarity", code: "H" },
  { kind: "edition", code: "RADIANT" },
  { kind: "edition", code: "FFI_ALL_STARS" },
  { kind: "edition", code: "TIME_RIFT" },
  { kind: "edition", code: "HISSATSU_EVENT" },
  { kind: "edition", code: "INAZUMA_LEGACY" },
  { kind: "edition", code: "FINAL_FORM" },
  { kind: "rarity", code: "D" },
] as const satisfies readonly CardHierarchyTier[];

const legacyEditionCodes = [
  "SHINY",
  "CHRONICLES",
  "WORLD_STARS",
  "LIMITED",
  "ANNIVERSARY",
  "ULTIMATE",
] as const;
const editionCodePattern = [
  ...specialEditions.map(({ code }) => code),
  ...legacyEditionCodes,
].join("|");

function getCanonicalSpecialEditionCode(
  code: string,
): SpecialEditionCode | null {
  const currentEdition = specialEditions.find(
    (edition) => edition.code === code,
  );
  if (currentEdition) return currentEdition.code;

  switch (code) {
    case "SHINY":
      return "RADIANT";
    case "CHRONICLES":
      return "TIME_RIFT";
    case "WORLD_STARS":
      return "FFI_ALL_STARS";
    case "LIMITED":
      return "HISSATSU_EVENT";
    case "ANNIVERSARY":
      return "INAZUMA_LEGACY";
    case "ULTIMATE":
      return "FINAL_FORM";
    default:
      return null;
  }
}

export type CardRarityMetadata = {
  characterId: string;
  ageGroup: string;
  course: string;
  versionId: string;
  rarityCode: GameRarityCode;
  editionCodes: SpecialEditionCode[];
};

export function normalizeCardName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getCatalogKey(type: CatalogCardType, name: string): string {
  return `${type}:${normalizeCardName(name)}`;
}

export function getEditionCardKey(
  baseKey: string,
  editionCode: SpecialEditionCode | null,
): string {
  return editionCode ? `${baseKey}:edition:v2:${editionCode}` : baseKey;
}

export function parseEditionCardKey(key: string): {
  baseKey: string;
  editionCode: SpecialEditionCode;
} | null {
  const match = key.match(
    new RegExp(`^(.*):edition:v2:(${editionCodePattern})$`),
  );
  if (!match) return null;
  const editionCode = getCanonicalSpecialEditionCode(match[2]);
  if (!editionCode) return null;

  return {
    baseKey: match[1],
    editionCode,
  };
}

export function parseVariantCardKey(key: string): {
  baseKey: string;
  rarityCode: GameRarityCode;
  editionCode: SpecialEditionCode | null;
} | null {
  const match = key.match(
    new RegExp(
      `^(.*):variant:v1:(N|R|SR|EX|H|D):(NONE|${editionCodePattern})$`,
    ),
  );
  if (!match) return null;
  const editionCode =
    match[3] === "NONE"
      ? null
      : getCanonicalSpecialEditionCode(match[3]);
  if (match[3] !== "NONE" && !editionCode) return null;

  return {
    baseKey: match[1],
    rarityCode: match[2] as GameRarityCode,
    editionCode,
  };
}

export function getDisplayRarity(code: string): GameRarityCode {
  switch (code) {
    case "R":
      return "R";
    case "SR":
    case "SSR":
      return "SR";
    case "UR":
    case "EX":
      return "EX";
    case "H":
      return "H";
    case "D":
      return "D";
    default:
      return "N";
  }
}

export function getRarityDetails(code: string) {
  const displayCode = getDisplayRarity(code);
  return gameRarities.find((rarity) => rarity.code === displayCode) ?? gameRarities[0];
}

export function getEditionDetails(code: string | null | undefined) {
  return specialEditions.find((edition) => edition.code === code) ?? null;
}

export function getCardHierarchyRank(
  rarityCode: string,
  editionCode: SpecialEditionCode | null,
): number {
  const { kind, code } = getCardHierarchyTier(rarityCode, editionCode);
  const rank = cardHierarchy.findIndex(
    (tier) => tier.kind === kind && tier.code === code,
  );
  return rank === -1 ? 0 : rank;
}

export function getCardHierarchyTier(
  rarityCode: string,
  editionCode: SpecialEditionCode | null,
): CardHierarchyTier {
  return editionCode
    ? { kind: "edition", code: editionCode }
    : { kind: "rarity", code: getDisplayRarity(rarityCode) };
}

