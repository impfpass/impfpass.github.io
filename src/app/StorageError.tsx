import { T } from "@/texts";

/**
 * Ohne Speicher oder mit veraltetem Stand (`stale`) lässt sich nichts
 * bedienen; die Seite sagt nur, was zu tun ist.
 */
export function StorageError({ stale = false }: { stale?: boolean }) {
  const E = T.storageError;
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 p-6">
      <p className="text-muted-foreground">{T.app.name}</p>
      <h1 className="text-2xl font-semibold">
        {stale ? E.staleTitle : E.title}
      </h1>
      <p role="alert">{stale ? E.staleText : E.text}</p>
    </main>
  );
}
