import { dbName } from "./db";

/**
 * Was ein Tab gespeichert hat: eine Änderung, übernommene Profile oder eine
 * Sicherung, die alles ersetzt.
 */
const CHANGES = ["edited", "imported", "restored"] as const;
export type TabChange = (typeof CHANGES)[number];

export interface OtherTabs {
  /** Sagt den anderen Tabs, dass sie neu laden müssen. */
  tell(change: TabChange): void;
  close(): void;
}

/** Ohne andere Tabs, etwa weil der Browser keinen BroadcastChannel kennt. */
export const NO_TABS: OtherTabs = { tell: () => {}, close: () => {} };

/**
 * Verbindet die Tabs, die dieselbe Datenbank offen haben. `onChange` kommt nur
 * für Änderungen anderer Tabs.
 */
export function connectTabs(onChange: (change: TabChange) => void): OtherTabs {
  if (typeof BroadcastChannel === "undefined") return NO_TABS;
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(dbName());
  } catch {
    return NO_TABS;
  }
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    const change = CHANGES.find((c) => c === data);
    if (change) onChange(change);
  };
  return {
    tell: (change) => channel.postMessage(change),
    close: () => channel.close(),
  };
}
