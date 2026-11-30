"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CollectibleCard } from "@/components/collectible-card";
import { CollectorNavIcon } from "@/components/collector-nav-icon";
import type { CatalogCard } from "@/lib/card-catalog";
import {
  createCardVariant,
  migrateOwnedCardKeys,
} from "@/lib/card-variants";
import {
  cardHierarchy,
  getCardHierarchyTier,
  getCardHierarchyRank,
  getEditionDetails,
  getRarityDetails,
  gameRarities,
  type CardHierarchyCode,
} from "@/lib/card-rarity";
import {
  beginPlayerChoicePack,
  claimDailyMission,
  claimWeeklyMission as claimWeeklyMissionReward,
  choosePlayerChoiceCard,
  getActiveLocalProfile,
  getCardMarketPrice,
  getLocalGameProgress,
  getOwnedCardKeys,
  openPlayerPack,
  rareGuaranteeInterval,
  playersPerPack,
  replaceOwnedCardKeys,
  scoutingPointsPerPack,
  signOutLocalProfile,
  type DailyMissionId,
  type LocalGameProgress,
  type PackSource,
  type WeeklyMissionId,
} from "@/lib/local-game-storage";

type PackHubProps = {
  initialCards: CatalogCard[];
  catalogError: string | null;
};

type PackRarityTier = (typeof gameRarities)[number]["className"];
type PackAnimationTier = PackRarityTier | "special";

type PackOpeningPhase =
  | "sealed"
  | "burst"
  | "spin"
  | "settled"
  | "results";

type PackOffer = {
  source: PackSource;
  title: string;
  category: string;
  description: string;
  productLabel: string;
  buttonLabel: string;
  playersCount?: number;
  isChoicePack?: boolean;
  tierOdds: Record<CardHierarchyCode, number>;
};

type PackOpeningState = {
  source: PackSource;
  productLabel: string;
  cards: CatalogCard[];
  bestCard: CatalogCard;
  tier: PackAnimationTier;
  animationRarity: PackRarityTier;
};

type ChoiceSelectionState = {
  offer: PackOffer;
  rounds: CatalogCard[][];
  selected: CatalogCard[];
  roundIndex: number;
  packPrice: number;
};

