import {
  type CardHierarchyCode,
  getCardHierarchyRank,
  getCardHierarchyTier,
  parseEditionCardKey,
} from "@/lib/card-rarity";
import type { CatalogCard } from "@/lib/card-catalog";
import {
  isSbcEligible,
  sbcChallenges,
  type SbcChallengeId,
} from "@/lib/sbc-challenges";

export type LocalPlayerProfile = {
  id: string;
  handle: string;
  createdAt: string;
};

export type PackSource =
  | "welcome"
  | "daily"
  | "sbc-reward"
  | "scouting-reward"
  | "raimon-rising"
  | "raimon-rising-10"
  | "raimon-rising-20"
  | "raimon-rising-30"
  | "choice-pack"
  | "ffi-all-stars"
  | "time-rift"
  | "hissatsu-clash"
  | "keshin-awakening"
  | "inazuma-legacy"
  | "final-form";
export type DailyMissionId =
  | "open_one_pack"
  | "open_three_packs"
  | "collect_five_cards"
  | "collect_ten_cards"
  | "complete_one_sbc"
  | "sell_one_card";
export type WeeklyMissionId =
  | "weekly_open_fifteen_packs"
  | "weekly_collect_thirty_cards"
  | "weekly_complete_three_sbcs";

export type CardMarketActivity = {
  demand: number;
  supply: number;
};
export type CardMarketState = Record<string, CardMarketActivity>;

export type MarketSaleType = "fixed" | "auction";
export type MarketBidderType = "player" | "bot";
export type MarketListing = {
  id: string;
  cardKey: string;
  sellerType: "player" | "bot";
  sellerName: string;
  saleType: MarketSaleType;
  price: number;
  bidAmount: number | null;
  bidderType: MarketBidderType | null;
  bidderName: string | null;
  createdAt: number;
  expiresAt: number;
};
export type MarketEvent = {
  id: string;
  kind: "listed" | "sold" | "bid" | "outbid" | "won" | "expired" | "cancelled";
  message: string;
  createdAt: number;
};

type MissionCounters = {
  packsOpened: number;
  newPlayersCollected: number;
  cardsSold: number;
  sbcsCompleted: number;
};

type DailyMissionState = MissionCounters & {
  date: string;
  claimed: DailyMissionId[];
};

type WeeklyMissionState = MissionCounters & {
  week: string;
  claimed: WeeklyMissionId[];
};

type SbcDailyState = {
  date: string;
  completed: SbcChallengeId[];
};

export type PendingChoicePack = {
  candidateKeys: string[];
  rarePlusKeys?: string[];
  selectedKeys: string[];
  price: number;
};

type LocalGameState = {
  version: 11;
  profile: LocalPlayerProfile | null;
  activeProfileId: string | null;
  ownedCardKeys: string[];
  scoutingPoints: number;
  packsSinceRare: number;
  marketActivity: CardMarketState;
  marketListings: MarketListing[];
  marketEvents: MarketEvent[];
  coins: number;
  persistedCoins?: number;
  lastFirstKickDate: string | null;
  lastDailyTrainingAt: number | null;
  sbcPackCredits: number;
  sbcDailyState: SbcDailyState;
  pendingChoicePack: PendingChoicePack | null;
  dailyMissionState: DailyMissionState;
  weeklyMissionState: WeeklyMissionState;
};

type MissionDefinition<MissionId extends string = string> = {
  id: MissionId;
  title: string;
  goal: number;
  reward: number;
  rewardScoutPoints: number;
  counter: keyof MissionCounters;
};

export type DailyMissionProgress = MissionDefinition<DailyMissionId> & {
  progress: number;
  claimed: boolean;
};

export type WeeklyMissionProgress = MissionDefinition<WeeklyMissionId> & {
  progress: number;
  claimed: boolean;
};

export type LocalGameProgress = {
  coins: number;
  scoutingPoints: number;
  packsSinceRare: number;
  firstKickAvailable: boolean;
  dailyTrainingReadyAt: number | null;
  sbcPackCredits: number;
  completedSbcIds: SbcChallengeId[];
  pendingChoicePack: PendingChoicePack | null;
  marketActivity: CardMarketState;
  marketListings: MarketListing[];
  marketEvents: MarketEvent[];
  dailyMissions: DailyMissionProgress[];
  weeklyMissions: WeeklyMissionProgress[];
};

export const playersPerPack = 5;
export const scoutingPointsPerPack = 100;
export const rareGuaranteeInterval = 10;
const maxPlayersPerPack = 30;
const rareGuaranteeRank = getCardHierarchyRank("R", null);
const marketListingDurationMs = 24 * 60 * 60 * 1000;
const maxMarketListings = 60;
const maxPlayerMarketListings = 20;
const maxMarketEvents = 20;
const botMarketStockTarget = 24;
const botNames = [
  "Haru",
  "Sora",
  "Akira",
  "Riku",
  "Yuna",
  "Ren",
  "Mika",
  "Kaito",
  "Natsu",
  "Aoi",
  "Tsubasa",
  "Fubuki",
  "Kazuki",
  "Hikari",
  "Shin",
  "Rin",
];

const cardMarketPrices: Record<CardHierarchyCode, number> = {
  N: 400,
  R: 900,
  SR: 2000,
  EX: 4500,
  H: 9000,
  RADIANT: 15000,
  FFI_ALL_STARS: 22000,
  TIME_RIFT: 32000,
  HISSATSU_EVENT: 45000,
  INAZUMA_LEGACY: 65000,
  FINAL_FORM: 90000,
  D: 130000,
} as const;

