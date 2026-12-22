import { act, screen } from "@testing-library/react";
import { renderWithData, seed, testPerson } from "@/test/helpers";
import { usePersonTexts } from "./usePersonTexts";

function Title() {
  return <p>{usePersonTexts().overview.discuss.title}</p>;
}

it("die Texte richten sich nach dem Alter des angezeigten Profils", async () => {
  await seed({
    persons: [
      testPerson(),
      testPerson({ id: "p2", name: "Anna", birthDate: "2012-12-22" }),
      testPerson({ id: "p3", name: "Ben", birthDate: "2011-12-22" }),
    ],
  });
  const { data } = await renderWithData(<Title />, "/", {
    today: "2026-12-22",
  });
  expect(screen.getByText("Mit dem Arzt besprechen")).toBeTruthy();

  await act(() => data().actions.selectPerson("p2"));
  expect(screen.getByText("In der Kinderarztpraxis besprechen")).toBeTruthy();

  await act(() => data().actions.selectPerson("p3"));
  expect(screen.getByText("In der Arztpraxis besprechen")).toBeTruthy();
});
