import type { CatalogCard } from "@/lib/card-catalog";
import { getCardHierarchyRank } from "@/lib/card-rarity";

export type SbcChallengeId =
  | "starter-exchange"
  | "team-link"
  | "rare-squad"
  | "elite-squad";

export type SbcChallenge = {
  id: SbcChallengeId;
  title: string;
  description: string;
  requirement: string;
  rewardCoins: number;
  rewardScoutPoints: number;
};

export const sbcChallenges: SbcChallenge[] = [
  {
    id: "starter-exchange",
    title: "INTERCAMBIO DE INICIO",
    description: "Entrega cinco cartas para recibir un sobre SBC.",
    requirement: "5 cartas cualesquiera",
    rewardCoins: 300,
    rewardScoutPoints: 25,
  },
  {
    id: "team-link",
    title: "CONEXIÓN DE EQUIPO",
    description: "Construye una plantilla con buena química de equipo.",
    requirement: "Al menos 3 cartas del mismo equipo",
    rewardCoins: 500,
    rewardScoutPoints: 25,
  },
  {
    id: "rare-squad",
    title: "SALTO DE RAREZA",
    description: "Incluye una carta poco común en el intercambio.",
    requirement: "Al menos 1 carta RARA o superior",
    rewardCoins: 750,
    rewardScoutPoints: 25,
  },
  {
    id: "elite-squad",
    title: "PLANTILLA ÉLITE",
    description: "Demuestra la calidad de tu equipo.",
    requirement: "Al menos 1 carta ÉPICA o superior",
    rewardCoins: 1200,
    rewardScoutPoints: 25,
  },
];

export function isSbcEligible(
  challengeId: SbcChallengeId,
  cards: CatalogCard[],
): boolean {
  if (
    cards.length !== 5 ||
    cards.some(
      (card) => card.type !== "player" || !card.key.startsWith("player:"),
    )
  ) {
    return false;
  }

  if (challengeId === "starter-exchange") return true;

  if (challengeId === "team-link") {
    const teamCounts = new Map<string, number>();
    for (const card of cards) {
      const team = card.teamName?.trim().toLocaleLowerCase();
      if (team) teamCounts.set(team, (teamCounts.get(team) ?? 0) + 1);
    }
    return [...teamCounts.values()].some((count) => count >= 3);
  }

  const minimumRank = getCardHierarchyRank(
    challengeId === "rare-squad" ? "R" : "SR",
    null,
  );
  return cards.some(
    (card) =>
      getCardHierarchyRank(card.rarityCode, card.specialEditionCode) >=
      minimumRank,
  );
}