const STORAGE_KEY = "inazuma-ultimate-collection:v2";
const LEGACY_STORAGE_KEY = "inazuma-ultimate-collection:v1";
const TEMPORARY_UNLIMITED_COINS_ENABLED = false;
const TEMPORARY_UNLIMITED_COINS = 1_000_000_000_000;
const MAX_MARKET_ACTIVITY = 100;
const dailyTrainingCooldownMs = 2 * 60 * 60 * 1000;
const dailyMissionDefinitions: MissionDefinition<DailyMissionId>[] = [
  {
    id: "open_one_pack",
    title: "Abre un sobre",
    goal: 1,
    reward: 250,
    rewardScoutPoints: 15,
    counter: "packsOpened",
  },
  {
    id: "open_three_packs",
    title: "Abre 3 sobres",
    goal: 3,
    reward: 500,
    rewardScoutPoints: 25,
    counter: "packsOpened",
  },
  {
    id: "collect_five_cards",
    title: "Consigue 5 cartas nuevas",
    goal: 5,
    reward: 500,
    rewardScoutPoints: 25,
    counter: "newPlayersCollected",
  },
  {
    id: "collect_ten_cards",
    title: "Consigue 10 cartas nuevas",
    goal: 10,
    reward: 1000,
    rewardScoutPoints: 40,
    counter: "newPlayersCollected",
  },
  {
    id: "complete_one_sbc",
    title: "Completa un SBC",
    goal: 1,
    reward: 500,
    rewardScoutPoints: 30,
    counter: "sbcsCompleted",
  },
  {
    id: "sell_one_card",
    title: "Vende una carta",
    goal: 1,
    reward: 250,
    rewardScoutPoints: 15,
    counter: "cardsSold",
  },
];
const weeklyMissionDefinitions: MissionDefinition<WeeklyMissionId>[] = [
  {
    id: "weekly_open_fifteen_packs",
    title: "Abre 15 sobres esta semana",
    goal: 15,
    reward: 1500,
    rewardScoutPoints: 60,
    counter: "packsOpened",
  },
  {
    id: "weekly_collect_thirty_cards",
    title: "Consigue 30 cartas nuevas esta semana",
    goal: 30,
    reward: 2500,
    rewardScoutPoints: 80,
    counter: "newPlayersCollected",
  },
  {
    id: "weekly_complete_three_sbcs",
    title: "Completa 3 SBC esta semana",
    goal: 3,
    reward: 2000,
    rewardScoutPoints: 60,
    counter: "sbcsCompleted",
  },
];
const dailyMissionIds = new Set<DailyMissionId>(
  dailyMissionDefinitions.map(({ id }) => id),
);
const weeklyMissionIds = new Set<WeeklyMissionId>(
  weeklyMissionDefinitions.map(({ id }) => id),
);
const sbcChallengeIds = new Set<SbcChallengeId>(
  sbcChallenges.map(({ id }) => id),
);