const packOffers: PackOffer[] = [
  {
    source: "welcome",
    title: "FIRST KICK",
    category: "SOBRE GRATIS DIARIO",
    description: "Reclama tu fichaje gratuito una vez cada día.",
    productLabel: "FIRST KICK",
    buttonLabel: "RECLAMAR",
    tierOdds: {
      N: 63.7,
      R: 23,
      SR: 8,
      EX: 1.5,
      H: 1,
      RADIANT: 0.7,
      FFI_ALL_STARS: 0.6,
      TIME_RIFT: 0.5,
      HISSATSU_EVENT: 0.4,
      INAZUMA_LEGACY: 0.3,
      FINAL_FORM: 0.25,
      D: 0.05,
    },
  },
  {
    source: "daily",
    title: "DAILY TRAINING",
    category: "SOBRE GRATIS CADA 2 HORAS",
    description: "Vuelve cada dos horas para ampliar tu colección.",
    productLabel: "DAILY TRAINING",
    buttonLabel: "RECLAMAR",
    tierOdds: {
      N: 81.52,
      R: 14,
      SR: 3.5,
      EX: 0.4,
      H: 0.16,
      RADIANT: 0.12,
      FFI_ALL_STARS: 0.09,
      TIME_RIFT: 0.07,
      HISSATSU_EVENT: 0.05,
      INAZUMA_LEGACY: 0.04,
      FINAL_FORM: 0.03,
      D: 0.02,
    },
  },
  {
    source: "sbc-reward",
    title: "SBC REWARD",
    category: "RECOMPENSA DE SBC",
    description: "Un sobre gratis por cada desafío de plantilla completado.",
    productLabel: "SBC REWARD",
    buttonLabel: "ABRIR RECOMPENSA",
    tierOdds: {
      N: 81.52,
      R: 14,
      SR: 3.5,
      EX: 0.4,
      H: 0.16,
      RADIANT: 0.12,
      FFI_ALL_STARS: 0.09,
      TIME_RIFT: 0.07,
      HISSATSU_EVENT: 0.05,
      INAZUMA_LEGACY: 0.04,
      FINAL_FORM: 0.03,
      D: 0.02,
    },
  },
  {
    source: "scouting-reward",
    title: "SCOUTING RAIMON",
    category: "RECOMPENSA DE EXPLORACIÓN",
    description: "Canjea puntos de exploración por cinco jugadores.",
    productLabel: "SCOUTING RAIMON",
    buttonLabel: "CANJEAR",
    tierOdds: {
      N: 57.25,
      R: 27,
      SR: 10,
      EX: 2,
      H: 0.8,
      RADIANT: 0.7,
      FFI_ALL_STARS: 0.6,
      TIME_RIFT: 0.5,
      HISSATSU_EVENT: 0.4,
      INAZUMA_LEGACY: 0.3,
      FINAL_FORM: 0.25,
      D: 0.2,
    },
  },
  {
    source: "raimon-rising",
    title: "RAIMON RISING",
    category: "SOBRE NORMAL",
    description: "El sobre equilibrado para construir tu equipo.",
    productLabel: "RAIMON RISING",
    buttonLabel: "COMPRAR",
    tierOdds: {
      N: 57.25,
      R: 27,
      SR: 10,
      EX: 2,
      H: 0.8,
      RADIANT: 0.7,
      FFI_ALL_STARS: 0.6,
      TIME_RIFT: 0.5,
      HISSATSU_EVENT: 0.4,
      INAZUMA_LEGACY: 0.3,
      FINAL_FORM: 0.25,
      D: 0.2,
    },
  },
  {
    source: "choice-pack",
    title: "ELECCIÓN RAIMON",
    category: "SOBRE DE ELECCIÓN",
    description: "Elige 1 de 3 jugadores en cada una de cinco rondas.",
    productLabel: "ELECCIÓN RAIMON",
    buttonLabel: "COMPRAR Y ELEGIR",
    playersCount: 5,
    isChoicePack: true,
    tierOdds: {
      N: 57.25,
      R: 27,
      SR: 10,
      EX: 2,
      H: 0.8,
      RADIANT: 0.7,
      FFI_ALL_STARS: 0.6,
      TIME_RIFT: 0.5,
      HISSATSU_EVENT: 0.4,
      INAZUMA_LEGACY: 0.3,
      FINAL_FORM: 0.25,
      D: 0.2,
    },
  },
  {
    source: "ffi-all-stars",
    title: "FFI ALL-STARS",
    category: "TEMÁTICO · SELECCIÓN INTERNACIONAL",
    description: "Probabilidades temáticas con jugadores de todo el catálogo.",
    productLabel: "FFI ALL-STARS",
    buttonLabel: "COMPRAR",
    tierOdds: {
      N: 36.9,
      R: 30,
      SR: 17,
      EX: 5,
      H: 2.5,
      RADIANT: 2.3,
      FFI_ALL_STARS: 2,
      TIME_RIFT: 1.5,
      HISSATSU_EVENT: 1,
      INAZUMA_LEGACY: 0.8,
      FINAL_FORM: 0.6,
      D: 0.4,
    },
  },
  {
    source: "time-rift",
    title: "TIME RIFT",
    category: "TEMÁTICO · VIAJE TEMPORAL",
    description: "Probabilidades temporales con jugadores de todo el catálogo.",
    productLabel: "TIME RIFT",
    buttonLabel: "COMPRAR",
    tierOdds: {
      N: 38.2,
      R: 28,
      SR: 16,
      EX: 5,
      H: 2.5,
      RADIANT: 2.4,
      FFI_ALL_STARS: 2,
      TIME_RIFT: 1.8,
      HISSATSU_EVENT: 1.4,
      INAZUMA_LEGACY: 1.1,
      FINAL_FORM: 0.9,
      D: 0.7,
    },
  },
  {
    source: "hissatsu-clash",
    title: "HISSATSU CLASH",
    category: "TEMÁTICO · TÉCNICAS",
    description: "Probabilidades de técnicas con jugadores de todo el catálogo.",
    productLabel: "HISSATSU CLASH",
    buttonLabel: "COMPRAR",
    tierOdds: {
      N: 41.8,
      R: 28,
      SR: 15,
      EX: 4.5,
      H: 2.2,
      RADIANT: 2,
      FFI_ALL_STARS: 1.6,
      TIME_RIFT: 1.3,
      HISSATSU_EVENT: 1.2,
      INAZUMA_LEGACY: 1,
      FINAL_FORM: 0.8,
      D: 0.6,
    },
  },
  {
    source: "keshin-awakening",
    title: "KESHIN AWAKENING",
    category: "TEMÁTICO · KESHIN",
    description: "Probabilidades de Keshin con jugadores de todo el catálogo.",
    productLabel: "KESHIN AWAKENING",
    buttonLabel: "COMPRAR",
    tierOdds: {
      N: 30,
      R: 25,
      SR: 18,
      EX: 10,
      H: 5,
      RADIANT: 3.5,
      FFI_ALL_STARS: 2.8,
      TIME_RIFT: 2.2,
      HISSATSU_EVENT: 1.5,
      INAZUMA_LEGACY: 0.9,
      FINAL_FORM: 0.7,
      D: 0.4,
    },
  },
  {
    source: "inazuma-legacy",
    title: "INAZUMA LEGACY",
    category: "TEMÁTICO · LEYENDAS",
    description: "Probabilidades de leyenda con jugadores de todo el catálogo.",
    productLabel: "INAZUMA LEGACY",
    buttonLabel: "COMPRAR",
    tierOdds: {
      N: 38.5,
      R: 24,
      SR: 17,
      EX: 6,
      H: 3.2,
      RADIANT: 2.8,
      FFI_ALL_STARS: 2.3,
      TIME_RIFT: 1.8,
      HISSATSU_EVENT: 1.4,
      INAZUMA_LEGACY: 1.3,
      FINAL_FORM: 1,
      D: 0.7,
    },
  },
  {
    source: "final-form",
    title: "FINAL FORM",
    category: "TEMÁTICO · FORMAS DEFINITIVAS",
    description: "Probabilidades definitivas con jugadores de todo el catálogo.",
    productLabel: "FINAL FORM",
    buttonLabel: "COMPRAR",
    tierOdds: {
      N: 39.3,
      R: 25,
      SR: 15,
      EX: 7,
      H: 4,
      RADIANT: 2.5,
      FFI_ALL_STARS: 2,
      TIME_RIFT: 1.6,
      HISSATSU_EVENT: 1.3,
      INAZUMA_LEGACY: 1,
      FINAL_FORM: 0.8,
      D: 0.5,
    },
  },
];

