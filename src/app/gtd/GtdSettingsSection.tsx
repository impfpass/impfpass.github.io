import { useState, type FormEvent } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { gtdAddress, normalizeGtdAddress } from "@/core/formats/gtd";
import type { Settings } from "@/core/model";
import { T, TG } from "@/texts";
import { useAppData } from "../data/AppData";
import { LINK_CLASS } from "../settings/Section";
import { GtdConnectionSection } from "./GtdConnection";

function GtdForm() {
  const { settings, actions } = useAppData();
  const [address, setAddress] = useState(settings.gtdUrl ?? "");
  const [invalid, setInvalid] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const normalized = normalizeGtdAddress(address);
    if (normalized === "invalid") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    try {
      await actions.updateSettings((s) => {
        // Ohne Adresse fehlt das Feld ganz, statt leer zu sein. Das Ziel steht
        // ab jetzt ausdrücklich da: Bisher folgte es vielleicht nur aus der
        // Adresse, und ohne sie verschwände dieses Formular beim Leeren des
        // Feldes.
        const next: Settings = { ...s, reminderTarget: "gtd" };
        if (normalized === null) delete next.gtdUrl;
        else next.gtdUrl = normalized;
        return next;
      });
      setAddress(normalized ?? "");
      setMessage(T.settings.saved);
    } catch {
      setMessage(T.common.saveFailed);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="settings-gtd">{TG.settings.address}</Label>
        <Input
          id="settings-gtd"
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={
            invalid ? "settings-gtd-error" : "settings-gtd-help"
          }
        />
        {invalid && (
          <p id="settings-gtd-error" className="text-destructive">
            {TG.settings.invalid}
          </p>
        )}
        <p id="settings-gtd-help" className="text-muted-foreground">
          {TG.settings.help}
        </p>
      </div>
      <Button type="submit" variant="outline">
        {TG.settings.save}
      </Button>
      {message && <p role="status">{message}</p>}
      {gtdAddress(settings) && (
        <Link href="/gtd" className={LINK_CLASS}>
          {TG.settings.open}
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
      )}
    </form>
  );
}

/**
 * Verbindung und Adresse der Übergabe im Abschnitt „Erinnerungen“ der
 * Einstellungen, wenn „GTD“ das Ziel ist. Beides erscheint erst nach dem
 * Laden (`ready`),
 * sonst stünde die gespeicherte Adresse nicht im Feld; `resetKey` baut das
 * Adressformular nach einer Wiederherstellung neu auf. An der Verbindung kommt
 * nichts aus einer Sicherung.
 */
export function GtdSettingsSection({
  ready,
  resetKey,
}: {
  ready: boolean;
  resetKey: number;
}) {
  return ready ? (
    <>
      <GtdConnectionSection />
      <GtdForm key={resetKey} />
    </>
  ) : null;
}
