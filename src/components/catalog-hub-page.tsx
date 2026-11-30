import Image from "next/image";
import { Suspense } from "react";
import { connection } from "next/server";
import { CollectionHub } from "@/components/collection-hub";
import { MarketHub } from "@/components/market-hub";
import { PackHub } from "@/components/pack-hub";
import { SbcHub } from "@/components/sbc-hub";
import { fetchPlayerTeamCatalog } from "@/lib/card-catalog";

type CatalogHubPageProps = {
  view: "collection" | "catalog" | "market" | "packs" | "sbc";
};

export function CatalogHubPage({ view }: CatalogHubPageProps) {
  return (
    <Suspense
      fallback={
        <main className="collector-loading" role="status">
          <Image
            alt=""
            aria-hidden="true"
            className="pixel-loading-logo"
            height={235}
            src="/inazuma-eleven-logo.webp"
            width={574}
          />
          <p>ABRIENDO EL ARCHIVO...</p>
        </main>
      }
    >
      <CatalogHubContent view={view} />
    </Suspense>
  );
}

async function CatalogHubContent({ view }: CatalogHubPageProps) {
  await connection();
  const catalog = await fetchPlayerTeamCatalog();

  if (view === "packs") {
    return <PackHub catalogError={catalog.error} initialCards={catalog.cards} />;
  }
  if (view === "sbc") {
    return <SbcHub catalogError={catalog.error} initialCards={catalog.cards} />;
  }
  if (view === "market") {
    return <MarketHub catalogError={catalog.error} initialCards={catalog.cards} />;
  }
  return (
    <CollectionHub
      catalogError={catalog.error}
      initialCards={catalog.cards}
      view={view}
    />
  );
}
