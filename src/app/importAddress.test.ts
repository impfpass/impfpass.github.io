import { expect, it } from "vitest";
import { importPageAddress } from "./importAddress";

it("die Adresse der PC-App folgt der Basis", () => {
  expect(importPageAddress("/")).toBe("impfpass.github.io/import/");
  expect(importPageAddress("/mein/")).toBe("impfpass.github.io/mein/import/");
});
