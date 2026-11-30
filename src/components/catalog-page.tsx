import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  catalogResources,
  fetchCatalog,
  getRecordDetail,
  getRecordName,
  InazumaApiError,
  type CatalogResource,
} from "@/lib/inazuma-api";
import { PlayerSearch } from "@/components/player-search";

type CatalogPageProps = {
  resourceKey: CatalogResource;
};

export function CatalogPage({ resourceKey }: CatalogPageProps) {
  return (
    <Suspense
      fallback={
        <main className="game-shell catalog-page">
          <p className="eyebrow">CARGANDO ARCHIVO DE DATOS...</p>
        </main>
      }
    >
      <CatalogContent resourceKey={resourceKey} />
    </Suspense>
  );
}

async function CatalogContent({ resourceKey }: CatalogPageProps) {
  await connection();
  const resource = catalogResources[resourceKey];
  let records = null;
  let errorMessage = null;

  try {
    records = await fetchCatalog(resourceKey);
  } catch (error) {
    if (!(error instanceof InazumaApiError)) {
      throw error;
    }
    errorMessage = error.message;
  }

  return (
    <main className="game-shell catalog-page">
      <Link className="catalog-back" href="/">
        ← VOLVER AL CENTRO
      </Link>
      <p className="eyebrow">ARCHIVO DE DATOS · API EXTERNA</p>
      <h1>{resource.label.toUpperCase()}</h1>
      <p className="catalog-intro">{resource.description}</p>

      <section className="catalog-result" aria-live="polite">
        <div className="catalog-result-heading">
          <span>GET {resource.endpoint}</span>
          {records && <span>{records.length} REGISTROS</span>}
        </div>
        {errorMessage ? (
          <div className="empty-state" role="status">
            <strong>Catálogo no disponible</strong>
            {errorMessage}
          </div>
        ) : resourceKey === "players" && records ? (
          <PlayerSearch names={records.map(getRecordName)} />
        ) : records && records.length > 0 ? (
          <div className="record-list">
            {records.slice(0, 120).map((record, index) => (
              <article
                className="record-row"
                key={`${getRecordName(record)}-${index}`}
              >
                <span className="record-number">
                  {String(index + 1).padStart(3, "0")}
                </span>
                <span className="record-name">{getRecordName(record)}</span>
                <span className="record-meta">{getRecordDetail(record)}</span>
              </article>
            ))}
            {records.length > 120 && (
              <p className="catalog-limit">
                Se muestran 120 de {records.length} entradas. Para consultar
                versiones concretas de jugadores, utiliza el buscador.
              </p>
            )}
          </div>
        ) : (
          <div className="empty-state">
            <strong>
              {records ? "Sin registros disponibles" : "Fuente sin configurar"}
            </strong>
            {records
              ? "El proveedor no devolvió elementos para este recurso."
              : "Define INAZUMA_API_BASE_URL con el host del proveedor para cargar datos reales."}
          </div>
        )}
      </section>
    </main>
  );
}
