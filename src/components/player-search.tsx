"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export function PlayerSearch({ names }: { names: string[] }) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const matches = term
      ? names.filter((name) => name.toLocaleLowerCase().includes(term))
      : names;
    return matches.slice(0, 40);
  }, [names, query]);
  const term = query.trim();
  const totalMatches = term
    ? names.filter((name) => name.toLocaleLowerCase().includes(term)).length
    : names.length;

  return (
    <div className="player-search">
      <label className="search-label" htmlFor="player-query">
        BUSCA POR NOMBRE
      </label>
      <input
        autoComplete="off"
        className="pixel-input"
        id="player-query"
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Ej. Mark Evans"
        type="search"
        value={query}
      />
      <p className="search-summary" aria-live="polite">
        {term
          ? `${totalMatches} resultados · mostrando hasta 40`
          : `${names.length} nombres disponibles · empieza a escribir`}
      </p>
      {results.length > 0 ? (
        <div className="record-list">
          {results.map((name, index) => (
            <Link
              className="record-row player-result"
              href={`/players/${encodeURIComponent(name)}`}
              key={`${name}-${index}`}
            >
              <span className="record-number">
                {String(index + 1).padStart(3, "0")}
              </span>
              <span className="record-name">{name}</span>
              <span className="record-meta">VER VERSIONES ↗</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="empty-state">No se encontraron jugadores con ese nombre.</p>
      )}
    </div>
  );
}
