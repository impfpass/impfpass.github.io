import { DEFAULT_ANSWERS, type Person } from "../model";
import { activePerson } from "./active";

const person = (id: string, createdAt: string): Person => ({
  id,
  name: id,
  birthDate: "1970-01-01",
  answers: DEFAULT_ANSWERS,
  createdAt,
});

const anna = person("anna", "2026-12-02T10:00:00.000Z");
const ben = person("ben", "2026-12-01T10:00:00.000Z");
const carl = person("carl", "2026-12-03T10:00:00.000Z");

it("zeigt die gewählte Person", () => {
  expect(activePerson([anna, ben, carl], "carl")).toBe(carl);
});

it("mit unbekannter Kennung die zuerst angelegte", () => {
  expect(activePerson([anna, ben, carl], "weg")).toBe(ben);
});

it("ohne Kennung die zuerst angelegte", () => {
  expect(activePerson([anna, carl, ben], undefined)).toBe(ben);
});

it("ohne Personen null", () => {
  expect(activePerson([], "anna")).toBeNull();
});
