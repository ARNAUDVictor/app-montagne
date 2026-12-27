import { and, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { animalIcon, ANIMALS } from "@/lib/animals";
import { db } from "@/lib/db";
import { activities, points } from "@/lib/db/schema";
import { fmtM } from "@/lib/format";
import { rate, season, shotsOf, summary, type Tally } from "@/lib/shots";

const cells = (t: Tally) => <><td data-l="Tirs">{t.shots}</td><td data-l="Coups">{t.rounds || "–"}</td><td data-l="Touchés">{t.judged ? t.hits : "–"}</td><td data-l="Réussite">{rate(t)}</td></>;
const head = (first: string) => <thead><tr><th>{first}</th><th>Tirs</th><th>Coups</th><th>Touchés</th><th>Réussite</th></tr></thead>;

/** Les tirs, une saison de chasse à la fois. */
export async function Hunting({ asked, href }: { asked: number; href: (season: string) => string }) {
  const rows = await db().select({ point: points, startedAt: activities.startedAt }).from(points)
    .innerJoin(activities, eq(activities.id, points.activityId))
    .where(and(eq(activities.sport, "chasse"), inArray(points.kind, ["tir", "animal"]))).orderBy(points.id);
  const bySeason = Map.groupBy(rows, (r) => season(r.startedAt));
  const seasons = [...bySeason.keys()].filter((y) => bySeason.get(y)!.some((r) => r.point.kind === "tir")).sort((a, b) => b - a);
  if (!seasons.length) return <section className="card"><h2>Tirs</h2><p className="muted">Ajoute un point de tir à une sortie de chasse pour voir tes statistiques de la saison.</p></section>;
  const year = seasons.includes(asked) ? asked : seasons[0];
  const s = summary(shotsOf(bySeason.get(year)!.map((r) => r.point)));
  return (
    <section className="card hunting">
      <h2>Tirs de la saison {year}-{year + 1}</h2>
      {seasons.length > 1 && <ul className="filters" aria-label="Saison">{seasons.map((y) => (
        <li key={y}><Link href={href(String(y))} scroll={false} aria-current={y === year ? "true" : undefined}>{y}-{y + 1}</Link></li>
      ))}</ul>}
      <dl className="figures">
        <div><dt>Tirs</dt><dd>{s.shots}</dd></div>
        <div><dt>Coups</dt><dd>{s.rounds || "–"}</dd></div>
        <div><dt>Réussite</dt><dd>{rate(s)}</dd></div>
        <div><dt>Distance moyenne</dt><dd>{fmtM(s.averageM)}</dd></div>
        <div><dt>Plus longue</dt><dd>{fmtM(s.longestM)}</dd></div>
      </dl>
      <p className="muted">{s.judged < s.shots && `Réussite sur ${s.judged} des ${s.shots} tirs, ceux dont le résultat est saisi. `}{s.measured < s.shots && `Distances sur ${s.measured} des ${s.shots} tirs, ceux dont l'animal a son point.`}</p>
      <table>{head("Animal")}<tbody>{s.byAnimal.map(({ key, ...t }) => (
        <tr key={key ?? ""}><td>{key && <img className="animal" src={animalIcon(key)} alt="" />}{key ? ANIMALS[key] : "Non précisé"}</td>{cells(t)}</tr>
      ))}</tbody></table>
      {s.byWeapon.some((w) => w.key !== null) && <table>{head("Arme")}<tbody>{s.byWeapon.map(({ key, name, ...t }) => <tr key={key ?? ""}><td>{name ?? "Non précisée"}</td>{cells(t)}</tr>)}</tbody></table>}
    </section>
  );
}
