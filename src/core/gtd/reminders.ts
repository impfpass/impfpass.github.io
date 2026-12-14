import { TG } from "@/texts";
import {
  remindersFor as remindersWith,
  type Reminder,
  type RemindersInput,
} from "../reminders/reminders";

/** Eine Erinnerung für die GTD-App; die Berechnung steht in `../reminders`. */
export type GtdReminder = Reminder;

/** Alle bekannten Erinnerungen einer Person mit den Texten für die GTD-App. */
export function remindersFor(input: RemindersInput): GtdReminder[] {
  return remindersWith(input, TG.gtd);
}
