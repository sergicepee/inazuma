type CollectorNavIconName = "team" | "explore" | "market" | "packs" | "sbc";

type CollectorNavIconProps = {
  name: CollectorNavIconName;
};

export function CollectorNavIcon({ name }: CollectorNavIconProps) {
  return (
    <svg
      aria-hidden="true"
      className="collector-nav-icon"
      focusable="false"
      fill="currentColor"
      shapeRendering="crispEdges"
      viewBox="0 0 24 24"
    >
      {name === "team" && (
        <>
          <path d="M9 2h6v2h2v6h-2v2H9v-2H7V4h2z" />
          <path d="M2 5h4v2h2v4H6v2H2v-2H0V7h2z" />
          <path d="M18 5h4v2h2v4h-2v2h-4v-2h-2V7h2z" />
          <path d="M8 13h8v2h2v7H6v-7h2z" />
          <path d="M0 15h2v-2h5v2h2v7H0z" />
          <path d="M17 15h2v-2h5v2h-1v7h-6z" />
        </>
      )}
      {name === "explore" && (
        <>
          <path d="M7 2h8v2h2v2h2v6h-2v2h-2v2H7v-2H5v-2H3V6h2V4h2z" />
          <path d="M7 6h8v2h2v4h-2v2H7v-2H5V8h2z" fill="#0c3474" />
          <path d="M7 8h4v2H7zm0 3h3v2H7z" />
          <path d="M15 14h2v2h2v2h2v2h2v2h-4v-2h-2v-2h-2v-2h-2z" />
        </>
      )}
      {name === "packs" && (
        <>
          <path d="M4 6h4V4h4V2h4v2h4v2h4v4h-2v10h-2v2H6v-2H4V10H2V8h2z" />
          <path d="M11 9h2v12h-2zM4 8h3v2H4zm13 0h3v2h-3z" fill="#0c3474" />
        </>
      )}
      {name === "market" && (
        <>
          <path d="M3 3h18v4H3zM2 9h20v12H2z" />
          <path d="M6 12h5v2H6zm0 4h12v2H6zm9-4h3v2h-3z" fill="#0c3474" />
          <path d="M6 3h2v4H6zm10 0h2v4h-2z" fill="#0c3474" />
        </>
      )}
      {name === "sbc" && (
        <>
          <path d="M6 2h12v2h4v10h-2v4h-4v2h-3v2h-2v-2H8v-2H4v-4H2V4h4z" />
          <path d="M8 5h8v2h3v7h-2v3h-3v2h-1v-2h-2v-2H8v-2H6V7h2z" fill="#0c3474" />
          <path d="M7 10h2v2h2v2h2v-2h2v-2h2v4h-2v2h-2v2h-2v-2H9v-2H7z" />
        </>
      )}
    </svg>
  );
}
