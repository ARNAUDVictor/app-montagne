import { ActionForm } from "@/app/action-form";
import { shotAction } from "@/app/actions";
import { fmtM } from "@/lib/format";
import { compass, range, signed, type Shot } from "@/lib/shots";
import { plural } from "@/lib/state";

/** L'essentiel du tir en une ligne : « Touché, à 208 m, 1 coup, Tikka ». */
export const shotLine = (s: Shot) => [
  s.hit === null ? null : s.hit ? "Touché" : "Manqué", s.flight && `à ${fmtM(range(s.flight))}`, s.rounds && plural(s.rounds, "coup", "coups"), s.weapon,
].filter(Boolean).join(", ").replace(/^à/, "Tir à");

/** Le tir, sur la fiche du point qui le porte : celui de l'animal, ou le point de tir s'il n'a pas d'animal relié. */
export function ShotDetails({ shot: s }: { shot: Shot }) {
  const f = s.flight;
  return (
    <details className="shot-info">
      <summary>Détails du tir</summary>
      {f ? <dl>
        <div><dt>Distance de tir</dt><dd>{fmtM(range(f))}</dd></div>
        <div><dt>Distance horizontale</dt><dd>{fmtM(f.distanceM)}</dd></div>
        <div><dt>Dénivelé</dt><dd>{f.riseM === null ? "–" : `${signed(f.riseM)} m`}</dd></div>
        <div><dt>Angle</dt><dd>{f.angleDeg === null ? "–" : `${signed(f.angleDeg)}°`}</dd></div>
        <div><dt>Direction</dt><dd>{compass(f.bearingDeg)}</dd></div>
        <div><dt>Altitude du tireur</dt><dd>{fmtM(s.from.altM)}</dd></div>
        <div><dt>Altitude de l'animal</dt><dd>{fmtM(s.to!.altM)}</dd></div>
      </dl> : <p className="muted">Ajoute le point de l'animal pour voir la distance, le dénivelé et l'angle.</p>}
      <ActionForm action={shotAction.bind(null, s.id)} label="Enregistrer" busy="…">
        <label>Résultat<select name="hit" key={`h${s.hit}`} defaultValue={s.hit === null ? "" : s.hit ? "touche" : "manque"}><option value="">Non précisé</option><option value="touche">Touché</option><option value="manque">Manqué</option></select></label>
        <label>Arme<input name="weapon" key={`w${s.weapon}`} defaultValue={s.weapon ?? ""} maxLength={64} list="armes" autoComplete="off" /></label>
        <label>Coups<input name="rounds" key={`r${s.rounds}`} defaultValue={s.rounds ?? ""} type="number" inputMode="numeric" min={1} max={99} /></label>
      </ActionForm>
      {f && <p className="muted">Calculé entre les deux points, à quelques mètres près : un souvenir, pas un réglage d'arme.{f.riseM === null && " Sans altitude sur les deux points, la distance est à plat."}</p>}
    </details>
  );
}
