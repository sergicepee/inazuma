"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CollectibleCard } from "@/components/collectible-card";
import { CollectorNavIcon } from "@/components/collector-nav-icon";
import {
  getCardHierarchyRank,
  getEditionDetails,
  getRarityDetails,
  gameRarities,
  normalizeCardName,
  parseEditionCardKey,
  type GameRarityCode,
  type SpecialEditionCode,
  specialEditions,
} from "@/lib/card-rarity";
import type { CatalogCard } from "@/lib/card-catalog";
import {
  createCardVariant,
  migrateOwnedCardKeys,
} from "@/lib/card-variants";
import {
  buyCatalogCard,
  getActiveLocalProfile,
  getCardMarketPrice,
  getCardSaleValue,
  getLocalGameProgress,
  getOwnedCardKeys,
  replaceOwnedCardKeys,
  sellOwnedCard,
  signOutLocalProfile,
  type LocalGameProgress,
} from "@/lib/local-game-storage";

function getOwnedVariantCards(
  cards: CatalogCard[],
  ownedKeys: string[],
): CatalogCard[] {
  const cardsByBaseKey = new Map(
    cards.map((card) => [card.baseKey, card] as const),
  );
  const ownedCards: CatalogCard[] = [];

  for (const key of new Set(ownedKeys)) {
    const variant = parseEditionCardKey(key);
    const baseCard = cardsByBaseKey.get(variant?.baseKey ?? key);
    if (!baseCard) continue;

    ownedCards.push({
      ...baseCard,
      key,
      rarityCode: baseCard.rarityCode,
      specialEditionCode: variant?.editionCode ?? null,
      isCatalogPreview: false,
    });
  }

  return ownedCards.sort(
    (left, right) =>
      left.name.localeCompare(right.name, "es") ||
      (left.versionId ?? 0) - (right.versionId ?? 0) ||
      getCardHierarchyRank(left.rarityCode, left.specialEditionCode) -
        getCardHierarchyRank(right.rarityCode, right.specialEditionCode),
  );
}

type CollectionHubProps = {
  initialCards: CatalogCard[];
  catalogError: string | null;
  view: "collection" | "catalog";
};

type CardSortOrder = "name" | "power-desc" | "power-asc";

