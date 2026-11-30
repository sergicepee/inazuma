"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { CollectibleCard } from "@/components/collectible-card";
import { CollectorNavIcon } from "@/components/collector-nav-icon";
import type { CatalogCard } from "@/lib/card-catalog";
import { createCardVariant } from "@/lib/card-variants";
import {
  buyMarketListing,
  cancelMarketListing,
  createMarketListing,
  getActiveLocalProfile,
  getCardMarketPrice,
  getLocalGameProgress,
  getMinimumNextMarketBid,
  getOwnedCardKeys,
  placeMarketBid,
  signOutLocalProfile,
  visitMarket,
  type LocalGameProgress,
  type MarketListing,
  type MarketSaleType,
} from "@/lib/local-game-storage";

type MarketHubProps = {
  initialCards: CatalogCard[];
  catalogError: string | null;
};

type MarketTab = "all" | "mine";

function getTimeRemaining(expiresAt: number, currentTime: number): string {
  const remaining = Math.max(0, expiresAt - currentTime);
  const totalMinutes = Math.ceil(remaining / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

export function MarketHub({ initialCards, catalogError }: MarketHubProps) {
  const router = useRouter();
  const marketCards = useMemo(
    () =>
      initialCards.flatMap((card) => [
        card,
        ...card.editionCodes.map((editionCode) =>
          createCardVariant(card, editionCode),
        ),
      ]),
    [initialCards],
  );
  const cardsByKey = useMemo(
    () => new Map(marketCards.map((card) => [card.key, card] as const)),
    [marketCards],
  );
  const [ownedKeys, setOwnedKeys] = useState<string[]>([]);
  const [progress, setProgress] = useState<LocalGameProgress | null>(null);
  const [profileHandle, setProfileHandle] = useState("");
  const [selectedCardKey, setSelectedCardKey] = useState("");
  const [saleType, setSaleType] = useState<MarketSaleType>("fixed");
  const [listingPrice, setListingPrice] = useState("");
  const [activeTab, setActiveTab] = useState<MarketTab>("all");
  const [currentTime, setCurrentTime] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pendingAction, setPendingAction] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [signOutError, setSignOutError] = useState("");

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
        setOwnedKeys(getOwnedCardKeys());
        setProgress(visitMarket(marketCards));
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : "No se pudo cargar el mercado.",
        );
      } finally {
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [marketCards, router]);

  useEffect(() => {
    const initialTimer = window.setTimeout(
      () => setCurrentTime(Date.now()),
      0,
    );
    const interval = window.setInterval(
      () => setCurrentTime(Date.now()),
      30_000,
    );
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, []);

  const ownedCardCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cardKey of ownedKeys) {
      counts.set(cardKey, (counts.get(cardKey) ?? 0) + 1);
    }
    return counts;
  }, [ownedKeys]);
  const availableOwnedCards = useMemo(
    () =>
      [...ownedCardCounts.keys()]
        .map((cardKey) => cardsByKey.get(cardKey))
        .filter((card): card is CatalogCard => Boolean(card))
        .sort((left, right) => left.name.localeCompare(right.name, "es")),
    [cardsByKey, ownedCardCounts],
  );
  const selectedCard = selectedCardKey
    ? cardsByKey.get(selectedCardKey) ?? null
    : null;
  const reservedMarketCoins = (progress?.marketListings ?? []).reduce(
    (total, listing) =>
      listing.bidderType === "player"
        ? total + (listing.bidAmount ?? 0)
        : total,
    0,
  );
  const visibleListings = (progress?.marketListings ?? []).filter(
    (listing) => activeTab === "all" || listing.sellerType === "player",
  );

  function syncSavedProgress() {
    setOwnedKeys(getOwnedCardKeys());
    setProgress(getLocalGameProgress());
  }

  function runMarketAction(
    action: () => void,
    successMessage: string,
  ): boolean {
    setPendingAction(true);
    setActionError("");
    setNotice("");
    try {
      action();
      syncSavedProgress();
      setNotice(successMessage);
      return true;
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo completar la operación del mercado.",
      );
      return false;
    } finally {
      setPendingAction(false);
    }
  }

  function updateSelectedCard(cardKey: string) {
    setSelectedCardKey(cardKey);
    const card = cardsByKey.get(cardKey);
    if (card) {
      setListingPrice(
        String(getCardMarketPrice(card, progress?.marketActivity)),
      );
    }
  }

  function submitListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCard) return;
    const price = Number(listingPrice);
    const listed = runMarketAction(
      () => createMarketListing(selectedCard, saleType, price),
      `${selectedCard.name} publicada durante 24 horas.`,
    );
    if (listed) setSelectedCardKey("");
  }

  function refreshMarket() {
    runMarketAction(
      () => setProgress(visitMarket(marketCards)),
      "Mercado actualizado: los bots han revisado las publicaciones.",
    );
  }

  function handleBid(
    event: FormEvent<HTMLFormElement>,
    listing: MarketListing,
  ) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const bidAmount = Number(formData.get("bidAmount"));
    const cardName = cardsByKey.get(listing.cardKey)?.name ?? "esta carta";
    runMarketAction(
      () => placeMarketBid(listing.id, bidAmount, cardName),
      "Puja registrada. Las monedas quedan reservadas hasta que te superen o termine la subasta.",
    );
  }

  function handleBuy(listing: MarketListing, card: CatalogCard | undefined) {
    if (!card) {
      setActionError("La carta ya no está disponible en el catálogo.");
      return;
    }
    runMarketAction(
      () => buyMarketListing(listing.id, card),
      `${card.name} añadida a tu colección.`,
    );
  }

  function signOut() {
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
        <p>ABRIENDO EL MERCADO...</p>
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

      <div className="collector-content market-content">
        <section className="market-heading">
          <div>
            <p className="pixel-kicker">INTERCAMBIO ENTRE ENTRENADORES</p>
            <h1>MERCADO</h1>
            <p>
              Compra solo cartas publicadas. Los entrenadores y sus operaciones
              son simulados por bots en este navegador.
            </p>
          </div>
          <div className="market-wallet">
            <span>SALDO</span>
            <strong>◈ {progress?.coins.toLocaleString("es-ES") ?? "—"}</strong>
            <small>MONEDAS</small>
            {reservedMarketCoins > 0 && (
              <small>
                EN PUJAS: ◈ {reservedMarketCoins.toLocaleString("es-ES")}
              </small>
            )}
          </div>
        </section>

        {(actionError || signOutError) && (
          <p className="collector-notice is-error" role="alert">
            {actionError || signOutError}
          </p>
        )}
        {notice && (
          <p className="collector-notice" role="status">
            {notice}
          </p>
        )}
        {catalogError && (
          <p className="collector-notice is-error" role="status">
            El catálogo podría estar incompleto: {catalogError}
          </p>
        )}

        <section className="market-sell-panel" aria-labelledby="market-sell-title">
          <div className="market-section-heading">
            <div>
              <p className="pixel-kicker">PUBLICA UNA CARTA</p>
              <h2 id="market-sell-title">PONER EN VENTA</h2>
            </div>
            <span>
              {progress?.marketListings.filter(
                ({ sellerType }) => sellerType === "player",
              ).length ?? 0}
              /20 PUBLICACIONES
            </span>
          </div>
          {availableOwnedCards.length > 0 ? (
            <form className="market-sell-form" onSubmit={submitListing}>
              <label className="pixel-select-label">
                <span>CARTA</span>
                <select
                  onChange={(event) => updateSelectedCard(event.target.value)}
                  required
                  value={selectedCardKey}
                >
                  <option value="">ELIGE UNA CARTA DE TU COLECCIÓN</option>
                  {availableOwnedCards.map((card) => (
                    <option key={card.key} value={card.key}>
                      {card.name} · {ownedCardCounts.get(card.key)} COPIAS
                    </option>
                  ))}
                </select>
              </label>
              <label className="pixel-select-label">
                <span>MODALIDAD</span>
                <select
                  onChange={(event) =>
                    setSaleType(event.target.value as MarketSaleType)
                  }
                  value={saleType}
                >
                  <option value="fixed">PRECIO FIJO</option>
                  <option value="auction">SUBASTA</option>
                </select>
              </label>
              <label className="pixel-select-label">
                <span>{saleType === "fixed" ? "PRECIO" : "PUJA INICIAL"}</span>
                <input
                  max={1_000_000_000}
                  min={10}
                  onChange={(event) => setListingPrice(event.target.value)}
                  required
                  step={10}
                  type="number"
                  value={listingPrice}
                />
              </label>
              <button
                className="pixel-button pixel-button-primary"
                disabled={!selectedCard || pendingAction}
                type="submit"
              >
                PUBLICAR · 24 H
              </button>
              <p>
                La carta se reserva mientras esté publicada. Si no se vende,
                vuelve a tu colección al caducar.
              </p>
            </form>
          ) : (
            <p className="market-empty-inventory">
              No tienes cartas disponibles para publicar. Las cartas que ya
              están en venta no se pueden usar en SBC ni volver a publicar.
            </p>
          )}
        </section>

        <section className="market-board" aria-labelledby="market-board-title">
          <div className="market-section-heading">
            <div>
              <p className="pixel-kicker">PUBLICACIONES ACTIVAS</p>
              <h2 id="market-board-title">TABLÓN DEL MERCADO</h2>
            </div>
            <button
              className="market-refresh-button"
              disabled={pendingAction}
              onClick={refreshMarket}
              type="button"
            >
              ACTUALIZAR · ACTIVAR BOTS
            </button>
          </div>
          <div className="market-tabs" role="tablist" aria-label="Publicaciones">
            <button
              aria-selected={activeTab === "all"}
              className={activeTab === "all" ? "is-active" : ""}
              onClick={() => setActiveTab("all")}
              role="tab"
              type="button"
            >
              TODAS ({progress?.marketListings.length ?? 0})
            </button>
            <button
              aria-selected={activeTab === "mine"}
              className={activeTab === "mine" ? "is-active" : ""}
              onClick={() => setActiveTab("mine")}
              role="tab"
              type="button"
            >
              MIS PUBLICACIONES (
              {progress?.marketListings.filter(
                ({ sellerType }) => sellerType === "player",
              ).length ?? 0}
              )
            </button>
          </div>

          {visibleListings.length > 0 ? (
            <div className="market-listing-grid">
              {visibleListings.map((listing) => {
                const card = cardsByKey.get(listing.cardKey);
                if (!card) return null;
                const minimumBid = getMinimumNextMarketBid(listing);
                const isMyListing = listing.sellerType === "player";
                return (
                  <article className="market-listing" key={listing.id}>
                    <div className="market-listing-art">
                      <CollectibleCard
                        card={card}
                        compact
                        owned={false}
                      />
                    </div>
                    <div className="market-listing-info">
                      <div className="market-listing-badges">
                        <span className={isMyListing ? "is-yours" : "is-bot"}>
                          {isMyListing ? "TU PUBLICACIÓN" : listing.sellerName}
                        </span>
                        <span>
                          {listing.saleType === "fixed" ? "PRECIO FIJO" : "SUBASTA"}
                        </span>
                      </div>
                      <h3>{card.name}</h3>
                      <p className="market-listing-team">
                        {card.teamName || "Sin equipo"} · {card.game || "Inazuma Eleven"}
                      </p>
                      {listing.saleType === "fixed" ? (
                        <strong className="market-listing-price">
                          ◈ {listing.price.toLocaleString("es-ES")}
                        </strong>
                      ) : (
                        <div className="market-auction-status">
                          <strong>
                            ◈{" "}
                            {(listing.bidAmount ?? listing.price).toLocaleString(
                              "es-ES",
                            )}
                          </strong>
                          <span>
                            {listing.bidderName
                              ? `LÍDER: ${listing.bidderName}`
                              : `SIN PUJAS · INICIO ${listing.price.toLocaleString("es-ES")}`}
                          </span>
                        </div>
                      )}
                      <p className="market-listing-time">
                        TERMINA EN{" "}
                        {getTimeRemaining(
                          listing.expiresAt,
                          currentTime || listing.createdAt,
                        )}
                      </p>

                      {isMyListing ? (
                        <button
                          className="pixel-button market-listing-action"
                          disabled={pendingAction}
                          onClick={() =>
                            runMarketAction(
                              () => cancelMarketListing(listing.id, card.name),
                              `${card.name} volvió a tu colección.`,
                            )
                          }
                          type="button"
                        >
                          RETIRAR PUBLICACIÓN
                        </button>
                      ) : listing.saleType === "fixed" ? (
                        <button
                          className="pixel-button pixel-button-primary market-listing-action"
                          disabled={
                            pendingAction ||
                            (progress?.coins ?? 0) < listing.price
                          }
                          onClick={() => handleBuy(listing, card)}
                          type="button"
                        >
                          {(progress?.coins ?? 0) < listing.price
                            ? "FALTAN MONEDAS"
                            : `COMPRAR · ${listing.price.toLocaleString("es-ES")} MONEDAS`}
                        </button>
                      ) : (
                        <form
                          className="market-bid-form"
                          onSubmit={(event) => handleBid(event, listing)}
                        >
                          <label>
                            <span>PUJA MÍNIMA</span>
                            <input
                              defaultValue={minimumBid}
                              max={1_000_000_000}
                              min={minimumBid}
                              name="bidAmount"
                              required
                              step={10}
                              type="number"
                            />
                          </label>
                          <button
                            className="pixel-button pixel-button-primary market-listing-action"
                            disabled={pendingAction}
                            type="submit"
                          >
                            PUJAR
                          </button>
                        </form>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="market-empty-board">
              <h3>
                {activeTab === "mine"
                  ? "NO TIENES PUBLICACIONES"
                  : "NO HAY OFERTAS ACTIVAS"}
              </h3>
              <p>
                {activeTab === "mine"
                  ? "Publica una carta de tu colección para que los bots puedan comprarla o pujar."
                  : "Actualiza el mercado para cargar nuevas publicaciones de entrenadores bot."}
              </p>
            </div>
          )}
        </section>

        {(progress?.marketEvents.length ?? 0) > 0 && (
          <section className="market-activity" aria-labelledby="market-activity-title">
            <div className="market-section-heading">
              <div>
                <p className="pixel-kicker">ÚLTIMOS MOVIMIENTOS</p>
                <h2 id="market-activity-title">ACTIVIDAD RECIENTE</h2>
              </div>
            </div>
            <ul aria-live="polite">
              {progress?.marketEvents
                .slice()
                .reverse()
                .slice(0, 8)
                .map((event) => (
                  <li key={event.id}>{event.message}</li>
                ))}
            </ul>
          </section>
        )}

        <footer className="collector-source">
          MERCADO SIMULADO Y GUARDADO EN ESTE NAVEGADOR ·{" "}
          <Link href="/collection">VOLVER A MI COLECCIÓN</Link>
        </footer>
      </div>

      <nav className="collector-bottom-nav has-session" aria-label="Navegación principal">
        <Link href="/collection">
          <CollectorNavIcon name="team" />
          <small>MI EQUIPO</small>
        </Link>
        <Link href="/cards">
          <CollectorNavIcon name="explore" />
          <small>EXPLORAR</small>
        </Link>
        <Link aria-current="page" className="is-active" href="/market">
          <CollectorNavIcon name="market" />
          <small>MERCADO</small>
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
