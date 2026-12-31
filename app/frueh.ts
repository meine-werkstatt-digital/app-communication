/**
 * Auf einem langsamen Gerät oder Netz steht die Seite da, bevor React bereit ist. Was in
 * dieser Zeit getippt wird, zählt trotzdem: Senden (E62) und Knöpfe im Training (E97).
 */
export const FRUEH = `addEventListener("submit",function(e){var f=e.target;if(f.hasAttribute("data-frueh")&&!f.bereit){e.preventDefault();e.stopImmediatePropagation();f.fruehGesendet=true}},true);addEventListener("click",function(e){var k=e.target.closest("button[data-frueh]");if(!k)return;if(window.fruehGetippt)fruehGetippt.removeAttribute("data-gemerkt");window.fruehGetippt=k;k.setAttribute("data-gemerkt","")},true)`;

type Fenster = Window & { fruehGetippt?: HTMLButtonElement };

/** Der Tipp ist angekommen. Gehört an den Anfang jedes Knopfs mit `data-frueh`. */
export function tippAngekommen() {
  const fenster = window as Fenster;
  fenster.fruehGetippt?.removeAttribute("data-gemerkt");
  fenster.fruehGetippt = undefined;
}

/**
 * Holt den letzten Tipp nach, den noch niemand bearbeitet hat. Steht der Knopf nicht mehr
 * da, gilt er nicht mehr: Dann hat die Seite inzwischen einen neueren Stand gezeigt.
 */
export function holeTippNach() {
  const knopf = (window as Fenster).fruehGetippt;
  if (knopf?.isConnected) knopf.click();
}
