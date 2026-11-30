"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { getEditionDetails, getRarityDetails } from "@/lib/card-rarity";
import type { CatalogCard } from "@/lib/card-catalog";

type CollectibleCardProps = {
  card: CatalogCard;
  owned: boolean;
  quantity?: number;
  featured?: boolean;
  compact?: boolean;
  preview?: boolean;
  onSelect?: (card: CatalogCard) => void;
};

type CardArtResponse = {
  imageUrl?: string | null;
  error?: string;
};

const ageGroupLabels: Record<string, string> = {
  Adult: "Adulto",
  Child: "Infantil",
  College: "Universidad",
  Elder: "Anciano",
  Elementary: "Primaria",
  Exobeing: "Ser extraterrestre",
  "High School": "Bachillerato",
  "Middle School": "Secundaria",
};

const positionLabels: Record<string, string> = {
  DF: "Defensa",
  FW: "Delantero",
  GK: "Portero",
  MF: "Centrocampista",
};

const elementLabels: Record<string, string> = {
  Fire: "Fuego",
  Forest: "Bosque",
  Mountain: "Montaña",
  Wind: "Viento",
};

export function getCardPositionLabel(detail: string | null): string {
  return (detail && positionLabels[detail]) || "Sin posición";
}

export function getCardElementLabel(element: string | null): string {
  return (element && elementLabels[element]) || "Sin elemento";
}

function localizeCourse(course: string): string {
  const grade = /^Grade (\d+)$/i.exec(course);
  if (grade) return `${grade[1]}.º curso`;
  return course === "-" ? "" : "Curso no especificado";
}

