import Link from "next/link";

export default function StatsPage() {
  return (
    <main className="game-shell catalog-page">
      <Link className="catalog-back" href="/">
        ← VOLVER AL CENTRO
      </Link>
      <p className="eyebrow">DATOS DE JUGADORES · NIVEL 50</p>
      <h1>ESTADÍSTICAS</h1>
      <p className="catalog-intro">
        La API no ofrece un catálogo global de estadísticas. Los valores
        Power, Control, Technique, Pressure, Physical, Agility, Intelligence
        y Total vienen en la ficha de cada jugador.
      </p>
      <Link className="pixel-button stats-link" href="/players">
        BUSCAR JUGADOR <span aria-hidden="true">▶</span>
      </Link>
      <p className="footnote">
        Los valores del proveedor son datos de nivel 50 y no se usan
        automáticamente como estadísticas de equilibrio de las cartas.
      </p>
    </main>
  );
}
