import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { CollectibleCard } from "@/components/collectible-card";
import {
  fetchPlayerVersions,
  getPlayerCardMetrics,
  getPlayerImage,
  InazumaApiError,
  type ApiRecord,
} from "@/lib/inazuma-api";
import { getPlayerEditionLabel } from "@/lib/card-catalog";
import { getCardRarityMetadata } from "@/lib/card-rarity-data";
import {
  gameRarities,
  getCatalogKey,
  specialEditions,
} from "@/lib/card-rarity";

type PlayerPageProps = {
  params: Promise<{ name: string }>;
};

const publicStats = [
  "Power",
  "Control",
  "Technique",
  "Pressure",
  "Physical",
  "Agility",
  "Intelligence",
  "Total",
] as const;

export default function PlayerPage({ params }: PlayerPageProps) {
  return (
    <Suspense
      fallback={
        <main className="game-shell catalog-page">
          <p className="eyebrow">CARGANDO ARCHIVO DEL JUGADOR...</p>
        </main>
      }
    >
      <PlayerDetails params={params} />
    </Suspense>
  );
}

async function PlayerDetails({ params }: PlayerPageProps) {
  await connection();
  const { name: routeName } = await params;
  let name = routeName;
  try {
    name = decodeURIComponent(routeName);
  } catch {
    name = routeName;
  }
  let versions: ApiRecord[] = [];
  let errorMessage: string | null = null;

  try {
    versions = await fetchPlayerVersions(name);
  } catch (error) {
    if (!(error instanceof InazumaApiError)) {
      throw error;
    }
    errorMessage = error.message;
  }

  const playerName = versions[0]?.Name;
  const previewVersion =
    versions.find((version) => version["Game code"] === "VR") ?? versions[0];
  const previewName =
    typeof previewVersion?.Name === "string" ? previewVersion.Name : name;
  const previewVersionId =
    typeof previewVersion?.ID === "number" ? previewVersion.ID : undefined;
  let previewMetadata: ReturnType<typeof getCardRarityMetadata> | null = null;
  if (previewVersionId !== undefined) {
    try {
      previewMetadata = getCardRarityMetadata(previewVersionId);
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : "El CSV no contiene la rareza de esta versión.";
    }
  }
  let previewRarity: ReturnType<typeof getCardRarityMetadata> | null = null;
  if (previewMetadata) {
    try {
      const variationMetadata = versions.flatMap((version) => {
        const apiId = version.ID;
        if (
          typeof apiId !== "number" ||
          !Number.isSafeInteger(apiId) ||
          apiId < 1
        ) {
          return [];
        }
        const metadata =
          apiId === previewVersionId
            ? previewMetadata
            : getCardRarityMetadata(apiId);
        return metadata.characterId === previewMetadata.characterId &&
          metadata.ageGroup === previewMetadata.ageGroup &&
          metadata.course === previewMetadata.course
          ? [metadata]
          : [];
      });
      const highestRarity = variationMetadata.reduce(
        (highest, metadata) =>
          gameRarities.findIndex(({ code }) => code === metadata.rarityCode) >
          gameRarities.findIndex(({ code }) => code === highest)
            ? metadata.rarityCode
            : highest,
        previewMetadata.rarityCode,
      );
      const editionCodes = specialEditions
        .filter(({ code }) =>
          variationMetadata.some((metadata) =>
            metadata.editionCodes.includes(code),
          ),
        )
        .map(({ code }) => code);
      previewRarity = {
        ...previewMetadata,
        rarityCode: highestRarity,
        editionCodes,
      };
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : "No se pudieron cargar las variantes de esta carta.";
    }
  }
  const previewKey = previewRarity
    ? `${getCatalogKey("player", previewRarity.characterId)}:version:${previewVersionId}`
    : "";

  return (
    <main className="game-shell catalog-page">
      <Link className="catalog-back" href="/players">
        ← VOLVER A JUGADORES
      </Link>
      <p className="eyebrow">ARCHIVO DE DATOS · API INAZUMA ELEVEN VR</p>
      <h1>
        {typeof playerName === "string" ? playerName.toUpperCase() : name.toUpperCase()}
      </h1>
      <p className="catalog-intro">
        Versiones por videojuego y datos de jugador publicados por la API.
        Las estadísticas mostradas son los valores de nivel 50 del proveedor,
        no estadísticas de diseño de nuestras cartas.
      </p>

      {!errorMessage && previewVersion && previewRarity && (
        <CollectibleCard
          card={{
            key: previewKey,
            baseKey: previewKey,
            type: "player",
            characterId: previewRarity.characterId,
            variationId: `${previewRarity.characterId}:${previewRarity.versionId}`,
            ageGroup:
              typeof previewVersion["Age group"] === "string"
                ? previewVersion["Age group"]
                : "Etapa no especificada",
            course:
              typeof previewVersion["School year"] === "string"
                ? previewVersion["School year"]
                : "-",
            ...getPlayerCardMetrics(previewVersion),
            sourceApiIds:
              previewVersionId === undefined ? [] : [previewVersionId],
            sourceVersionIds: [previewRarity.versionId],
            legacyKeys: [getCatalogKey("player", previewName)],
            name: previewName,
            rarityCode: previewRarity.rarityCode,
            editionCodes: previewRarity.editionCodes,
            specialEditionCode: null,
            isCatalogPreview: true,
            imageUrl: getPlayerImage(previewVersion, versions),
            versionId: previewVersionId,
            gameCode:
              typeof previewVersion["Game code"] === "string"
                ? previewVersion["Game code"]
                : null,
            edition: [
              previewRarity.ageGroup,
              previewRarity.course === "-" ? null : previewRarity.course,
              getPlayerEditionLabel(
                typeof previewVersion["Game code"] === "string"
                  ? previewVersion["Game code"]
                  : null,
                typeof previewVersion.Game === "string"
                  ? previewVersion.Game
                  : null,
              ),
            ]
              .filter(Boolean)
              .join(" · ")
              .toUpperCase(),
            element:
              typeof previewVersion.Element === "string"
                ? previewVersion.Element
                : null,
            detail:
              typeof previewVersion.Position === "string"
                ? previewVersion.Position
                : null,
            game:
              typeof previewVersion.Game === "string"
                ? previewVersion.Game
                : null,
          }}
          featured
          owned={false}
        />
      )}

      {errorMessage ? (
        <section className="catalog-result">
          <div className="empty-state" role="status">
            <strong>No se pudo cargar el jugador</strong>
            {errorMessage}
          </div>
        </section>
      ) : versions.length > 0 ? (
        <section className="player-versions" aria-label="Versiones del jugador">
          {versions.map((version, index) => (
            <PlayerVersion
              key={`${String(version.ID ?? "player")}-${String(version["Game code"] ?? index)}-${index}`}
              version={version}
              fallbackVersions={versions}
            />
          ))}
        </section>
      ) : (
        <section className="catalog-result">
          <div className="empty-state">
            <strong>Sin versiones disponibles</strong>
            La API no devolvió versiones para este nombre.
          </div>
        </section>
      )}

      <p className="footnote">
        Fuente:{" "}
        <a
          href="https://github.com/Zpidero/InazumaEleven_API"
          rel="noreferrer"
          target="_blank"
        >
          Inazuma Eleven VR API
        </a>
        . Los datos agregados identifican como fuentes la base oficial Zukan,
        Inazuma Eleven Wiki (CC BY-SA 3.0) y una hoja comunitaria de cálculo.
      </p>
    </main>
  );
}

