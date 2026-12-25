import { missionssatz } from "@/lib/labels";

/** Die Mission als ganzer Wenn-Dann-Satz, auf der Startseite und unter Missionen. */
export function Missionssatz(mission: { trigger: string; location: string; action: string }) {
  const { wenn, bei, dann } = missionssatz(mission);
  return (
    <p>
      <strong>Wenn</strong> {wenn} <strong>{bei.wort}</strong> {bei.ort}, <strong>dann</strong> {dann}
    </p>
  );
}
