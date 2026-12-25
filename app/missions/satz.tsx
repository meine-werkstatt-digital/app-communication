import { missionssatz } from "@/lib/labels";
import { datum } from "@/lib/zeit";

/** Die Mission als ganzer Wenn-Dann-Satz, auf der Startseite und unter Missionen. */
export function Missionssatz(mission: {
  trigger: string;
  location: string;
  action: string;
  createdAt: Date;
}) {
  const { wenn, bei, dann } = missionssatz(mission);
  return (
    <>
      <p>
        <strong>Wenn</strong> {wenn} <strong>{bei.wort}</strong> {bei.ort}, <strong>dann</strong> {dann}
      </p>
      {/* "Morgen" im Auslöser sagt ohne diesen Tag später nichts mehr. */}
      <p className="muted">Angelegt am {datum(mission.createdAt)}</p>
    </>
  );
}