const standardOffer = packOffers.find(
  (offer) => offer.source === "raimon-rising",
);
if (!standardOffer) {
  throw new Error("Falta la configuración del sobre Raimon Rising.");
}
for (const size of [
  { source: "raimon-rising-10", count: 10 },
  { source: "raimon-rising-20", count: 20 },
  { source: "raimon-rising-30", count: 30 },
] as const) {
  packOffers.push({
    ...standardOffer,
    source: size.source,
    title: `RAIMON RISING · ${size.count}`,
    category: `SOBRE NORMAL · ${size.count} JUGADORES`,
    description: `Un sobre de ${size.count} jugadores con las probabilidades equilibradas de Raimon Rising.`,
    productLabel: `RAIMON · ${size.count}`,
    playersCount: size.count,
  });
}

function assertPackOdds() {
  for (const offer of packOffers) {
    const oddsByTier = cardHierarchy.map(({ code }) => offer.tierOdds[code]);
    const total = oddsByTier.reduce(
      (total, odds) => total + odds,
      0,
    );
    const followsHierarchy = oddsByTier.every(
      (odds, index) =>
        Number.isFinite(odds) &&
        odds > 0 &&
        (index === 0 || odds < oddsByTier[index - 1]),
    );
    if (Math.abs(total - 100) > 0.001 || !followsHierarchy) {
      throw new Error(
        `Las probabilidades del sobre ${offer.title} deben sumar 100 % y respetar la jerarquía.`,
      );
    }
  }
}

assertPackOdds();

function formatOdds(odds: number): string {
  return `${odds.toLocaleString("es-ES", { maximumFractionDigits: 2 })} %`;
}