function getLocalDateKey(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getLocalWeekKey(): string {
  const date = new Date();
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function emptyMissionCounters(): MissionCounters {
  return {
    packsOpened: 0,
    newPlayersCollected: 0,
    cardsSold: 0,
    sbcsCompleted: 0,
  };
}

function emptyDailyMissionState(date = getLocalDateKey()): DailyMissionState {
  return {
    date,
    ...emptyMissionCounters(),
    claimed: [],
  };
}

function emptyWeeklyMissionState(week = getLocalWeekKey()): WeeklyMissionState {
  return {
    week,
    ...emptyMissionCounters(),
    claimed: [],
  };
}

function emptySbcDailyState(date = getLocalDateKey()): SbcDailyState {
  return { date, completed: [] };
}

function emptyState(): LocalGameState {
  return {
    version: 11,
    profile: null,
    activeProfileId: null,
    ownedCardKeys: [],
    scoutingPoints: 0,
    packsSinceRare: 0,
    marketActivity: {},
    marketListings: [],
    marketEvents: [],
    coins: 0,
    lastFirstKickDate: null,
    lastDailyTrainingAt: null,
    sbcPackCredits: 0,
    sbcDailyState: emptySbcDailyState(),
    pendingChoicePack: null,
    dailyMissionState: emptyDailyMissionState(),
    weeklyMissionState: emptyWeeklyMissionState(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMarketActivity(value: unknown): CardMarketState {
  if (!isRecord(value)) {
    throw new Error(
      "El formato del guardado local no es compatible; no se ha sobrescrito.",
    );
  }

  const activity: CardMarketState = {};
  for (const [cardKey, entry] of Object.entries(value)) {
    if (
      !isRecord(entry) ||
      typeof entry.demand !== "number" ||
      !Number.isSafeInteger(entry.demand) ||
      entry.demand < 0 ||
      entry.demand > MAX_MARKET_ACTIVITY ||
      typeof entry.supply !== "number" ||
      !Number.isSafeInteger(entry.supply) ||
      entry.supply < 0 ||
      entry.supply > MAX_MARKET_ACTIVITY
    ) {
      throw new Error(
        "El formato del guardado local no es compatible; no se ha sobrescrito.",
      );
    }
    activity[cardKey] = { demand: entry.demand, supply: entry.supply };
  }

  return activity;
}

function incrementMarketActivity(
  activity: CardMarketState,
  cardKey: string,
  side: keyof CardMarketActivity,
): CardMarketState {
  const current = activity[cardKey] ?? { demand: 0, supply: 0 };
  return {
    ...activity,
    [cardKey]: {
      ...current,
      [side]: Math.min(MAX_MARKET_ACTIVITY, current[side] + 1),
    },
  };
}

function getStorage(): Storage {
  if (typeof window === "undefined") {
    throw new Error("El guardado local solo está disponible en el navegador.");
  }
  return window.localStorage;
}

function isNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function hasMissionCounters(value: Record<string, unknown>): boolean {
  return (
    isNonNegativeInteger(value.packsOpened) &&
    isNonNegativeInteger(value.newPlayersCollected) &&
    isNonNegativeInteger(value.cardsSold) &&
    isNonNegativeInteger(value.sbcsCompleted)
  );
}

function isDailyMissionState(value: unknown): value is DailyMissionState {
  return (
    isRecord(value) &&
    typeof value.date === "string" &&
    hasMissionCounters(value) &&
    Array.isArray(value.claimed) &&
    value.claimed.every(
      (id) => typeof id === "string" && dailyMissionIds.has(id as DailyMissionId),
    )
  );
}

function isWeeklyMissionState(value: unknown): value is WeeklyMissionState {
  return (
    isRecord(value) &&
    typeof value.week === "string" &&
    hasMissionCounters(value) &&
    Array.isArray(value.claimed) &&
    value.claimed.every(
      (id) => typeof id === "string" && weeklyMissionIds.has(id as WeeklyMissionId),
    )
  );
}

function isSbcDailyState(value: unknown): value is SbcDailyState {
  return (
    isRecord(value) &&
    typeof value.date === "string" &&
    Array.isArray(value.completed) &&
    value.completed.every(
      (id) => typeof id === "string" && sbcChallengeIds.has(id as SbcChallengeId),
    )
  );
}

function isPendingChoicePack(
  value: unknown,
): value is PendingChoicePack | null {
  if (value === null) return true;
  if (
    !isRecord(value)
  ) {
    return false;
  }
  const { candidateKeys, rarePlusKeys, selectedKeys, price } = value;
  if (
    !Array.isArray(candidateKeys) ||
    candidateKeys.length !== 15 ||
    !candidateKeys.every(
      (key) => typeof key === "string" && key.startsWith("player:"),
    ) ||
    new Set(candidateKeys).size !== 15 ||
    !Array.isArray(selectedKeys) ||
    selectedKeys.length >= 5 ||
    !selectedKeys.every((key) => typeof key === "string") ||
    (rarePlusKeys !== undefined &&
      (!Array.isArray(rarePlusKeys) ||
        !rarePlusKeys.every(
          (key) => typeof key === "string" && candidateKeys.includes(key),
        ) ||
        new Set(rarePlusKeys).size !== rarePlusKeys.length)) ||
    !isNonNegativeInteger(price) ||
    price < 1
  ) {
    return false;
  }

  return selectedKeys.every(
    (key, index) =>
      candidateKeys.slice(index * 3, index * 3 + 3).includes(key),
  );
}

function isMarketListing(value: unknown): value is MarketListing {
  if (!isRecord(value)) return false;
  const {
    id,
    cardKey,
    sellerType,
    sellerName,
    saleType,
    price,
    bidAmount,
    bidderType,
    bidderName,
    createdAt,
    expiresAt,
  } = value;
  const hasNoBid =
    bidAmount === null && bidderType === null && bidderName === null;
  const hasBid =
    isNonNegativeInteger(bidAmount) &&
    bidAmount <= 1_000_000_000 &&
    isNonNegativeInteger(price) &&
    bidAmount >= price &&
    (bidderType === "player" || bidderType === "bot") &&
    typeof bidderName === "string" &&
    bidderName.length > 0;
  return (
    typeof id === "string" &&
    id.length > 0 &&
    typeof cardKey === "string" &&
    cardKey.startsWith("player:") &&
    (sellerType === "player" || sellerType === "bot") &&
    typeof sellerName === "string" &&
    sellerName.length > 0 &&
    (saleType === "fixed" || saleType === "auction") &&
    isNonNegativeInteger(price) &&
    price >= 10 &&
    price <= 1_000_000_000 &&
    (hasNoBid || hasBid) &&
    (saleType === "auction" || hasNoBid) &&
    !(sellerType === "player" && bidderType === "player") &&
    isNonNegativeInteger(createdAt) &&
    isNonNegativeInteger(expiresAt) &&
    expiresAt > createdAt
  );
}

function isMarketEvent(value: unknown): value is MarketEvent {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    (value.kind === "listed" ||
      value.kind === "sold" ||
      value.kind === "bid" ||
      value.kind === "outbid" ||
      value.kind === "won" ||
      value.kind === "expired" ||
      value.kind === "cancelled") &&
    typeof value.message === "string" &&
    isNonNegativeInteger(value.createdAt)
  );
}

function parseMarketListings(value: unknown): MarketListing[] {
  if (
    !Array.isArray(value) ||
    value.length > maxMarketListings ||
    !value.every(isMarketListing) ||
    new Set(value.map(({ id }) => id)).size !== value.length
  ) {
    throw new Error(
      "El formato de las publicaciones del mercado no es compatible; no se ha sobrescrito.",
    );
  }
  return value;
}

function parseMarketEvents(value: unknown): MarketEvent[] {
  if (
    !Array.isArray(value) ||
    value.length > maxMarketEvents ||
    !value.every(isMarketEvent)
  ) {
    throw new Error(
      "El formato de la actividad del mercado no es compatible; no se ha sobrescrito.",
    );
  }
  return value;
}

function withTemporaryCoins(state: LocalGameState): LocalGameState {
  if (!TEMPORARY_UNLIMITED_COINS_ENABLED) return state;
  return {
    ...state,
    coins: TEMPORARY_UNLIMITED_COINS,
    persistedCoins: state.persistedCoins ?? state.coins,
  };
}

function readState(): LocalGameState {
  const storage = getStorage();
  let stored: string | null;
  try {
    stored = storage.getItem(STORAGE_KEY);
  } catch (error) {
    throw new Error(
      `No se pudo leer el almacenamiento local: ${error instanceof Error ? error.message : "acceso denegado"}`,
    );
  }
  if (!stored) {
    try {
      storage.removeItem(LEGACY_STORAGE_KEY);
    } catch (error) {
      throw new Error(
        `No se pudo reiniciar el perfil local: ${error instanceof Error ? error.message : "acceso denegado"}`,
      );
    }
    const state = withTemporaryCoins(emptyState());
    writeState(state);
    return state;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    throw new Error(
      "El archivo de guardado local está dañado y no se ha modificado.",
    );
  }

  if (
    !isRecord(parsed) ||
    (parsed.version !== 6 &&
      parsed.version !== 7 &&
      parsed.version !== 8 &&
      parsed.version !== 9 &&
      parsed.version !== 10 &&
      parsed.version !== 11) ||
    !Array.isArray(parsed.ownedCardKeys) ||
    !parsed.ownedCardKeys.every((key) => typeof key === "string")
  ) {
    throw new Error(
      "El formato del guardado local no es compatible; no se ha sobrescrito.",
    );
  }

  const scoutingPoints =
    parsed.version >= 10 ? parsed.scoutingPoints : 0;
  const packsSinceRare = parsed.version >= 10 ? parsed.packsSinceRare : 0;
  if (
    !isNonNegativeInteger(scoutingPoints) ||
    !isNonNegativeInteger(packsSinceRare) ||
    packsSinceRare >= rareGuaranteeInterval
  ) {
    throw new Error(
      "El formato del progreso de sobres no es compatible; no se ha sobrescrito.",
    );
  }

  const profile = parsed.profile === null
    ? null
    : isRecord(parsed.profile) &&
        typeof parsed.profile.id === "string" &&
        typeof parsed.profile.handle === "string" &&
        typeof parsed.profile.createdAt === "string"
      ? {
          id: parsed.profile.id,
          handle: parsed.profile.handle,
          createdAt: parsed.profile.createdAt,
        }
      : undefined;
  if (
    profile === undefined ||
    (parsed.activeProfileId !== null &&
      typeof parsed.activeProfileId !== "string")
  ) {
    throw new Error(
      "El formato del perfil local no es compatible; no se ha sobrescrito.",
    );
  }
  const marketListings =
    parsed.version === 11
      ? parseMarketListings(parsed.marketListings)
      : [];
  const marketEvents =
    parsed.version === 11 ? parseMarketEvents(parsed.marketEvents) : [];
  const activeProfileId = parsed.activeProfileId;
  const lastDailyTrainingAt =
    parsed.lastDailyTrainingAt === null
      ? null
      : isNonNegativeInteger(parsed.lastDailyTrainingAt)
        ? parsed.lastDailyTrainingAt
        : undefined;
  if (
    !isNonNegativeInteger(parsed.coins) ||
    (parsed.lastFirstKickDate !== null &&
      typeof parsed.lastFirstKickDate !== "string") ||
    lastDailyTrainingAt === undefined ||
    !isNonNegativeInteger(parsed.sbcPackCredits) ||
    !isPendingChoicePack(parsed.pendingChoicePack) ||
    !isDailyMissionState(parsed.dailyMissionState) ||
    !isWeeklyMissionState(parsed.weeklyMissionState) ||
    !isSbcDailyState(parsed.sbcDailyState)
  ) {
    throw new Error(
      "El formato del guardado local no es compatible; no se ha sobrescrito.",
    );
  }

  const state = withTemporaryCoins({
    version: 11,
    profile,
    activeProfileId,
    ownedCardKeys: [...parsed.ownedCardKeys],
    scoutingPoints,
    packsSinceRare,
    marketActivity: parseMarketActivity(parsed.marketActivity),
    marketListings,
    marketEvents,
    coins: parsed.coins,
    lastFirstKickDate: parsed.lastFirstKickDate,
    lastDailyTrainingAt,
    sbcPackCredits: parsed.sbcPackCredits,
    pendingChoicePack:
      parsed.pendingChoicePack === null
        ? null
        : {
            candidateKeys: [...parsed.pendingChoicePack.candidateKeys],
            rarePlusKeys: [
              ...(parsed.pendingChoicePack.rarePlusKeys ?? []),
            ],
            selectedKeys: [...parsed.pendingChoicePack.selectedKeys],
            price: parsed.pendingChoicePack.price,
          },
    sbcDailyState: {
      date: parsed.sbcDailyState.date,
      completed: [...new Set(parsed.sbcDailyState.completed)],
    },
    dailyMissionState: {
      ...parsed.dailyMissionState,
      claimed: [...new Set(parsed.dailyMissionState.claimed)],
    },
    weeklyMissionState: {
      ...parsed.weeklyMissionState,
      claimed: [...new Set(parsed.weeklyMissionState.claimed)],
    },
  });
  if (parsed.version !== 11) writeState(state);
  return state;
}

function writeState(state: LocalGameState): void {
  const { persistedCoins, ...stateToStore } = state;
  const serializedState = TEMPORARY_UNLIMITED_COINS_ENABLED
    ? { ...stateToStore, coins: persistedCoins ?? state.coins }
    : stateToStore;
  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify(serializedState));
  } catch (error) {
    throw new Error(
      `No se pudo guardar en este navegador: ${error instanceof Error ? error.message : "almacenamiento no disponible"}`,
    );
  }
}

function requireActiveProfile(state: LocalGameState): void {
  if (!state.profile || state.profile.id !== state.activeProfileId) {
    throw new Error("Inicia tu perfil local antes de guardar la colección.");
  }
}

function getCurrentDailyMissionState(
  state: LocalGameState,
): DailyMissionState {
  return state.dailyMissionState.date === getLocalDateKey()
    ? state.dailyMissionState
    : emptyDailyMissionState();
}

function getCurrentWeeklyMissionState(
  state: LocalGameState,
): WeeklyMissionState {
  return state.weeklyMissionState.week === getLocalWeekKey()
    ? state.weeklyMissionState
    : emptyWeeklyMissionState();
}

function getCurrentSbcDailyState(state: LocalGameState): SbcDailyState {
  return state.sbcDailyState.date === getLocalDateKey()
    ? state.sbcDailyState
    : emptySbcDailyState();
}

function getProgressFromState(state: LocalGameState): LocalGameProgress {
  const today = getLocalDateKey();
  const dailyMissions = getCurrentDailyMissionState(state);
  const weeklyMissions = getCurrentWeeklyMissionState(state);
  const dailyTrainingReadyAt =
    state.lastDailyTrainingAt === null
      ? null
      : state.lastDailyTrainingAt + dailyTrainingCooldownMs;
  return {
    coins: state.coins,
    scoutingPoints: state.scoutingPoints,
    packsSinceRare: state.packsSinceRare,
    firstKickAvailable: state.lastFirstKickDate !== today,
    dailyTrainingReadyAt,
    sbcPackCredits: state.sbcPackCredits,
    completedSbcIds: getCurrentSbcDailyState(state).completed,
    pendingChoicePack: state.pendingChoicePack,
    marketActivity: state.marketActivity,
    marketListings: state.marketListings,
    marketEvents: state.marketEvents,
    dailyMissions: dailyMissionDefinitions.map((mission) => ({
      ...mission,
      progress: dailyMissions[mission.counter],
      claimed: dailyMissions.claimed.includes(mission.id),
    })),
    weeklyMissions: weeklyMissionDefinitions.map((mission) => ({
      ...mission,
      progress: weeklyMissions[mission.counter],
      claimed: weeklyMissions.claimed.includes(mission.id),
    })),
  };
}

export function getSavedLocalProfile(): LocalPlayerProfile | null {
  return readState().profile;
}

export function getActiveLocalProfile(): LocalPlayerProfile | null {
  const state = readState();
  return state.profile?.id === state.activeProfileId ? state.profile : null;
}

export function createLocalProfile(handle: string): LocalPlayerProfile {
  const cleanHandle = handle.trim();
  if (cleanHandle.length < 2 || cleanHandle.length > 24) {
    throw new Error("El alias debe tener entre 2 y 24 caracteres.");
  }

  const state = readState();
  if (state.profile) {
    throw new Error(
      "Ya existe un perfil en este navegador. Continúa esa partida para conservar tu colección.",
    );
  }

  const profile: LocalPlayerProfile = {
    id: crypto.randomUUID(),
    handle: cleanHandle,
    createdAt: new Date().toISOString(),
  };
  writeState({
    ...state,
    profile,
    activeProfileId: profile.id,
  });
  return profile;
}

export function resumeLocalProfile(): LocalPlayerProfile {
  const state = readState();
  if (!state.profile) {
    throw new Error("Todavía no hay un perfil guardado en este navegador.");
  }

  writeState({ ...state, activeProfileId: state.profile.id });
  return state.profile;
}

export function signOutLocalProfile(): void {
  const state = readState();
  writeState({ ...state, activeProfileId: null });
}

export function getOwnedCardKeys(): string[] {
  return readState().ownedCardKeys;
}

export function replaceOwnedCardKeys(cardKeys: string[]): void {
  const state = readState();
  requireActiveProfile(state);
  writeState({
    ...state,
    ownedCardKeys: [...cardKeys],
  });
}

export function getLocalGameProgress(): LocalGameProgress {
  return getProgressFromState(readState());
}

type MarketCard = Pick<
  CatalogCard,
  "key" | "rarityCode" | "specialEditionCode" | "total"
>;

export function getCardMarketPrice(
  card: MarketCard,
  marketActivity: CardMarketState = {},
): number {
  const basePrice =
    cardMarketPrices[
      getCardHierarchyTier(card.rarityCode, card.specialEditionCode).code
    ];
  const activity = marketActivity[card.key] ?? { demand: 0, supply: 0 };
  const marketMultiplier = Math.min(
    1.5,
    Math.max(0.65, 1 + (activity.demand - activity.supply) * 0.015),
  );
  const power = Math.max(0, Math.min(1800, card.total ?? 900));
  const powerMultiplier = 0.75 + (power / 1800) * 0.55;

  return Math.max(
    10,
    Math.round((basePrice * marketMultiplier * powerMultiplier) / 10) * 10,
  );
}

function addMarketEvent(
  events: MarketEvent[],
  kind: MarketEvent["kind"],
  message: string,
  createdAt: number,
): MarketEvent[] {
  return [
    ...events,
    { id: crypto.randomUUID(), kind, message, createdAt },
  ].slice(-maxMarketEvents);
}

function recordMarketAcquisition(
  cardKey: string,
  ownedCardKeys: string[],
  dailyMissions: DailyMissionState,
  weeklyMissions: WeeklyMissionState,
): void {
  const isNewCard = !ownedCardKeys.includes(cardKey);
  ownedCardKeys.push(cardKey);
  if (isNewCard) {
    dailyMissions.newPlayersCollected += 1;
    weeklyMissions.newPlayersCollected += 1;
  }
}

function getRandomBotName(): string {
  return botNames[Math.floor(Math.random() * botNames.length)];
}

function roundMarketPrice(price: number): number {
  return Math.max(10, Math.round(price / 10) * 10);
}

export function getMinimumNextMarketBid(
  listing: Pick<MarketListing, "price" | "bidAmount">,
): number {
  const currentBid = listing.bidAmount ?? listing.price;
  const increment = Math.max(10, Math.ceil(currentBid * 0.1 / 10) * 10);
  return currentBid + increment;
}

export function createMarketListing(
  card: CatalogCard,
  saleType: MarketSaleType,
  price: number,
): void {
  const state = readState();
  requireActiveProfile(state);
  if (
    card.type !== "player" ||
    !card.key.startsWith("player:") ||
    (saleType !== "fixed" && saleType !== "auction")
  ) {
    throw new Error("La publicación seleccionada no es válida.");
  }
  if (
    !Number.isSafeInteger(price) ||
    price < 10 ||
    price > 1_000_000_000
  ) {
    throw new Error("El precio debe estar entre 10 y 1.000.000.000 monedas.");
  }
  if (!state.ownedCardKeys.includes(card.key)) {
    throw new Error("No tienes una copia disponible para publicar.");
  }
  if (
    state.marketListings.filter(({ sellerType }) => sellerType === "player")
      .length >= maxPlayerMarketListings
  ) {
    throw new Error("Ya tienes el máximo de 20 publicaciones activas.");
  }
  if (state.marketListings.length >= maxMarketListings) {
    throw new Error("El mercado está lleno; inténtalo más tarde.");
  }

  const now = Date.now();
  const ownedCardKeys = [...state.ownedCardKeys];
  ownedCardKeys.splice(ownedCardKeys.indexOf(card.key), 1);
  const listing: MarketListing = {
    id: crypto.randomUUID(),
    cardKey: card.key,
    sellerType: "player",
    sellerName: state.profile?.handle ?? "Entrenador",
    saleType,
    price,
    bidAmount: null,
    bidderType: null,
    bidderName: null,
    createdAt: now,
    expiresAt: now + marketListingDurationMs,
  };
  writeState({
    ...state,
    ownedCardKeys,
    marketListings: [...state.marketListings, listing],
    marketEvents: addMarketEvent(
      state.marketEvents,
      "listed",
      `${card.name} publicada ${saleType === "fixed" ? "por" : "en subasta desde"} ${price.toLocaleString("es-ES")} monedas.`,
      now,
    ),
  });
}

export function cancelMarketListing(
  listingId: string,
  cardName: string,
): void {
  const state = readState();
  requireActiveProfile(state);
  const listing = state.marketListings.find(({ id }) => id === listingId);
  if (!listing || listing.sellerType !== "player") {
    throw new Error("No se encontró tu publicación activa.");
  }
  if (listing.bidderType === "player") {
    throw new Error("No puedes retirar una subasta con tu puja activa.");
  }
  const now = Date.now();
  writeState({
    ...state,
    ownedCardKeys: [...state.ownedCardKeys, listing.cardKey],
    marketListings: state.marketListings.filter(({ id }) => id !== listingId),
    marketEvents: addMarketEvent(
      state.marketEvents,
      "cancelled",
      `Retiraste la publicación de ${cardName}.`,
      now,
    ),
  });
}

export function buyMarketListing(
  listingId: string,
  card: CatalogCard,
): void {
  const state = readState();
  requireActiveProfile(state);
  const listing = state.marketListings.find(({ id }) => id === listingId);
  if (
    !listing ||
    listing.sellerType !== "bot" ||
    listing.saleType !== "fixed" ||
    listing.expiresAt <= Date.now() ||
    listing.cardKey !== card.key ||
    card.type !== "player"
  ) {
    throw new Error("Esta carta ya no está disponible en el mercado.");
  }
  if (state.coins < listing.price) {
    throw new Error(
      `Necesitas ${listing.price.toLocaleString("es-ES")} monedas para comprarla.`,
    );
  }

  const coins = state.coins - listing.price;
  const dailyMissions = getCurrentDailyMissionState(state);
  const weeklyMissions = getCurrentWeeklyMissionState(state);
  const ownedCardKeys = [...state.ownedCardKeys];
  recordMarketAcquisition(
    card.key,
    ownedCardKeys,
    dailyMissions,
    weeklyMissions,
  );
  const now = Date.now();
  writeState({
    ...state,
    coins,
    ownedCardKeys,
    marketActivity: incrementMarketActivity(
      state.marketActivity,
      card.key,
      "demand",
    ),
    marketListings: state.marketListings.filter(({ id }) => id !== listingId),
    marketEvents: addMarketEvent(
      state.marketEvents,
      "won",
      `Compraste ${card.name} a ${listing.sellerName} por ${listing.price.toLocaleString("es-ES")} monedas.`,
      now,
    ),
    dailyMissionState: dailyMissions,
    weeklyMissionState: weeklyMissions,
  });
}

export function placeMarketBid(
  listingId: string,
  bidAmount: number,
  cardName: string,
): void {
  const state = readState();
  requireActiveProfile(state);
  const listing = state.marketListings.find(({ id }) => id === listingId);
  if (
    !listing ||
    listing.sellerType !== "bot" ||
    listing.saleType !== "auction" ||
    listing.expiresAt <= Date.now()
  ) {
    throw new Error("Esta subasta ya no está disponible.");
  }
  const minimumBid = getMinimumNextMarketBid(listing);
  if (
    !Number.isSafeInteger(bidAmount) ||
    bidAmount < minimumBid ||
    bidAmount > 1_000_000_000
  ) {
    throw new Error(
      `La puja debe ser de ${minimumBid.toLocaleString("es-ES")} a 1.000.000.000 monedas.`,
    );
  }

  const refund = listing.bidderType === "player" ? listing.bidAmount ?? 0 : 0;
  const availableCoins = state.coins + refund;
  if (availableCoins < bidAmount) {
    throw new Error("No tienes suficientes monedas para esa puja.");
  }
  const now = Date.now();
  const nextListing: MarketListing = {
    ...listing,
    bidAmount,
    bidderType: "player",
    bidderName: state.profile?.handle ?? "Entrenador",
  };
  writeState({
    ...state,
    coins: availableCoins - bidAmount,
    marketListings: state.marketListings.map((entry) =>
      entry.id === listingId ? nextListing : entry,
    ),
    marketEvents: addMarketEvent(
      state.marketEvents,
      "bid",
      `Pujaste ${bidAmount.toLocaleString("es-ES")} monedas por ${cardName}.`,
      now,
    ),
  });
}

export function visitMarket(cards: CatalogCard[]): LocalGameProgress {
  const state = readState();
  requireActiveProfile(state);
  const playerCards = cards.filter(
    (card) => card.type === "player" && card.key.startsWith("player:"),
  );
  if (playerCards.length === 0) {
    throw new Error("No hay cartas disponibles para cargar el mercado.");
  }
  const cardsByKey = new Map(playerCards.map((card) => [card.key, card]));
  const now = Date.now();
  const ownedCardKeys = [...state.ownedCardKeys];
  const dailyMissions = getCurrentDailyMissionState(state);
  const weeklyMissions = getCurrentWeeklyMissionState(state);
  let coins = state.coins;
  let marketActivity = state.marketActivity;
  let marketEvents = [...state.marketEvents];
  let activeListings: MarketListing[] = [];

  for (const listing of state.marketListings) {
    const card = cardsByKey.get(listing.cardKey);
    if (listing.expiresAt > now && card) {
      activeListings.push(listing);
      continue;
    }

    if (listing.sellerType === "player") {
      if (listing.saleType === "auction" && listing.bidderType === "bot") {
        const saleCoins = coins + (listing.bidAmount ?? 0);
        if (!Number.isSafeInteger(saleCoins)) {
          throw new Error("El saldo de monedas superaría el límite permitido.");
        }
        coins = saleCoins;
        dailyMissions.cardsSold += 1;
        weeklyMissions.cardsSold += 1;
        marketActivity = incrementMarketActivity(
          marketActivity,
          listing.cardKey,
          "supply",
        );
        marketEvents = addMarketEvent(
          marketEvents,
          "sold",
          `¡${card?.name ?? "Tu carta"} vendida a ${listing.bidderName} por ${(listing.bidAmount ?? 0).toLocaleString("es-ES")} monedas!`,
          now,
        );
      } else {
        ownedCardKeys.push(listing.cardKey);
        marketEvents = addMarketEvent(
          marketEvents,
          "expired",
          `${card?.name ?? "Una carta"} volvió a tu colección al terminar su publicación.`,
          now,
        );
      }
    } else if (
      listing.saleType === "auction" &&
      listing.bidderType === "player" &&
      listing.bidAmount !== null
    ) {
      if (card) {
        recordMarketAcquisition(
          card.key,
          ownedCardKeys,
          dailyMissions,
          weeklyMissions,
        );
        marketActivity = incrementMarketActivity(
          marketActivity,
          card.key,
          "demand",
        );
        marketEvents = addMarketEvent(
          marketEvents,
          "won",
          `¡Ganaste la subasta de ${card.name} por ${listing.bidAmount.toLocaleString("es-ES")} monedas!`,
          now,
        );
      } else {
        coins += listing.bidAmount;
        marketEvents = addMarketEvent(
          marketEvents,
          "expired",
          "La carta de tu subasta ya no está en el catálogo; se devolvió tu puja.",
          now,
        );
      }
    } else {
      marketEvents = addMarketEvent(
        marketEvents,
        "expired",
        `La publicación de ${card?.name ?? "una carta"} terminó sin venta.`,
        now,
      );
    }
  }

  const listingsAfterBotActivity: MarketListing[] = [];
  for (const listing of activeListings) {
    const card = cardsByKey.get(listing.cardKey);
    if (!card) continue;

    if (listing.sellerType === "player" && listing.saleType === "fixed") {
      const referencePrice = getCardMarketPrice(card, marketActivity);
      const ratio = listing.price / referencePrice;
      const botBuyChance = Math.max(
        0.04,
        Math.min(0.72, 0.62 / Math.max(0.75, ratio)),
      );
      if (Math.random() < botBuyChance) {
        const saleCoins = coins + listing.price;
        if (!Number.isSafeInteger(saleCoins)) {
          throw new Error("El saldo de monedas superaría el límite permitido.");
        }
        coins = saleCoins;
        dailyMissions.cardsSold += 1;
        weeklyMissions.cardsSold += 1;
        marketActivity = incrementMarketActivity(
          marketActivity,
          card.key,
          "supply",
        );
        marketEvents = addMarketEvent(
          marketEvents,
          "sold",
          `¡${card.name} vendida a ${listing.sellerName} por ${listing.price.toLocaleString("es-ES")} monedas!`,
          now,
        );
        continue;
      }
    }

    if (listing.saleType === "auction") {
      const referencePrice = getCardMarketPrice(card, marketActivity);
      const nextBid = getMinimumNextMarketBid(listing);
      const botMaximumBid = roundMarketPrice(referencePrice * 1.65);
      if (
        nextBid <= botMaximumBid &&
        Math.random() < (listing.sellerType === "player" ? 0.62 : 0.3)
      ) {
        const previousPlayerBid =
          listing.bidderType === "player" ? listing.bidAmount ?? 0 : 0;
        coins += previousPlayerBid;
        const bidderName = getRandomBotName();
        const updatedListing: MarketListing = {
          ...listing,
          bidAmount: nextBid,
          bidderType: "bot",
          bidderName,
        };
        marketEvents = addMarketEvent(
          marketEvents,
          listing.bidderType === "player" ? "outbid" : "bid",
          listing.bidderType === "player"
            ? `${bidderName} superó tu puja por ${card.name}; se devolvieron tus monedas.`
            : `${bidderName} pujó ${nextBid.toLocaleString("es-ES")} monedas por ${card.name}.`,
          now,
        );
        listingsAfterBotActivity.push(updatedListing);
        continue;
      }
    }

    listingsAfterBotActivity.push(listing);
  }

  activeListings = listingsAfterBotActivity;
  while (
    activeListings.filter(({ sellerType }) => sellerType === "bot").length <
      botMarketStockTarget &&
    activeListings.length < maxMarketListings
  ) {
    const card = playerCards[Math.floor(Math.random() * playerCards.length)];
    const referencePrice = getCardMarketPrice(card, marketActivity);
    const saleType: MarketSaleType = Math.random() < 0.28 ? "auction" : "fixed";
    const price = roundMarketPrice(
      referencePrice * (0.8 + Math.random() * 0.8),
    );
    activeListings.push({
      id: crypto.randomUUID(),
      cardKey: card.key,
      sellerType: "bot",
      sellerName: getRandomBotName(),
      saleType,
      price,
      bidAmount: null,
      bidderType: null,
      bidderName: null,
      createdAt: now,
      expiresAt: now + marketListingDurationMs,
    });
  }

  const nextState: LocalGameState = {
    ...state,
    coins,
    ownedCardKeys,
    marketActivity,
    marketListings: activeListings,
    marketEvents,
    dailyMissionState: dailyMissions,
    weeklyMissionState: weeklyMissions,
  };
  writeState(nextState);
  return getProgressFromState(nextState);
}

export function openPlayerPack(
  cards: CatalogCard[],
  source: PackSource,
  packPrice: number,
): string[] {
  const state = readState();
  requireActiveProfile(state);
  if (state.pendingChoicePack) {
    throw new Error("Termina primero la elección del sobre que ya has abierto.");
  }
  if (source === "choice-pack") {
    throw new Error("Los sobres de elección deben completarse por rondas.");
  }
  if (!Number.isSafeInteger(packPrice) || packPrice < 0) {
    throw new Error("El precio del sobre no es válido.");
  }
  const uniqueCardKeys = [...new Set(cards.map(({ key }) => key))];
  const distinctCardKeys = new Set(
    uniqueCardKeys.map(
      (key) => parseEditionCardKey(key)?.baseKey ?? key,
    ),
  );
  const expectedCardCount =
    source === "raimon-rising-10"
      ? 10
      : source === "raimon-rising-20"
        ? 20
        : source === "raimon-rising-30"
          ? 30
          : playersPerPack;
  if (
    uniqueCardKeys.length !== expectedCardCount ||
    uniqueCardKeys.length > maxPlayersPerPack ||
    uniqueCardKeys.length !== cards.length ||
    distinctCardKeys.size !== uniqueCardKeys.length ||
    !cards.every(
      (card) => card.type === "player" && card.key.startsWith("player:"),
    )
  ) {
    throw new Error("El sobre debe contener cartas de jugador distintas.");
  }

  const currentOwnedKeys = new Set(state.ownedCardKeys);
  const newCards = uniqueCardKeys.filter((key) => !currentOwnedKeys.has(key));
  const containsRarePlus = cards.some(
    (card) =>
      getCardHierarchyRank(card.rarityCode, card.specialEditionCode) >=
      rareGuaranteeRank,
  );

  const now = Date.now();
  const today = getLocalDateKey();
  const dailyMissions = getCurrentDailyMissionState(state);
  const weeklyMissions = getCurrentWeeklyMissionState(state);
  let coins = state.coins;
  let lastFirstKickDate = state.lastFirstKickDate;
  let lastDailyTrainingAt = state.lastDailyTrainingAt;
  let sbcPackCredits = state.sbcPackCredits;
  let scoutingPoints = state.scoutingPoints;

  if (source === "welcome") {
    if (packPrice !== 0) {
      throw new Error("First Kick debe ser gratuito.");
    }
    if (lastFirstKickDate === today) {
      throw new Error("First Kick ya se ha reclamado hoy.");
    }
    lastFirstKickDate = today;
  } else if (source === "daily") {
    if (packPrice !== 0) {
      throw new Error("Daily Training debe ser gratuito.");
    }
    if (
      lastDailyTrainingAt !== null &&
      now < lastDailyTrainingAt + dailyTrainingCooldownMs
    ) {
      throw new Error("Daily Training vuelve a estar disponible cada 2 horas.");
    }
    lastDailyTrainingAt = now;
  } else if (source === "sbc-reward") {
    if (packPrice !== 0) {
      throw new Error("El sobre de recompensa SBC debe ser gratuito.");
    }
    if (sbcPackCredits < 1) {
      throw new Error("No tienes sobres de recompensa SBC disponibles.");
    }
    sbcPackCredits -= 1;
  } else if (source === "scouting-reward") {
    if (packPrice !== 0) {
      throw new Error("El sobre de exploración se canjea con puntos.");
    }
    if (scoutingPoints < scoutingPointsPerPack) {
      throw new Error("No tienes suficientes puntos de exploración.");
    }
    scoutingPoints -= scoutingPointsPerPack;
  } else {
    if (packPrice === 0) {
      throw new Error("El precio del sobre debe ser mayor que cero.");
    }
    if (coins < packPrice) {
      throw new Error("No tienes suficientes monedas para comprar este sobre.");
    }
    coins -= packPrice;
  }

  const marketActivity = uniqueCardKeys.reduce(
    (activity, cardKey) =>
      incrementMarketActivity(activity, cardKey, "supply"),
    state.marketActivity,
  );
  const packsSinceRare = containsRarePlus
    ? 0
    : Math.min(rareGuaranteeInterval - 1, state.packsSinceRare + 1);
  writeState({
    ...state,
    ownedCardKeys: [...state.ownedCardKeys, ...uniqueCardKeys],
    marketActivity,
    coins,
    scoutingPoints,
    packsSinceRare,
    lastFirstKickDate,
    lastDailyTrainingAt,
    sbcPackCredits,
    dailyMissionState: {
      ...dailyMissions,
      packsOpened: dailyMissions.packsOpened + 1,
      newPlayersCollected:
        dailyMissions.newPlayersCollected + newCards.length,
    },
    weeklyMissionState: {
      ...weeklyMissions,
      packsOpened: weeklyMissions.packsOpened + 1,
      newPlayersCollected:
        weeklyMissions.newPlayersCollected + newCards.length,
    },
  });
  return uniqueCardKeys;
}

export function beginPlayerChoicePack(
  candidateKeys: string[],
  packPrice: number,
  rarePlusKeys: string[],
): void {
  const state = readState();
  requireActiveProfile(state);
  if (state.pendingChoicePack) {
    throw new Error("Ya tienes una elección de sobre pendiente.");
  }
  if (
    candidateKeys.length !== 15 ||
    !candidateKeys.every((key) => key.startsWith("player:")) ||
    new Set(candidateKeys).size !== 15 ||
    !rarePlusKeys.every(
      (key) => candidateKeys.includes(key),
    ) ||
    new Set(rarePlusKeys).size !== rarePlusKeys.length ||
    !Number.isSafeInteger(packPrice) ||
    packPrice < 1
  ) {
    throw new Error("El sobre de elección no tiene un contenido válido.");
  }
  const distinctPlayers = new Set(
    candidateKeys.map((key) => parseEditionCardKey(key)?.baseKey ?? key),
  );
  if (distinctPlayers.size !== candidateKeys.length) {
    throw new Error("El sobre de elección no puede repetir jugadores.");
  }
  if (state.coins < packPrice) {
    throw new Error("No tienes suficientes monedas para este sobre.");
  }

  writeState({
    ...state,
    coins: state.coins - packPrice,
    pendingChoicePack: {
      candidateKeys: [...candidateKeys],
      rarePlusKeys: [...rarePlusKeys],
      selectedKeys: [],
      price: packPrice,
    },
  });
}

export function choosePlayerChoiceCard(cardKey: string): string[] | null {
  const state = readState();
  requireActiveProfile(state);
  const pending = state.pendingChoicePack;
  if (!pending) {
    throw new Error("No tienes una elección de sobre pendiente.");
  }

  const roundIndex = pending.selectedKeys.length;
  const currentRound = pending.candidateKeys.slice(
    roundIndex * 3,
    roundIndex * 3 + 3,
  );
  if (!currentRound.includes(cardKey)) {
    throw new Error("La carta no pertenece a la ronda actual.");
  }

  const selectedKeys = [...pending.selectedKeys, cardKey];
  if (selectedKeys.length < 5) {
    writeState({
      ...state,
      pendingChoicePack: { ...pending, selectedKeys },
    });
    return null;
  }

  const currentOwnedKeys = new Set(state.ownedCardKeys);
  const newCards = selectedKeys.filter((key) => !currentOwnedKeys.has(key));
  const marketActivity = selectedKeys.reduce(
    (activity, key) => incrementMarketActivity(activity, key, "supply"),
    state.marketActivity,
  );
  const dailyMissions = getCurrentDailyMissionState(state);
  const weeklyMissions = getCurrentWeeklyMissionState(state);
  const containsRarePlus = selectedKeys.some((key) =>
    pending.rarePlusKeys?.includes(key),
  );
  writeState({
    ...state,
    ownedCardKeys: [...state.ownedCardKeys, ...selectedKeys],
    marketActivity,
    pendingChoicePack: null,
    packsSinceRare: containsRarePlus
      ? 0
      : Math.min(rareGuaranteeInterval - 1, state.packsSinceRare + 1),
    dailyMissionState: {
      ...dailyMissions,
      packsOpened: dailyMissions.packsOpened + 1,
      newPlayersCollected:
        dailyMissions.newPlayersCollected + newCards.length,
    },
    weeklyMissionState: {
      ...weeklyMissions,
      packsOpened: weeklyMissions.packsOpened + 1,
      newPlayersCollected:
        weeklyMissions.newPlayersCollected + newCards.length,
    },
  });
  return selectedKeys;
}

export function completeSbcChallenge(
  challengeId: SbcChallengeId,
  submittedCards: CatalogCard[],
): void {
  const state = readState();
  requireActiveProfile(state);
  const challenge = sbcChallenges.find(({ id }) => id === challengeId);
  if (!challenge) {
    throw new Error("El desafío SBC seleccionado no existe.");
  }

  const sbcDailyState = getCurrentSbcDailyState(state);
  if (sbcDailyState.completed.includes(challengeId)) {
    throw new Error("Ya has completado este SBC hoy.");
  }
  if (!isSbcEligible(challengeId, submittedCards)) {
    throw new Error("Las cartas seleccionadas no cumplen los requisitos.");
  }

  const submittedKeys = submittedCards.map(({ key }) => key);
  const submittedCounts = new Map<string, number>();
  const ownedCounts = new Map<string, number>();
  for (const key of submittedKeys) {
    submittedCounts.set(key, (submittedCounts.get(key) ?? 0) + 1);
  }
  for (const key of state.ownedCardKeys) {
    ownedCounts.set(key, (ownedCounts.get(key) ?? 0) + 1);
  }
  if (
    [...submittedCounts].some(
      ([key, count]) => (ownedCounts.get(key) ?? 0) < count,
    )
  ) {
    throw new Error("No tienes todas las cartas seleccionadas en tu equipo.");
  }

  const ownedCardKeys = [...state.ownedCardKeys];
  for (const key of submittedKeys) {
    const index = ownedCardKeys.indexOf(key);
    if (index < 0) {
      throw new Error("No tienes todas las cartas seleccionadas en tu equipo.");
    }
    ownedCardKeys.splice(index, 1);
  }

  const coins = state.coins + challenge.rewardCoins;
  const sbcPackCredits = state.sbcPackCredits + 1;
  const scoutingPoints = state.scoutingPoints + challenge.rewardScoutPoints;
  if (
    !Number.isSafeInteger(coins) ||
    !Number.isSafeInteger(sbcPackCredits) ||
    !Number.isSafeInteger(scoutingPoints)
  ) {
    throw new Error("La recompensa superaría el límite permitido.");
  }

  const dailyMissions = getCurrentDailyMissionState(state);
  const weeklyMissions = getCurrentWeeklyMissionState(state);
  writeState({
    ...state,
    ownedCardKeys,
    coins,
    scoutingPoints,
    sbcPackCredits,
    sbcDailyState: {
      ...sbcDailyState,
      completed: [...sbcDailyState.completed, challengeId],
    },
    dailyMissionState: {
      ...dailyMissions,
      sbcsCompleted: dailyMissions.sbcsCompleted + 1,
    },
    weeklyMissionState: {
      ...weeklyMissions,
      sbcsCompleted: weeklyMissions.sbcsCompleted + 1,
    },
  });
}

export function claimDailyMission(missionId: DailyMissionId): void {
  const state = readState();
  requireActiveProfile(state);
  const mission = dailyMissionDefinitions.find(({ id }) => id === missionId);
  if (!mission) {
    throw new Error("La misión seleccionada no existe.");
  }

  const dailyMissions = getCurrentDailyMissionState(state);
  if (dailyMissions.claimed.includes(missionId)) {
    throw new Error("Ya has reclamado esta recompensa hoy.");
  }

  if (dailyMissions[mission.counter] < mission.goal) {
    throw new Error("Completa la misión antes de reclamar la recompensa.");
  }

  const coins = state.coins + mission.reward;
  const scoutingPoints = state.scoutingPoints + mission.rewardScoutPoints;
  if (!Number.isSafeInteger(coins) || !Number.isSafeInteger(scoutingPoints)) {
    throw new Error("El saldo de monedas superaría el límite permitido.");
  }
  writeState({
    ...state,
    coins,
    scoutingPoints,
    dailyMissionState: {
      ...dailyMissions,
      claimed: [...dailyMissions.claimed, missionId],
    },
  });
}

export function claimWeeklyMission(missionId: WeeklyMissionId): void {
  const state = readState();
  requireActiveProfile(state);
  const mission = weeklyMissionDefinitions.find(({ id }) => id === missionId);
  if (!mission) {
    throw new Error("La misión semanal seleccionada no existe.");
  }

  const weeklyMissions = getCurrentWeeklyMissionState(state);
  if (weeklyMissions.claimed.includes(missionId)) {
    throw new Error("Ya has reclamado esta recompensa esta semana.");
  }
  if (weeklyMissions[mission.counter] < mission.goal) {
    throw new Error("Completa la misión antes de reclamar la recompensa.");
  }

  const coins = state.coins + mission.reward;
  const scoutingPoints = state.scoutingPoints + mission.rewardScoutPoints;
  if (!Number.isSafeInteger(coins) || !Number.isSafeInteger(scoutingPoints)) {
    throw new Error("El saldo de monedas superaría el límite permitido.");
  }
  writeState({
    ...state,
    coins,
    scoutingPoints,
    weeklyMissionState: {
      ...weeklyMissions,
      claimed: [...weeklyMissions.claimed, missionId],
    },
  });
}
