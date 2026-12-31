"use client";

import { useEffect, type MouseEvent as Klick } from "react";

/** Zwei Tipps so kurz nacheinander an derselben Stelle sind ein Doppeltipp. */
const DOPPELTIPP_MS = 500;
const DOPPELTIPP_PX = 40;

type Tipp = { x: number; y: number; um: number };

let letzter: Tipp | null = null;
let davor: Tipp | null = null;

/** Vor allen Knöpfen. Tastatur und Vorleseprogramm haben keine Stelle und zählen nie. */
function merke(event: MouseEvent) {
  if (event.detail === 0) return;
  davor = letzter;
  letzter = { x: event.clientX, y: event.clientY, um: event.timeStamp };
}

/**
 * Merkt sich die Tipps für die ganze App. Der erste Tipp eines Doppeltipps kann auf der
 * Seite davor liegen: "Diese Stelle neu spielen" führt sofort zu den Antworten (E96).
 */
export function MerktTipps() {
  useEffect(() => {
    addEventListener("click", merke, true);
    return () => removeEventListener("click", merke, true);
  }, []);
  return null;
}

/**
 * Ist das der zweite Tipp eines Doppeltipps? Nach dem ersten liegt schon etwas anderes
 * unter dem Finger. Eine Antwort lässt sich im Gespräch nicht zurücknehmen (E96).
 */
export function istDoppeltipp(event: Klick): boolean {
  return (
    event.detail > 0 &&
    davor !== null &&
    event.timeStamp - davor.um < DOPPELTIPP_MS &&
    Math.hypot(event.clientX - davor.x, event.clientY - davor.y) < DOPPELTIPP_PX
  );
}