function formatCountdown(readyAt: number, now: number): string {
  const totalSeconds = Math.max(0, Math.ceil((readyAt - now) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function getOfferPlayersCount(offer: PackOffer): number {
  return offer.playersCount ?? playersPerPack;
}

function getPackPrice(
  offer: PackOffer,
  cards: CatalogCard[],
  marketActivity: LocalGameProgress["marketActivity"],
): number {
  if (
    offer.source === "welcome" ||
    offer.source === "daily" ||
    offer.source === "sbc-reward" ||
    offer.source === "scouting-reward"
  ) {
    return 0;
  }

  const variantsByTier = new Map<CardHierarchyCode, CatalogCard[]>();
  for (const card of cards) {
    for (const editionCode of [null, ...card.editionCodes]) {
      const variant = createCardVariant(card, editionCode);
      const tier = getCardHierarchyTier(
        variant.rarityCode,
        variant.specialEditionCode,
      ).code;
      const variants = variantsByTier.get(tier) ?? [];
      variants.push(variant);
      variantsByTier.set(tier, variants);
    }
  }

  let totalWeight = 0;
  let weightedCardValue = 0;
  for (const { code } of cardHierarchy) {
    const variants = variantsByTier.get(code);
    const weight = offer.tierOdds[code];
    if (!variants?.length || weight <= 0) continue;

    totalWeight += weight;
    weightedCardValue +=
      weight *
      (variants.reduce(
        (sum, card) => sum + getCardMarketPrice(card, marketActivity),
        0,
      ) /
        variants.length);
  }

  if (totalWeight === 0) return 0;
  const expectedPackValue =
    (weightedCardValue / totalWeight) * getOfferPlayersCount(offer);
  return Math.max(100, Math.ceil((expectedPackValue * 0.85) / 100) * 100);
}

function getPackOpeningState(
  offer: PackOffer,
  cards: CatalogCard[],
): PackOpeningState {
  const firstCard = cards[0];
  if (!firstCard) {
    throw new Error("No hay cartas para mostrar en este sobre.");
  }

  const bestCard = cards.slice(1).reduce((best, candidate) => {
    return getCardHierarchyRank(
      candidate.rarityCode,
      candidate.specialEditionCode,
    ) > getCardHierarchyRank(best.rarityCode, best.specialEditionCode)
      ? candidate
      : best;
  }, firstCard);

  return {
    source: offer.source,
    productLabel: offer.productLabel,
    cards: [bestCard, ...cards.filter((card) => card.key !== bestCard.key)],
    bestCard,
    animationRarity: getRarityDetails(bestCard.rarityCode).className,
    tier: bestCard.specialEditionCode
      ? "special"
      : getRarityDetails(bestCard.rarityCode).className,
  };
}

function PackArtwork({
  source,
  label,
  playersCount = playersPerPack,
}: {
  source: PackSource;
  label: string;
  playersCount?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pack-product pack-product-${source}`}
    >
      <span className="pack-product-crimp pack-product-crimp-top" />
      <span className="pack-product-tear-edge" />
      <span className="pack-product-upper">
        <span className="pack-product-brand">ULTIMATE COLLECTION</span>
        <Image
          alt=""
          className="pack-product-logo"
          height={235}
          src="/inazuma-eleven-logo.webp"
          width={574}
        />
      </span>
      <span className="pack-product-lower">
        <span className="pack-product-label">{label}</span>
        <span className="pack-product-contents">
          {playersCount} {playersCount === 1 ? "CARTA" : "CARTAS"}
        </span>
      </span>
      <span className="pack-product-crimp pack-product-crimp-bottom" />
    </div>
  );
}

function PackResultCard({
  card,
  featured = false,
}: {
  card: CatalogCard;
  featured?: boolean;
}) {
  return (
    <div className={`pack-reveal-card${featured ? " is-featured" : ""}`}>
      <CollectibleCard card={card} compact owned />
    </div>
  );
}

function chooseWeighted<T>(
  options: { value: T; weight: number }[],
): T {
  const eligible = options.filter(
    ({ weight }) => Number.isFinite(weight) && weight > 0,
  );
  const total = eligible.reduce((sum, option) => sum + option.weight, 0);
  if (total <= 0) {
    throw new Error("No hay resultados disponibles para estas probabilidades.");
  }

  let threshold = Math.random() * total;
  for (const option of eligible) {
    threshold -= option.weight;
    if (threshold < 0) return option.value;
  }
  throw new Error("No se pudo seleccionar un resultado del sobre.");
}

function isRarePlus(card: CatalogCard): boolean {
  return (
    getCardHierarchyRank(card.rarityCode, card.specialEditionCode) >=
    getCardHierarchyRank("R", null)
  );
}

function drawRandomCards(
  cards: CatalogCard[],
  count: number,
  offer: PackOffer,
  guaranteedRareCardCount = 0,
): CatalogCard[] {
  const remaining = cards
    .map((card) => ({
      card,
      editions: [null, ...card.editionCodes],
    }));
  const drawnCards: CatalogCard[] = [];

  while (drawnCards.length < count && remaining.length > 0) {
    const availableVariants = remaining.flatMap((entry) =>
      entry.editions.map((editionCode) => ({
        entry,
        editionCode,
        tier: getCardHierarchyTier(
          entry.card.rarityCode,
          editionCode,
        ).code,
      })),
    );
    const requiresRarePlus = drawnCards.length < guaranteedRareCardCount;
    const eligibleVariants = requiresRarePlus
      ? availableVariants.filter((variant) =>
          isRarePlus(
            createCardVariant(variant.entry.card, variant.editionCode),
          ),
        )
      : availableVariants;
    if (eligibleVariants.length === 0) {
      throw new Error(
        "No hay suficientes cartas RARAS o superiores para garantizar este sobre.",
      );
    }
    const tier = chooseWeighted(
      cardHierarchy
        .map(({ code }) => ({
          value: code,
          weight: offer.tierOdds[code],
        }))
        .filter(
          ({ value, weight }) =>
            weight > 0 &&
            eligibleVariants.some((variant) => variant.tier === value),
        ),
    );
    const variantsAtTier = eligibleVariants.filter(
      (variant) => variant.tier === tier,
    );
    const selected =
      variantsAtTier[Math.floor(Math.random() * variantsAtTier.length)];
    if (!selected) {
      throw new Error("No hay jugadores disponibles para el resultado del sobre.");
    }

    drawnCards.push(
      createCardVariant(selected.entry.card, selected.editionCode),
    );
    remaining.splice(remaining.indexOf(selected.entry), 1);
  }

  return drawnCards;
}

export function PackHub({ initialCards, catalogError }: PackHubProps) {
  const router = useRouter();
  const [profileHandle, setProfileHandle] = useState("");
  const [progress, setProgress] = useState<LocalGameProgress | null>(null);
  const [pendingPackOffer, setPendingPackOffer] = useState<PackOffer | null>(
    null,
  );
  const [choiceSelection, setChoiceSelection] =
    useState<ChoiceSelectionState | null>(null);
  const [openingPack, setOpeningPack] = useState<PackOpeningState | null>(null);
  const [openingPhase, setOpeningPhase] =
    useState<PackOpeningPhase>("sealed");
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState(false);
  const [actionError, setActionError] = useState("");
  const [signOutError, setSignOutError] = useState("");
  const [now, setNow] = useState(0);

  const cardsByKey = useMemo(() => {
    const cards = new Map<string, CatalogCard>();
    for (const card of initialCards) {
      for (const editionCode of [null, ...card.editionCodes]) {
        const variant = createCardVariant(card, editionCode);
        cards.set(variant.key, variant);
      }
    }
    return cards;
  }, [initialCards]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const profile = getActiveLocalProfile();
        if (!profile) {
          router.replace("/");
          return;
        }
        setProfileHandle(profile.handle);
        const savedKeys = getOwnedCardKeys();
        const migratedKeys = migrateOwnedCardKeys(initialCards, savedKeys);
        if (
          savedKeys.length !== migratedKeys.length ||
          savedKeys.some((key, index) => key !== migratedKeys[index])
        ) {
          replaceOwnedCardKeys(migratedKeys);
        }
        const localProgress = getLocalGameProgress();
        setProgress(localProgress);
        if (localProgress.pendingChoicePack) {
          const offer = packOffers.find(({ isChoicePack }) => isChoicePack);
          const candidateCards =
            localProgress.pendingChoicePack.candidateKeys.flatMap((key) => {
              const card = cardsByKey.get(key);
              return card ? [card] : [];
            });
          const selectedCards =
            localProgress.pendingChoicePack.selectedKeys.flatMap((key) => {
              const card = cardsByKey.get(key);
              return card ? [card] : [];
            });
          if (
            !offer ||
            candidateCards.length !== 15 ||
            selectedCards.length !==
              localProgress.pendingChoicePack.selectedKeys.length
          ) {
            throw new Error(
              "No se pudo restaurar tu sobre de elección. Contacta con soporte para recuperar el saldo.",
            );
          }
          setChoiceSelection({
            offer,
            rounds: Array.from({ length: 5 }, (_, round) =>
              candidateCards.slice(round * 3, round * 3 + 3),
            ),
            selected: selectedCards,
            roundIndex: selectedCards.length,
            packPrice: localProgress.pendingChoicePack.price,
          });
        }
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : "No se pudo leer el guardado local.",
        );
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [cardsByKey, initialCards, router]);

  useEffect(() => {
    if (!openingPack) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const mobile = window.matchMedia("(max-width: 640px)").matches;
    const durationScale = reducedMotion ? 0.3 : 1;
    const steps: { phase: PackOpeningPhase; delay: number }[] = mobile
      ? [
          { phase: "burst", delay: 40 },
          { phase: "spin", delay: 100 },
          { phase: "settled", delay: 240 },
        ]
      : [
          { phase: "burst", delay: 350 },
          { phase: "spin", delay: 450 },
          { phase: "settled", delay: 5000 },
        ];
    const timers: number[] = [];
    let elapsed = 0;

    for (const step of steps) {
      elapsed += Math.round(step.delay * durationScale);
      timers.push(
        window.setTimeout(() => {
          setOpeningPhase(step.phase);
        }, elapsed),
      );
    }

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [openingPack]);

  useEffect(() => {
    const updateTime = () => setNow(Date.now());
    updateTime();
    const timer = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const currentTime = now;
  const catalogUnavailable = Boolean(catalogError) && initialCards.length === 0;
  const packPriceBySource = useMemo(() => {
    const marketActivity = progress?.marketActivity ?? {};
    return new Map(
      packOffers.map((offer) => [
        offer.source,
        getPackPrice(offer, initialCards, marketActivity),
      ]),
    );
  }, [initialCards, progress?.marketActivity]);
  const sortedPackOffers = useMemo(
    () =>
      [...packOffers].sort(
        (first, second) =>
          (packPriceBySource.get(first.source) ?? 0) -
            (packPriceBySource.get(second.source) ?? 0) ||
          packOffers.indexOf(first) - packOffers.indexOf(second),
      ),
    [packPriceBySource],
  );

  function refreshProgress() {
    setProgress(getLocalGameProgress());
  }

  function selectPack(offer: PackOffer) {
    setActionError("");
    setChoiceSelection(null);
    setPendingPackOffer(offer);
  }

  function advancePackOpening() {
    if (openingPhase === "settled") {
      setOpeningPhase("results");
    } else if (openingPhase === "results") {
      setOpeningPack(null);
    }
  }

  function openPack(offer: PackOffer) {
    setPendingAction(true);
    setActionError("");
    try {
      const localProgress = getLocalGameProgress();
      const packPrice = getPackPrice(
        offer,
        initialCards,
        localProgress.marketActivity,
      );
      const rareGuaranteeReady =
        localProgress.packsSinceRare >= rareGuaranteeInterval - 1;
      if (offer.isChoicePack) {
        const candidates = drawRandomCards(
          initialCards,
          getOfferPlayersCount(offer) * 3,
          offer,
          rareGuaranteeReady ? 3 : 0,
        );
        if (candidates.length !== 15) {
          throw new Error(
            "No hay suficientes jugadores distintos para el sobre de elección.",
          );
        }
        beginPlayerChoicePack(
          candidates.map((card) => card.key),
          packPrice,
          candidates.filter(isRarePlus).map((card) => card.key),
        );
        setPendingPackOffer(null);
        setChoiceSelection({
          offer,
          rounds: Array.from({ length: 5 }, (_, round) =>
            candidates.slice(round * 3, round * 3 + 3),
          ),
          selected: [],
          roundIndex: 0,
          packPrice,
        });
        refreshProgress();
        return;
      }

      const drawnCards = drawRandomCards(
        initialCards,
        getOfferPlayersCount(offer),
        offer,
        rareGuaranteeReady ? 1 : 0,
      );
      if (drawnCards.length !== getOfferPlayersCount(offer)) {
        throw new Error(
          "No hay suficientes jugadores distintos para este sobre.",
        );
      }
      const packOpening = getPackOpeningState(offer, drawnCards);

      openPlayerPack(
        drawnCards,
        offer.source,
        packPrice,
      );
      setOpeningPhase("sealed");
      setPendingPackOffer(null);
      setOpeningPack(packOpening);
      refreshProgress();
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "No se pudo abrir el sobre.",
      );
    } finally {
      setPendingAction(false);
    }

  }

  function chooseChoiceCard(card: CatalogCard) {
    if (!choiceSelection || pendingAction) return;
    setPendingAction(true);
    setActionError("");
    try {
      const selectedKeys = choosePlayerChoiceCard(card.key);
      const selected = [...choiceSelection.selected, card];
      if (selectedKeys) {
        setChoiceSelection(null);
        setOpeningPhase("sealed");
        setOpeningPack(getPackOpeningState(choiceSelection.offer, selected));
      } else {
        setChoiceSelection({
          ...choiceSelection,
          selected,
          roundIndex: selected.length,
        });
      }
      refreshProgress();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar tu elección.",
      );
    } finally {
      setPendingAction(false);
    }
  }

  function claimMission(missionId: DailyMissionId) {
    setPendingAction(true);
    setActionError("");
    try {
      claimDailyMission(missionId);
      refreshProgress();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo reclamar la recompensa.",
      );
    } finally {
      setPendingAction(false);
    }
  }

  function claimWeeklyMission(missionId: WeeklyMissionId) {
    setPendingAction(true);
    setActionError("");
    try {
      claimWeeklyMissionReward(missionId);
      refreshProgress();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo reclamar la recompensa semanal.",
      );
    } finally {
      setPendingAction(false);
    }
  }

  function signOut() {
    setActionError("");
    setSignOutError("");
    try {
      signOutLocalProfile();
      router.replace("/");
    } catch (error) {
      setSignOutError(
        error instanceof Error
          ? error.message
          : "No se pudo cerrar el perfil local.",
      );
    }
  }

  if (loading) {
    return (
      <main className="collector-loading" role="status">
        <Image
          alt=""
          aria-hidden="true"
          className="pixel-loading-logo"
          height={235}
          src="/inazuma-eleven-logo.webp"
          width={574}
        />
        <p>PREPARANDO TUS SOBRES...</p>
      </main>
    );
  }

  if (!progress) {
    return (
      <main className="collector-app">
        <div className="collector-content">
          <p className="collector-notice is-error" role="alert">
            {actionError || "No se pudo cargar el progreso local."}
          </p>
          <Link className="pixel-button pixel-button-primary" href="/">
            VOLVER AL INICIO
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="collector-app">
      <header className="collector-topbar">
        <Link
          aria-label="Inazuma Eleven, inicio"
          className="collector-brand"
          href="/collection"
        >
          <Image
            alt=""
            className="collector-brand-logo"
            height={235}
            src="/inazuma-eleven-logo.webp"
            width={574}
          />
          <span className="collector-brand-tagline">
            <small>ULTIMATE COLLECTION</small>
          </span>
        </Link>
        <div className="collector-account">
          <span title={profileHandle}>{profileHandle}</span>
          <button onClick={signOut} type="button">
            SALIR
          </button>
        </div>
      </header>

      <div className="collector-content">
        <h1 className="visually-hidden">Tienda de sobres</h1>
        {actionError && (
          <p className="collector-notice is-error" role="alert">
            {actionError}
          </p>
        )}
        {signOutError && (
          <p className="collector-notice is-error" role="alert">
            {signOutError}
          </p>
        )}
        {catalogError && (
          <p className="collector-notice is-error" role="status">
            No se pudo cargar el catálogo de jugadores: {catalogError}
          </p>
        )}

        <div className="pack-wallet-row">
          <div
            aria-label={`${progress.coins} monedas`}
            className="collector-wallet-inline"
          >
            <strong>◈ {progress.coins.toLocaleString("es-ES")}</strong>
            <span>MONEDAS</span>
          </div>
          <div
            aria-label={`${progress.scoutingPoints} puntos de exploración`}
            className="collector-wallet-inline scouting-wallet"
          >
            <strong>✦ {progress.scoutingPoints.toLocaleString("es-ES")}</strong>
            <span>PUNTOS DE EXPLORACIÓN</span>
          </div>
        </div>
        <section
          aria-label="Progreso de garantía de rareza"
          className="scouting-progress"
        >
          <div className="scouting-progress-copy">
            <strong>
              {progress.packsSinceRare >= rareGuaranteeInterval - 1
                ? "PRÓXIMO SOBRE: RARA+ GARANTIZADA"
                : `${progress.packsSinceRare}/${rareGuaranteeInterval - 1} SOBRES SIN RARA+`}
            </strong>
            <span>
              Cada {rareGuaranteeInterval} sobres, una carta RARA o superior.
            </span>
          </div>
          <div
            aria-valuemax={rareGuaranteeInterval - 1}
            aria-valuemin={0}
            aria-valuenow={Math.min(
              progress.packsSinceRare,
              rareGuaranteeInterval - 1,
            )}
            className="scouting-progress-track"
            role="progressbar"
          >
            <span
              style={{
                width: `${Math.min(
                  100,
                  (progress.packsSinceRare / (rareGuaranteeInterval - 1)) *
                    100,
                )}%`,
              }}
            />
          </div>
        </section>

        <section className="pack-offers" aria-label="Sobres disponibles">
          {sortedPackOffers.map((offer) => {
            const price = packPriceBySource.get(offer.source) ?? 0;
            const freePack =
              offer.source === "welcome" ||
              offer.source === "daily" ||
              offer.source === "sbc-reward" ||
              offer.source === "scouting-reward";
            const available =
              offer.source === "welcome"
                ? progress.firstKickAvailable
                : offer.source === "daily"
                  ? progress.dailyTrainingReadyAt === null ||
                    progress.dailyTrainingReadyAt <= currentTime
                  : offer.source === "sbc-reward"
                    ? progress.sbcPackCredits > 0
                    : offer.source === "scouting-reward"
                      ? progress.scoutingPoints >= scoutingPointsPerPack
                    : progress.coins >= price;
            const disabled =
              !available ||
              initialCards.length === 0 ||
              pendingAction ||
              pendingPackOffer !== null ||
              choiceSelection !== null ||
              openingPack !== null;
            const buttonLabel =
              offer.source === "welcome" && !available
                ? "VUELVE MAÑANA"
                : offer.source === "daily" && !available
                  ? progress.dailyTrainingReadyAt === null
                    ? "RECLAMAR"
                    : `VUELVE EN ${formatCountdown(progress.dailyTrainingReadyAt, currentTime)}`
                  : offer.source === "sbc-reward" && !available
                    ? "SIN RECOMPENSAS"
                  : offer.source === "scouting-reward" && !available
                    ? `FALTAN ${(
                        scoutingPointsPerPack - progress.scoutingPoints
                      ).toLocaleString("es-ES")} PTOS`
                  : catalogUnavailable
                    ? "CATÁLOGO NO DISPONIBLE"
                  : initialCards.length === 0
                    ? "SIN CARTAS"
                    : pendingPackOffer?.source === offer.source
                      ? "SOBRE PREPARADO"
                      : freePack
                        ? offer.buttonLabel
                        : `COMPRAR · ${price.toLocaleString("es-ES")} MONEDAS`;

            return (
              <article
                className={`pack-offer pack-offer-${offer.source}`}
                key={offer.source}
              >
                <div className="pack-offer-art-stage">
                  <PackArtwork
                    label={offer.productLabel}
                    playersCount={getOfferPlayersCount(offer)}
                    source={offer.source}
                  />
                </div>
                <div className="pack-offer-copy">
                  <span className="pack-offer-label">{offer.category}</span>
                  <h2>{offer.title}</h2>
                  <p>{offer.description}</p>
                  <div className="pack-offer-meta">
                    <span className="pack-offer-contents">
                      {offer.isChoicePack
                        ? "ELIGE 5 DE 15 JUGADORES"
                        : `${getOfferPlayersCount(offer)} JUGADORES`}
                    </span>
                    <strong className="pack-offer-price">
                      {freePack
                        ? offer.source === "sbc-reward"
                          ? `${progress.sbcPackCredits} DISPONIBLES`
                          : offer.source === "scouting-reward"
                            ? `${scoutingPointsPerPack} PTOS`
                            : "GRATIS"
                        : initialCards.length === 0
                          ? "NO DISPONIBLE"
                          : `${price.toLocaleString("es-ES")} MONEDAS`}
                    </strong>
                  </div>
                  <button
                    className="pixel-button pixel-button-primary"
                    disabled={disabled}
                    onClick={() => selectPack(offer)}
                    type="button"
                  >
                    {pendingAction
                      ? "PREPARANDO..."
                      : openingPack
                        ? "REVELANDO..."
                        : buttonLabel}
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        <section
          className="daily-missions"
          aria-labelledby="daily-missions-title"
        >
          <div className="card-grid-heading">
            <h2 id="daily-missions-title">MISIONES DIARIAS</h2>
            <span>MONEDAS + PUNTOS DE EXPLORACIÓN</span>
          </div>
          <div className="daily-mission-list">
            {progress.dailyMissions.map((mission) => {
              const complete = mission.progress >= mission.goal;
              return (
                <article className="daily-mission" key={mission.id}>
                  <div className="daily-mission-copy">
                    <h3>{mission.title}</h3>
                    <p>
                      {Math.min(mission.progress, mission.goal)} / {mission.goal}
                    </p>
                    <div
                      aria-label={`${Math.min(mission.progress, mission.goal)} de ${mission.goal}`}
                      className="daily-mission-progress"
                      role="progressbar"
                      aria-valuemax={mission.goal}
                      aria-valuemin={0}
                      aria-valuenow={Math.min(mission.progress, mission.goal)}
                    >
                      <span
                        style={{
                          width: `${Math.min(
                            100,
                            (mission.progress / mission.goal) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                  <button
                    className="daily-mission-claim"
                    disabled={!complete || mission.claimed || pendingAction}
                    onClick={() => claimMission(mission.id)}
                    type="button"
                  >
                    {mission.claimed
                      ? "RECLAMADA"
                      : `+${mission.reward} MONEDAS · +${mission.rewardScoutPoints} PTOS`}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        <section className="daily-missions" aria-labelledby="weekly-missions-title">
          <div className="card-grid-heading">
            <h2 id="weekly-missions-title">MISIONES SEMANALES</h2>
            <span>RECOMPENSAS MAYORES</span>
          </div>
          <div className="daily-mission-list">
            {progress.weeklyMissions.map((mission) => {
              const complete = mission.progress >= mission.goal;
              return (
                <article className="daily-mission" key={mission.id}>
                  <div className="daily-mission-copy">
                    <h3>{mission.title}</h3>
                    <p>
                      {Math.min(mission.progress, mission.goal)} / {mission.goal}
                    </p>
                    <div
                      aria-label={`${Math.min(mission.progress, mission.goal)} de ${mission.goal}`}
                      className="daily-mission-progress"
                      role="progressbar"
                      aria-valuemax={mission.goal}
                      aria-valuemin={0}
                      aria-valuenow={Math.min(mission.progress, mission.goal)}
                    >
                      <span
                        style={{
                          width: `${Math.min(
                            100,
                            (mission.progress / mission.goal) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                  <button
                    className="daily-mission-claim"
                    disabled={!complete || mission.claimed || pendingAction}
                    onClick={() => claimWeeklyMission(mission.id)}
                    type="button"
                  >
                    {mission.claimed
                      ? "RECLAMADA"
                      : `+${mission.reward} MONEDAS · +${mission.rewardScoutPoints} PTOS`}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        <footer className="collector-source">
          TU PROGRESO SE GUARDA LOCALMENTE EN ESTE NAVEGADOR ·{" "}
          <Link href="/cards">CONSULTA EL ARCHIVO DE JUGADORES</Link>
        </footer>
      </div>

      {pendingPackOffer && !openingPack && (
        <div
          aria-label={`Sobre ${pendingPackOffer.title} listo para abrir`}
          aria-modal="true"
          className="pack-opening-overlay pack-preview-overlay"
          role="dialog"
        >
          <div className="pack-preview-stage">
            <p className="pack-opening-kicker">SOBRE PREPARADO</p>
            <button
              aria-label={`Abrir sobre ${pendingPackOffer.title}`}
              className="pack-preview-envelope"
              disabled={pendingAction}
              onClick={() => openPack(pendingPackOffer)}
              type="button"
            >
              <PackArtwork
                label={pendingPackOffer.productLabel}
                playersCount={getOfferPlayersCount(pendingPackOffer)}
                source={pendingPackOffer.source}
              />
              <strong>TOCA EL SOBRE PARA ABRIR</strong>
            </button>
            <p className="pack-preview-cost">
              {pendingPackOffer.source === "welcome"
                ? "FIRST KICK · DISPONIBLE UNA VEZ AL DÍA"
                : pendingPackOffer.source === "daily"
                  ? "DAILY TRAINING · DISPONIBLE CADA 2 HORAS"
                  : pendingPackOffer.source === "sbc-reward"
                    ? "RECOMPENSA SBC · NO SE DESCONTARÁN MONEDAS"
                    : `SE COBRARÁN ${(
                        packPriceBySource.get(pendingPackOffer.source) ?? 0
                      ).toLocaleString("es-ES")} MONEDAS AL ABRIR`}
            </p>
            <details className="pack-odds pack-preview-odds" open>
              <summary>PROBABILIDADES DEL SOBRE</summary>
              <div className="pack-odds-content">
                <div className="pack-odds-group">
                  <h3>NIVEL DE CARTA</h3>
                  {cardHierarchy.map(({ kind, code }) => (
                    <div
                      className="pack-odds-row"
                      key={`${kind}-${code}`}
                    >
                      <span>
                        {kind === "rarity"
                          ? getRarityDetails(code).label
                          : getEditionDetails(code)?.label}
                      </span>
                      <strong>
                        {formatOdds(pendingPackOffer.tierOdds[code])}
                      </strong>
                    </div>
                  ))}
                </div>
                <p className="pack-odds-note">
                  Probabilidades por carta. Los resultados se ajustan a los
                  niveles disponibles en tu colección.
                </p>
              </div>
            </details>
            {actionError && (
              <p className="collector-notice is-error" role="alert">
                {actionError}
              </p>
            )}
          </div>
        </div>
      )}

      {choiceSelection && !openingPack && (
        <div
          aria-label={`Elección de jugadores, ronda ${choiceSelection.roundIndex + 1} de 5`}
          aria-modal="true"
          className="choice-pack-overlay"
          role="dialog"
        >
          <div className="choice-pack-modal">
            <p className="pack-opening-kicker">SOBRE DE ELECCIÓN</p>
            <h2>ELIGE 1 JUGADOR · {choiceSelection.roundIndex + 1}/5</h2>
            <p>
              Toca una de las tres cartas. La elección se guarda y puedes
              continuar más tarde desde esta página.
            </p>
            <div className="choice-pack-cards">
              {choiceSelection.rounds[choiceSelection.roundIndex]?.map(
                (card) => (
                  <CollectibleCard
                    card={card}
                    compact
                    key={card.key}
                    onSelect={chooseChoiceCard}
                    owned={false}
                    preview
                  />
                ),
              )}
            </div>
            <p className="choice-pack-progress">
              {choiceSelection.selected.length} DE 5 CARTAS ELEGIDAS ·{" "}
              {choiceSelection.packPrice.toLocaleString("es-ES")} MONEDAS
            </p>
            {actionError && (
              <p className="collector-notice is-error" role="alert">
                {actionError}
              </p>
            )}
          </div>
        </div>
      )}

      {openingPack && (
        <div
          aria-label="Abriendo sobre"
          aria-modal="true"
          className="pack-opening-overlay"
          data-phase={openingPhase}
          data-rarity={openingPack.animationRarity}
          data-tier={openingPack.tier}
          data-edition={openingPack.bestCard.specialEditionCode ?? undefined}
          onClick={advancePackOpening}
          role="dialog"
        >
          <div
            aria-label={
              openingPhase === "settled" ? "Carta destacada" : undefined
            }
            aria-labelledby={
              openingPhase !== "settled" ? "pack-opening-title" : undefined
            }
            className="pack-opening-stage"
            data-phase={openingPhase}
            data-rarity={openingPack.animationRarity}
            data-tier={openingPack.tier}
            data-edition={openingPack.bestCard.specialEditionCode ?? undefined}
            onClick={
              openingPhase === "settled" || openingPhase === "results"
                ? undefined
                : (event) => event.stopPropagation()
            }
          >
            <div className="pack-opening-burst" aria-hidden="true" />
            {openingPhase !== "settled" && (
              <p
                aria-live="polite"
                className="pack-opening-kicker"
                id="pack-opening-title"
              >
                {openingPhase === "sealed"
                  ? "PREPARANDO SOBRE"
                  : openingPhase === "burst"
                    ? "¡SOBRE ROTO!"
                    : openingPhase === "spin"
                      ? "REVELANDO FICHAJE"
                      : "CONTENIDO DEL SOBRE"}
              </p>
            )}
            {(openingPhase === "sealed" || openingPhase === "burst") && (
              <div className="pack-opening-product">
                <PackArtwork
                  label={openingPack.productLabel}
                  playersCount={openingPack.cards.length}
                  source={openingPack.source}
                />
              </div>
            )}
            {(openingPhase === "spin" ||
              openingPhase === "settled" ||
              openingPhase === "results") && (
              <div className="pack-opening-featured-card">
                <CollectibleCard
                  card={openingPack.bestCard}
                  compact
                  featured
                  owned
                />
              </div>
            )}
            {(openingPhase === "settled" || openingPhase === "results") && (
              <>
                {openingPhase === "results" && (
                  <div
                    aria-label="Otras cartas del sobre"
                    className="pack-opening-result-cards"
                  >
                    {openingPack.cards.slice(1).map((card) => (
                      <PackResultCard card={card} key={card.key} />
                    ))}
                  </div>
                )}
                <p className="pack-opening-continue-hint">
                  {openingPhase === "settled"
                    ? "TOCA PARA VER EL RESTO DEL SOBRE"
                    : "TOCA PARA VOLVER A LA TIENDA"}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      <nav
        className="collector-bottom-nav has-session"
        aria-label="Navegación principal"
      >
        <Link href="/collection">
          <CollectorNavIcon name="team" />
          <small>MI EQUIPO</small>
        </Link>
        <Link href="/cards">
          <CollectorNavIcon name="explore" />
          <small>EXPLORAR</small>
        </Link>
        <Link aria-current="page" className="is-active" href="/packs">
          <CollectorNavIcon name="packs" />
          <small>SOBRES</small>
        </Link>
        <Link href="/sbc">
          <CollectorNavIcon name="sbc" />
          <small>SBC</small>
        </Link>
      </nav>
    </main>
  );
}