function PlayerVersion({
  version,
  fallbackVersions,
}: {
  version: ApiRecord;
  fallbackVersions: ApiRecord[];
}) {
  const image = getPlayerImage(version, fallbackVersions);
  const techniques = Array.isArray(version.Techniques)
    ? version.Techniques.filter(
        (technique): technique is ApiRecord =>
          typeof technique === "object" &&
          technique !== null &&
          !Array.isArray(technique),
      )
    : [];
  const teams = Array.isArray(version.Teams)
    ? version.Teams.filter(
        (team): team is string =>
          typeof team === "string" && Boolean(team.trim()),
      )
    : [];

  return (
    <article className="player-version">
      <div className="player-portrait">
        {image ? (
          <Image
            alt={`Imagen proporcionada por la API de ${String(version.Name ?? "jugador")}`}
            className="player-image"
            height={420}
            src={image}
            unoptimized
            width={320}
          />
        ) : (
          <div className="portrait-placeholder">SIN IMAGEN EN LA API</div>
        )}
      </div>
      <div className="player-version-content">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">VERSIÓN POR JUEGO</p>
            <h2>{String(version.Game ?? "Videojuego sin especificar")}</h2>
          </div>
          <span className="section-code">
            ID {typeof version.ID === "number" ? version.ID : "—"}
          </span>
        </div>
        <dl className="player-facts">
          {[
            ["POSICIÓN", version.Position],
            ["ELEMENTO", version.Element],
            ["EQUIPO", version.Team],
            ["CÓDIGO", version["Game code"]],
          ]
            .filter((fact): fact is [string, string | number] =>
              typeof fact[1] === "string" || typeof fact[1] === "number",
            )
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
        {teams.length > 0 && (
          <p className="player-teams">
            EQUIPOS: <span>{teams.join(" · ")}</span>
          </p>
        )}
        <h3 className="data-subheading">ESTADÍSTICAS OFICIALES · NIVEL 50</h3>
        <div className="stats-grid">
          {publicStats.map((stat) => {
            const value = version[stat];
            return typeof value === "number" ? (
              <div className="stat-cell" key={stat}>
                <span>{stat}</span>
                <b>{value}</b>
              </div>
            ) : null;
          })}
        </div>
        {techniques.length > 0 && (
          <>
            <h3 className="data-subheading">
              TÉCNICAS APRENDIDAS · {techniques.length}
            </h3>
            <ul className="technique-list">
              {techniques.slice(0, 8).map((technique, index) => (
                <li
                  key={`${String(technique.Name ?? "technique")}-${String(technique.Form ?? "")}-${index}`}
                >
                  <span>{String(technique.Name ?? "Técnica")}</span>
                  <small>
                    {[technique.Type, technique.Element, technique.Form]
                      .filter(
                        (part): part is string =>
                          typeof part === "string" && Boolean(part),
                      )
                      .join(" · ")}
                  </small>
                </li>
              ))}
            </ul>
          </>
        )}
        {typeof version.Viewer === "string" &&
          version.Viewer.startsWith("https://") && (
            <a
              className="external-link"
              href={version.Viewer}
              rel="noreferrer"
              target="_blank"
            >
              ABRIR VISOR 3D OFICIAL ↗
            </a>
          )}
      </div>
    </article>
  );
}