export function CollectibleCard({
  card,
  owned,
  quantity = 0,
  featured = false,
  compact = false,
  preview = false,
  onSelect,
}: CollectibleCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const [imageUrl, setImageUrl] = useState(card.imageUrl);
  const [artError, setArtError] = useState("");
  const [fallbackSearch, setFallbackSearch] = useState(false);
  const [artLookupFailed, setArtLookupFailed] = useState(false);
  const [teamLogoFailed, setTeamLogoFailed] = useState(false);
  const artLookupStarted = useRef(false);
  const rarity = getRarityDetails(card.rarityCode);
  const specialEdition = getEditionDetails(card.specialEditionCode);
  const ageGroup = ageGroupLabels[card.ageGroup] ?? "Etapa no especificada";
  const course = localizeCourse(card.course);
  const academicDescription = [ageGroup, course]
    .filter(Boolean)
    .join(", ");
  const position = getCardPositionLabel(card.detail);
  const element = getCardElementLabel(card.element);
  const editionDescription = specialEdition
    ? `${specialEdition.label}, `
    : card.edition
      ? `${card.edition}, `
      : "";
  const teamMark = (card.teamName ?? "?")
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase() || "?";
  const teamLogoUrl =
    card.teamLogoUrl && !teamLogoFailed ? card.teamLogoUrl : null;
  const visuallyOwned = owned || preview;

  function handleCardKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!onSelect || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    onSelect(card);
  }

  useEffect(() => {
    if (imageUrl || artLookupFailed || artLookupStarted.current) return;

    const element = cardRef.current;
    if (!element) return;

    const controller = new AbortController();
    let started = false;

    async function loadArtwork() {
      if (started) return;
      started = true;
      artLookupStarted.current = true;

      try {
        const artQuery = new URLSearchParams({ name: card.name });
        if (card.versionId !== undefined && !fallbackSearch) {
          artQuery.set("id", String(card.versionId));
        }
        const response = await fetch(`/api/card-art?${artQuery.toString()}`, {
          signal: controller.signal,
        });
        const result: CardArtResponse = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "La API no pudo cargar el retrato.");
        }
        if (result.imageUrl) {
          setArtError("");
          setImageUrl(result.imageUrl);
        } else {
          setArtError("La API no tiene un retrato disponible para esta carta.");
          setArtLookupFailed(true);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setArtError(
          error instanceof Error ? error.message : "No se pudo cargar el retrato.",
        );
        setArtLookupFailed(true);
      }
    }

    if (!("IntersectionObserver" in window)) {
      void loadArtwork();
      return () => controller.abort();
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadArtwork();
          observer.disconnect();
        }
      },
      { rootMargin: "280px" },
    );
    observer.observe(element);

    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [
    artLookupFailed,
    card.name,
    card.versionId,
    fallbackSearch,
    imageUrl,
  ]);

  return (
    <article
      aria-label={`${card.name}, ${academicDescription}, ${editionDescription}${specialEdition ? "" : `${rarity.label}, `}${owned ? "en tu colección" : preview ? "disponible para elegir" : "aún no obtenida"}${quantity > 1 ? `, ${quantity} copias` : ""}`}
      className={[
        "game-card",
        specialEdition ? "" : `rarity-${rarity.className}`,
        specialEdition ? `edition-${specialEdition.className}` : "",
        specialEdition ? "has-special-edition" : "",
        visuallyOwned ? "is-owned" : "is-unowned",
        onSelect ? "is-selectable" : "",
        featured ? "game-card-featured" : "",
        compact ? "game-card-compact" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={onSelect ? () => onSelect(card) : undefined}
      onKeyDown={onSelect ? handleCardKeyDown : undefined}
      ref={cardRef}
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
    >
      <div className="game-card-frame">
        {quantity > 1 && (
          <span className="game-card-quantity">{quantity} COPIAS</span>
        )}
        <div className="game-card-art">
          <div className="game-card-skyline" aria-hidden="true" />
          {!specialEdition && (
            <div className="game-card-rarity-effect" aria-hidden="true" />
          )}
          <div className="game-card-edition-effect" aria-hidden="true" />
          {!specialEdition && rarity.code === "H" && (
            <>
              <div className="game-card-holo-glare" aria-hidden="true" />
              <div className="game-card-holo-glints" aria-hidden="true" />
            </>
          )}
          {imageUrl ? (
            <Image
              alt={`Retrato de ${card.name}${specialEdition ? `, edición ${specialEdition.label}` : card.edition ? `, ${card.edition}` : ""}, imagen proporcionada por la API`}
              className="game-card-image"
              fill
              sizes={
                featured
                  ? "350px"
                  : "(max-width: 360px) 72vw, (max-width: 700px) 48vw, 220px"
              }
              src={imageUrl}
              unoptimized
              onError={() => {
                if (!fallbackSearch) {
                  artLookupStarted.current = false;
                  setFallbackSearch(true);
                  setImageUrl(null);
                  return;
                }
                setArtError("No se pudo cargar el retrato de la API.");
                setArtLookupFailed(true);
                setImageUrl(null);
              }}
            />
          ) : (
            <div className="player-pixel-silhouette" aria-hidden="true">
              <span>{card.name.slice(0, 1).toUpperCase()}</span>
            </div>
          )}
          {artError && !imageUrl && (
            <span className="card-art-error" title={artError}>
              SIN RETRATO
            </span>
          )}
          <span className="game-card-position">
            {position}
          </span>
          <span className="game-card-academic" title={academicDescription}>
            <span>{ageGroup}</span>
            {course && <small>{course}</small>}
          </span>
          <span className="game-card-spark game-card-spark-one" aria-hidden="true" />
          <span className="game-card-spark game-card-spark-two" aria-hidden="true" />
          <div className="game-card-nameplate">
            <span
              className={`game-card-team-logo${teamLogoUrl ? "" : " is-fallback"}`}
              aria-hidden="true"
            >
              {teamLogoUrl ? (
                <Image
                  alt=""
                  fill
                  sizes={featured ? "40px" : "28px"}
                  src={teamLogoUrl}
                  unoptimized
                  onError={() => setTeamLogoFailed(true)}
                />
              ) : (
                <span>{teamMark}</span>
              )}
            </span>
            <div className="game-card-title">
              <h3>{card.name}</h3>
            </div>
          </div>
        </div>
        <footer className="game-card-footer">
          <div aria-label="Datos del jugador" className="game-card-detail">
            <span className="game-card-stat game-card-stat-power">
              <small>PODER</small>
              <strong>
                {(card.total ?? 0).toLocaleString("es-ES")}
              </strong>
            </span>
            <span className="game-card-stat">
              <small>TÉCNICAS</small>
              <strong>
                {card.techniqueCount === null ? "N/D" : card.techniqueCount}
              </strong>
            </span>
            <span className="game-card-stat">
              <small>ELEMENTO</small>
              <strong>{element}</strong>
            </span>
          </div>
        </footer>
      </div>
    </article>
  );
}
