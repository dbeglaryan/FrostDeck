// ---------------------------------------------------------------------------
// FrostDeck  -  Route Fallback (shown while the code of a page is loading)
// ---------------------------------------------------------------------------
//
// Stays inside the layout and has no dependencies, because its whole job is to
// be there already.

export function RouteFallback(): React.ReactElement {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <p className="fr-busy" role="status">
        Opening the page
      </p>
    </div>
  )
}