export function CollectionHub({
  initialCards,
  catalogError,
  view,
}: CollectionHubProps) {
  const router = useRouter();
  const cards = initialCards;
  const [ownedKeys, setOwnedKeys] = useState<string[]>([]);
  const [progress, setProgress] = useState<LocalGameProgress | null>(null);
  const [selectedCard, setSelectedCard] = useState<CatalogCard | null>(null);
  const [marketNotice, setMarketNotice] = useState("");
  const [profileHandle, setProfileHandle] = useState("");
  const [loading, setLoading] = useState(true);
  const [pendingSignOut, setPendingSignOut] = useState(false);
  const [localStorageError, setLocalStorageError] = useState("");
  const [signOutError, setSignOutError] = useState("");
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<CardSortOrder>("name");
  const [rarityFilter, setRarityFilter] = useState<GameRarityCode | "all">(
    "all",
  );
  const [editionFilter, setEditionFilter] = useState<
    SpecialEditionCode | "all" | "none"
  >("all");
  const [page, setPage] = useState(1);
  const pageSize = 30;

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
        const migratedKeys = migrateOwnedCardKeys(cards, savedKeys);
        if (
          savedKeys.length !== migratedKeys.length ||
          savedKeys.some((key, index) => key !== migratedKeys[index])
        ) {
          replaceOwnedCardKeys(migratedKeys);
        }
        setOwnedKeys(migratedKeys);
        setProgress(getLocalGameProgress());
      } catch (error) {
        setLocalStorageError(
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
  }, [cards, router]);

  const ownedVariantCards = useMemo(
    () => getOwnedVariantCards(cards, ownedKeys),
    [cards, ownedKeys],
  );
  const ownedCopiesByKey = useMemo(() => {
    const copies = new Map<string, number>();
    for (const key of ownedKeys) {
      copies.set(key, (copies.get(key) ?? 0) + 1);
    }
    return copies;
  }, [ownedKeys]);
  const catalogCards = useMemo(
    () =>
      cards.flatMap((card) =>
        [
          card,
          ...card.editionCodes.map((editionCode) =>
            createCardVariant(card, editionCode),
          ),
        ].sort(
          (left, right) =>
            getCardHierarchyRank(left.rarityCode, left.specialEditionCode) -
            getCardHierarchyRank(right.rarityCode, right.specialEditionCode),
        ),
      ),
    [cards],
  );

  const matchingCards = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    const sourceCards =
      view === "collection" ? ownedVariantCards : catalogCards;

    const filteredCards = sourceCards.filter((card) => {
      const matchesRarity =
        rarityFilter === "all" ||
        (!card.specialEditionCode && card.rarityCode === rarityFilter);
      const matchesEdition =
        editionFilter === "all" ||
        (editionFilter === "none"
          ? card.specialEditionCode === null
          : card.specialEditionCode === editionFilter);
      const searchableText = [
        card.name,
        card.game,
        card.edition,
        getEditionDetails(card.specialEditionCode)?.label,
        card.teamName,
        card.gameCode,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("es");
      const matchesSearch = !query || searchableText.includes(query);
      return matchesRarity && matchesEdition && matchesSearch;
    });

    if (sortOrder === "name") return filteredCards;

    return filteredCards.sort((left, right) => {
      if (left.total === null && right.total !== null) return 1;
      if (right.total === null && left.total !== null) return -1;

      const powerOrder =
        left.total === null || right.total === null
          ? 0
          : sortOrder === "power-desc"
            ? right.total - left.total
            : left.total - right.total;

      return (
        powerOrder ||
        left.name.localeCompare(right.name, "es") ||
        (left.versionId ?? 0) - (right.versionId ?? 0) ||
        getCardHierarchyRank(left.rarityCode, left.specialEditionCode) -
          getCardHierarchyRank(right.rarityCode, right.specialEditionCode)
      );
    });
  }, [
    catalogCards,
    editionFilter,
    ownedVariantCards,
    rarityFilter,
    search,
    sortOrder,
    view,
  ]);

  const pageCount = Math.max(1, Math.ceil(matchingCards.length / pageSize));
  const pageCards = matchingCards.slice((page - 1) * pageSize, page * pageSize);
  const teamGroups = useMemo(() => {
    const groups = new Map<
      string,
      { id: string; name: string; logoUrl: string | null; cards: CatalogCard[] }
    >();

    for (const card of pageCards) {
      const name = card.teamName || "SIN EQUIPO";
      const id = normalizeCardName(name);
      const group = groups.get(id);
      if (group) {
        group.cards.push(card);
        group.logoUrl ??= card.teamLogoUrl ?? null;
      } else {
        groups.set(id, {
          id,
          name,
          logoUrl: card.teamLogoUrl ?? null,
          cards: [card],
        });
      }
    }

    return [...groups.values()];
  }, [pageCards]);
  const isAuthenticated = Boolean(profileHandle);
  const selectedCardCopies = selectedCard
    ? (ownedCopiesByKey.get(selectedCard.key) ?? 0)
    : 0;
  const selectedCardPrice = selectedCard
    ? getCardMarketPrice(selectedCard, progress?.marketActivity)
    : 0;
  const selectedCardSaleValue = selectedCard
    ? getCardSaleValue(selectedCard, progress?.marketActivity)
    : 0;

  function updateSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  function signOut() {
    setPendingSignOut(true);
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
      setPendingSignOut(false);
    }
  }

  function buySelectedCard() {
    if (!selectedCard) return;
    try {
      buyCatalogCard(selectedCard);
      setOwnedKeys(getOwnedCardKeys());
      setProgress(getLocalGameProgress());
      setMarketNotice(`${selectedCard.name} añadida a tu colección.`);
      setLocalStorageError("");
    } catch (error) {
      setLocalStorageError(
        error instanceof Error ? error.message : "No se pudo comprar la carta.",
      );
    }
  }

  function sellSelectedCard() {
    if (!selectedCard) return;
    try {
      const saleValue = sellOwnedCard(selectedCard);
      setOwnedKeys(getOwnedCardKeys());
      setProgress(getLocalGameProgress());
      setMarketNotice(
        `${selectedCard.name} vendida por ${saleValue.toLocaleString("es-ES")} monedas.`,
      );
      setLocalStorageError("");
    } catch (error) {
      setLocalStorageError(
        error instanceof Error ? error.message : "No se pudo vender la carta.",
      );
    }
  }

  function renderCard(card: CatalogCard) {
    return (
      <CollectibleCard
        card={card}
        compact
        key={card.key}
        owned={ownedCopiesByKey.has(card.key)}
        quantity={ownedCopiesByKey.get(card.key) ?? 0}
        onSelect={setSelectedCard}
      />
    );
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
        <p>CARGANDO TU EQUIPO...</p>
      </main>
    );
  }

  return (
    <main className="collector-app">
      <header className="collector-topbar">
        <Link aria-label="Inazuma Eleven, inicio" className="collector-brand" href="/collection">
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
        {isAuthenticated && (
          <div className="collector-account">
            <span title={profileHandle}>{profileHandle}</span>
            <button
              disabled={pendingSignOut}
              onClick={signOut}
              type="button"
            >
              {pendingSignOut ? "..." : "SALIR"}
            </button>
          </div>
        )}
      </header>

      <div className="collector-content">
        <h1 className="visually-hidden">
          {view === "collection" ? "Mi colección" : "Explorar cartas"}
        </h1>
        {localStorageError && (
          <p className="collector-notice is-error" role="status">
            {localStorageError}
          </p>
        )}
        {marketNotice && (
          <p className="collector-notice" role="status">
            {marketNotice}
          </p>
        )}
        {signOutError && (
          <p className="collector-notice is-error" role="alert">
            {signOutError}
          </p>
        )}
        {catalogError && (
          <p className="collector-notice is-error" role="status">
            No se pudo cargar toda la información del catálogo: {catalogError}
          </p>
        )}

        <section className="card-filters" aria-label="Filtros de cartas">
          {view === "catalog" && (
            <label className="pixel-search">
              <span className="visually-hidden">Buscar cartas</span>
              <input
                autoComplete="off"
                onChange={(event) => updateSearch(event.target.value)}
                placeholder="BUSCAR JUGADOR O JUEGO..."
                value={search}
              />
            </label>
          )}
          <div className="filter-row">
            {view === "catalog" && (
              <label className="pixel-select-label">
                <span>RAREZA</span>
                <select
                  onChange={(event) => {
                    const value =
                      event.target.value === "all"
                        ? "all"
                        : (event.target.value as GameRarityCode);
                    setRarityFilter(value);
                    if (value !== "all") setEditionFilter("all");
                    setPage(1);
                  }}
                  value={rarityFilter}
                >
                  <option value="all">TODAS</option>
                  {gameRarities.map(({ code, label }) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {view === "catalog" && (
              <label className="pixel-select-label">
                <span>EDICIÓN</span>
                <select
                  onChange={(event) => {
                    const value = event.target.value;
                    setEditionFilter(
                      value === "all" || value === "none"
                        ? value
                        : (value as SpecialEditionCode),
                    );
                    if (value !== "all" && value !== "none") {
                      setRarityFilter("all");
                    }
                    setPage(1);
                  }}
                  value={editionFilter}
                >
                  <option value="all">TODAS</option>
                  <option value="none">SIN EDICIÓN</option>
                  {specialEditions.map(({ code, label }) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="filter-sort-group">
              <label className="pixel-select-label">
                <span>ORDENAR</span>
                <select
                  onChange={(event) => {
                    setSortOrder(event.target.value as CardSortOrder);
                    setPage(1);
                  }}
                  value={sortOrder}
                >
                  <option value="name">NOMBRE (A-Z)</option>
                  <option value="power-desc">PODER (MAYOR A MENOR)</option>
                  <option value="power-asc">PODER (MENOR A MAYOR)</option>
                </select>
              </label>
              <div aria-label="Saldo de monedas" className="collector-wallet-inline">
                <strong>
                  ◈{" "}
                  {progress?.coins.toLocaleString("es-ES") ?? "—"}
                </strong>
                <span>MONEDAS</span>
              </div>
            </div>
          </div>
        </section>

        <div className="card-grid-heading">
          <h2>{view === "collection" ? "CARTAS OBTENIDAS" : "CATÁLOGO DE CARTAS"}</h2>
          <span>{matchingCards.length.toLocaleString("es")} CARTAS</span>
        </div>

        {pageCards.length > 0 ? (
          view === "catalog" && sortOrder === "name" ? (
            <div className="team-card-groups" aria-live="polite">
              {teamGroups.map((group) => (
                <section
                  aria-labelledby={`team-group-${group.id}`}
                  className="team-card-group"
                  key={group.id}
                >
                  <header className="team-card-group-heading">
                    <div className="team-card-group-crest">
                      {group.logoUrl ? (
                        <Image
                          alt={`Escudo de ${group.name}`}
                          fill
                          sizes="56px"
                          src={group.logoUrl}
                          unoptimized
                        />
                      ) : (
                        <span aria-hidden="true">
                          {group.name === "SIN EQUIPO"
                            ? "?"
                            : group.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="team-card-group-copy">
                      <p>EQUIPO</p>
                      <h3 id={`team-group-${group.id}`}>{group.name}</h3>
                    </div>
                    <span className="team-card-group-count">
                      {group.cards.length} CARTAS
                    </span>
                  </header>
                  <div className="collectible-grid">
                    {group.cards.map(renderCard)}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <section className="collectible-grid" aria-live="polite">
              {pageCards.map(renderCard)}
            </section>
          )
        ) : (
          <section className="collector-empty">
            <span className="collector-empty-icon" aria-hidden="true">IE</span>
            <h2>
              {view === "collection"
                ? "AÚN NO HAS RECLUTADO CARTAS"
                : "NO HAY CARTAS PARA MOSTRAR"}
            </h2>
            <p>
              {view === "collection"
                ? "Explora el archivo para descubrir jugadores disponibles."
                : "Prueba otro filtro o busca un nombre distinto."}
            </p>
            {view === "collection" && (
              <Link className="pixel-button pixel-button-primary" href="/cards">
                EXPLORAR TODAS LAS CARTAS
              </Link>
            )}
          </section>
        )}

        {pageCount > 1 && (
          <nav className="catalog-pagination" aria-label="Paginación del catálogo">
            <button
              disabled={page === 1}
              onClick={() => setPage((current) => current - 1)}
              type="button"
            >
              ← ANTERIOR
            </button>
            <span>
              PÁGINA {page} / {pageCount}
            </span>
            <button
              disabled={page === pageCount}
              onClick={() => setPage((current) => current + 1)}
              type="button"
            >
              SIGUIENTE →
            </button>
          </nav>
        )}

        <footer className="collector-source">
          TU PERFIL Y COLECCIÓN SE GUARDAN SOLO EN ESTE NAVEGADOR ·{" "}
          DATOS E IMÁGENES:{" "}
          <a
            href="https://github.com/Zpidero/InazumaEleven_API"
            rel="noreferrer"
            target="_blank"
          >
            INAZUMA ELEVEN VR API
          </a>
          <span>
            {" "}
            · Rarezas y ediciones de colección según el CSV; las versiones no
            incluidas se tratan como COMÚN sin edición.
          </span>
        </footer>
      </div>

      {selectedCard && (
        <div
          className="card-detail-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedCard(null);
          }}
        >
          <section
            aria-labelledby="card-detail-title"
            aria-modal="true"
            className="card-detail-dialog"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSelectedCard(null);
            }}
            role="dialog"
          >
            <button
              aria-label="Cerrar detalles"
              autoFocus
              className="card-detail-close"
              onClick={() => setSelectedCard(null)}
              type="button"
            >
              ×
            </button>
            <div className="card-detail-preview">
              <CollectibleCard
                card={selectedCard}
                compact
                owned={selectedCardCopies > 0}
                quantity={selectedCardCopies}
              />
            </div>
            <div className="card-detail-copy">
              <p className="pixel-kicker">
                {view === "collection" ? "DETALLES DE TU CARTA" : "ARCHIVO DE JUGADORES"}
              </p>
              <h2 id="card-detail-title">{selectedCard.name}</h2>
              {localStorageError && (
                <p className="collector-notice is-error" role="alert">
                  {localStorageError}
                </p>
              )}
              {marketNotice && (
                <p className="collector-notice" role="status">
                  {marketNotice}
                </p>
              )}
              {view === "catalog" && (
                <dl className="card-detail-stats">
                  <div>
                    <dt>RAREZA</dt>
                    <dd>
                      {getEditionDetails(selectedCard.specialEditionCode)?.label ??
                        getRarityDetails(selectedCard.rarityCode).label}
                    </dd>
                  </div>
                  <div>
                    <dt>EQUIPO</dt>
                    <dd>{selectedCard.teamName || "Sin equipo"}</dd>
                  </div>
                  <div>
                    <dt>JUEGO</dt>
                    <dd>{selectedCard.game || "No especificado"}</dd>
                  </div>
                  <div>
                    <dt>PODER</dt>
                    <dd>{selectedCard.total?.toLocaleString("es-ES") ?? "N/D"}</dd>
                  </div>
                  <div>
                    <dt>TÉCNICAS</dt>
                    <dd>{selectedCard.techniqueCount ?? "N/D"}</dd>
                  </div>
                  <div>
                    <dt>COPIAS</dt>
                    <dd>{selectedCardCopies}</dd>
                  </div>
                </dl>
              )}
              <p className="card-detail-balance">
                SALDO: ◈ {progress?.coins.toLocaleString("es-ES") ?? "—"}
              </p>
              <p className="card-detail-balance">
                VALOR DE MERCADO: ◈ {selectedCardPrice.toLocaleString("es-ES")}
              </p>
              {view === "catalog" ? (
                <button
                  className="pixel-button pixel-button-primary card-market-action"
                  disabled={(progress?.coins ?? 0) < selectedCardPrice}
                  onClick={buySelectedCard}
                  type="button"
                >
                  COMPRAR · {selectedCardPrice.toLocaleString("es-ES")} MONEDAS
                </button>
              ) : selectedCardCopies > 0 ? (
                <button
                  className="pixel-button card-market-action"
                  onClick={sellSelectedCard}
                  type="button"
                >
                  VENDER UNA COPIA · {selectedCardSaleValue.toLocaleString("es-ES")} MONEDAS
                </button>
              ) : (
                <p className="card-detail-last-copy">
                  No tienes copias de esta carta para vender.
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      <nav
        className={`collector-bottom-nav ${isAuthenticated ? "has-session" : ""}`}
        aria-label="Navegación principal"
      >
        <Link
          aria-current={view === "collection" ? "page" : undefined}
          className={view === "collection" ? "is-active" : ""}
          href="/collection"
        >
          <CollectorNavIcon name="team" />
          <small>MI EQUIPO</small>
        </Link>
        <Link
          aria-current={view === "catalog" ? "page" : undefined}
          className={view === "catalog" ? "is-active" : ""}
          href="/cards"
        >
          <CollectorNavIcon name="explore" />
          <small>EXPLORAR</small>
        </Link>
        <Link href="/packs">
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
