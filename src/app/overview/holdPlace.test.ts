import { holdPlace } from "./holdPlace";

// Mit gerolltem Fenster prüft es DiscussSection.test.tsx. In der App rollt der
// Inhalt im Rahmen, und dessen scroll-Ereignis steigt nicht auf.
it("im Rahmen schließt sich der Abstand über der Karte beim Rollen des Inhalts", () => {
  document.body.innerHTML = `<div data-page-scroller><div id="card"><button></button></div></div>`;
  onTestFinished(() => {
    document.body.innerHTML = "";
  });
  const scroller = document.querySelector("[data-page-scroller]")!;
  const card = document.querySelector<HTMLElement>("#card")!;
  const button = card.querySelector("button")!;
  // 100 px darüber sind verschwunden, die Seite steht schon ganz oben.
  let y = 0;
  Object.defineProperty(scroller, "scrollTop", {
    get: () => y,
    set: (to: number) => {
      y = Math.max(0, to);
    },
  });
  button.getBoundingClientRect = () =>
    new DOMRect(0, 200 + (parseFloat(card.style.marginTop) || 0) - y, 300, 50);

  const stop = holdPlace(card, button, 300);
  expect(card.style.marginTop).toBe("100px");
  expect(button.getBoundingClientRect().top).toBe(300);

  y = 40;
  scroller.dispatchEvent(new Event("scroll"));
  expect(card.style.marginTop).toBe("60px");
  y = 120;
  scroller.dispatchEvent(new Event("scroll"));
  expect(card.style.marginTop).toBe("");
  stop();
});
