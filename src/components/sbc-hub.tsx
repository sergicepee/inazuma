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
  completeSbcChallenge,
  getActiveLocalProfile,
  getLocalGameProgress,
  getOwnedCardKeys,
  replaceOwnedCardKeys,
  signOutLocalProfile,
  type LocalGameProgress,
} from "@/lib/local-game-storage";
import {
  isSbcEligible,
  sbcChallenges,
  type SbcChallenge,
} from "@/lib/sbc-challenges";

type SbcHubProps = {
  initialCards: CatalogCard[];
  catalogError: string | null;
};

export function SbcHub({ initialCards, catalogError }: SbcHubProps) {
  const router = useRouter();
  const [profileHandle, setProfileHandle] = useState("");
  const [ownedKeys, setOwnedKeys] = useState<string[]>([]);
  const [progress, setProgress] = useState<LocalGameProgress | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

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

  const ownedVariants = useMemo(() => {
    const quantities = new Map<string, number>();
    for (const key of ownedKeys) {
      if (cardsByKey.has(key)) {
        quantities.set(key, (quantities.get(key) ?? 0) + 1);
      }
    }
    return [...quantities].flatMap(([key, quantity]) => {
      const card = cardsByKey.get(key);
      return card ? [{ card, quantity }] : [];
    });
  }, [cardsByKey, ownedKeys]);

  const selectedCards = useMemo(
    () =>
      selectedKeys.flatMap((key) => {
        const card = cardsByKey.get(key);
        return card ? [card] : [];
      }),
    [cardsByKey, selectedKeys],
  );

  const filteredOwnedVariants = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return ownedVariants;
    return ownedVariants.filter(({ card }) =>
      [card.name, card.teamName, card.edition, card.rarityCode]
        .some((value) => value?.toLocaleLowerCase().includes(query)),
    );
  }, [ownedVariants, search]);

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
        setOwnedKeys(migratedKeys);
        setProgress(getLocalGameProgress());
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
  }, [initialCards, router]);

  function toggleCard(card: CatalogCard) {
    setActionError("");
    setNotice("");
    setSelectedKeys((current) => {
      const selectedCount = current.filter((key) => key === card.key).length;
      const ownedCount =
        ownedVariants.find(({ card: ownedCard }) => ownedCard.key === card.key)
          ?.quantity ?? 0;
      if (selectedCount > 0 && (current.length >= 5 || selectedCount >= ownedCount)) {
        const next = [...current];
        next.splice(next.lastIndexOf(card.key), 1);
        return next;
      }
      if (current.length >= 5 || selectedCount >= ownedCount) return current;
      return [...current, card.key];
    });
  }

  function submitChallenge(challenge: SbcChallenge) {
    setPendingAction(true);
    setActionError("");
    setNotice("");
    try {
      completeSbcChallenge(challenge.id, selectedCards);
      setOwnedKeys(getOwnedCardKeys());
      setSelectedKeys([]);
      setProgress(getLocalGameProgress());
      setNotice(
        `${challenge.title} completado: +${challenge.rewardCoins.toLocaleString("es-ES")} monedas, +${challenge.rewardScoutPoints} puntos de exploración y 1 sobre SBC.`,
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo completar el SBC.",
      );
    } finally {
      setPendingAction(false);
    }
  }

  function signOut() {
    setActionError("");
    try {
      signOutLocalProfile();
      router.replace("/");
    } catch (error) {
      setActionError(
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
        <p>PREPARANDO LOS DESAFÍOS...</p>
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

      <div className="collector-content sbc-content">
        <h1 className="visually-hidden">Desafíos de creación de equipo</h1>
        {catalogError && (
          <p className="collector-notice is-error" role="status">
            No se pudo cargar el catálogo de jugadores: {catalogError}
          </p>
        )}
        {actionError && (
          <p className="collector-notice is-error" role="alert">
            {actionError}
          </p>
        )}
        {notice && (
          <p className="collector-notice" role="status">
            {notice}
          </p>
        )}

        <section className="sbc-intro">
          <div className="card-grid-heading">
            <h2>SQUAD BUILDING CHALLENGES</h2>
            <span>CAMBIA CARTAS POR RECOMPENSAS</span>
          </div>
          <p>
            Elige cinco cartas de tu colección y cumple los requisitos de un
            desafío. Las cartas entregadas se consumirán; recibirás monedas y
            un sobre SBC para abrir en la tienda.
          </p>
          <div className="sbc-wallet">
            <strong>◈ {progress.coins.toLocaleString("es-ES")}</strong>
            <span>MONEDAS</span>
            <span>
              {progress.sbcPackCredits}{" "}
              {progress.sbcPackCredits === 1 ? "SOBRE" : "SOBRES"} SBC
            </span>
          </div>
        </section>

        <section className="sbc-submission" aria-labelledby="sbc-cards-title">
          <div className="card-grid-heading">
            <h2 id="sbc-cards-title">TU PLANTILLA · {selectedCards.length}/5</h2>
            <span>SELECCIONA HASTA 5 CARTAS</span>
          </div>
          <label className="sbc-search">
            <span className="visually-hidden">Buscar en tu colección</span>
            <input
              onChange={(event) => setSearch(event.target.value)}
              placeholder="BUSCAR JUGADOR, EQUIPO O EDICIÓN"
              type="search"
              value={search}
            />
          </label>
          {ownedVariants.length === 0 ? (
            <p className="collector-notice">
              Aún no tienes cartas disponibles para entregar.
            </p>
          ) : filteredOwnedVariants.length === 0 ? (
            <p className="collector-notice">
              No hay cartas de tu colección que coincidan con esa búsqueda.
            </p>
          ) : (
            <div className="sbc-card-grid">
              {filteredOwnedVariants.map(({ card, quantity }) => {
                const selectedCount = selectedKeys.filter(
                  (key) => key === card.key,
                ).length;
                const selected = selectedCount > 0;
                return (
                  <div
                    className={`sbc-card-choice${selected ? " is-selected" : ""}`}
                    key={card.key}
                  >
                    <CollectibleCard
                      card={card}
                      compact
                      onSelect={toggleCard}
                      owned
                      quantity={quantity}
                    />
                    {selected && (
                      <span className="sbc-card-selected">
                        {selectedCount}/{quantity}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="sbc-challenges" aria-labelledby="sbc-list-title">
          <div className="card-grid-heading">
            <h2 id="sbc-list-title">DESAFÍOS DISPONIBLES</h2>
            <span>SE REINICIAN A DIARIO</span>
          </div>
          <div className="sbc-challenge-list">
            {sbcChallenges.map((challenge) => {
              const eligible = isSbcEligible(challenge.id, selectedCards);
              const completed = progress.completedSbcIds.includes(
                challenge.id,
              );
              return (
                <article className="sbc-challenge" key={challenge.id}>
                  <div className="sbc-challenge-copy">
                    <span className="sbc-challenge-reward">
                      +{challenge.rewardCoins.toLocaleString("es-ES")} MONEDAS
                      {" · "}1 SOBRE SBC · +{challenge.rewardScoutPoints} PTOS
                    </span>
                    <h3>{challenge.title}</h3>
                    <p>{challenge.description}</p>
                    <strong>{challenge.requirement}</strong>
                  </div>
                  <button
                    className="pixel-button pixel-button-primary sbc-submit"
                    disabled={
                      !eligible || completed || pendingAction || !initialCards.length
                    }
                    onClick={() => submitChallenge(challenge)}
                    type="button"
                  >
                    {completed
                      ? "COMPLETADO HOY"
                      : eligible
                        ? "ENTREGAR PLANTILLA"
                        : "NO CUMPLE"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        <footer className="collector-source">
          LOS SOBRES SBC QUEDAN GUARDADOS HASTA QUE LOS ABRAS EN{" "}
          <Link href="/packs">SOBRES</Link>
        </footer>
      </div>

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
        <Link href="/market">
          <CollectorNavIcon name="market" />
          <small>MERCADO</small>
        </Link>
        <Link href="/packs">
          <CollectorNavIcon name="packs" />
          <small>SOBRES</small>
        </Link>
        <Link aria-current="page" className="is-active" href="/sbc">
          <CollectorNavIcon name="sbc" />
          <small>SBC</small>
        </Link>
      </nav>
    </main>
  );
}
