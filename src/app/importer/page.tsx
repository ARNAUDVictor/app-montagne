import type { Metadata } from "next";
import { connection } from "next/server";
import { ActionForm } from "@/app/action-form";
import { syncAction } from "@/app/actions";
import { UploadForm } from "@/app/upload-form";
import { fmtDate } from "@/lib/format";
import { readSyncStatus, syncRunning } from "@/lib/garmin/auto";
import { requireLogin } from "@/lib/session";

export const metadata: Metadata = { title: "Importer" };

export default async function Import() {
  await connection();
  await requireLogin();
  const sync = await readSyncStatus();
  return (
    <div className="page narrow stack">
      <h1>Importer des sorties</h1>
      <section className="card">
        <h2>Depuis Garmin</h2>
        <p className="muted">{syncRunning() ? "Synchronisation Garmin en cours." : sync?.lastOkAt ? `Dernière synchronisation Garmin réussie : ${fmtDate(sync.lastOkAt)}.` : "Garmin n'a pas encore été synchronisé."}</p>
        {sync?.error && <p className="errors">Dernier essai{sync.lastRunAt && `, ${fmtDate(sync.lastRunAt)}`} : {sync.error}</p>}
        <ActionForm action={syncAction} label="Synchroniser Garmin" busy="Synchronisation…" />
      </section>
      <section className="card">
        <h2>Depuis des fichiers</h2>
        <p className="muted">FIT, GPX, ou l'archive ZIP de l'export Garmin, 100 Mo au plus à la fois. Une sortie déjà présente n'est pas ajoutée deux fois.</p>
        <UploadForm to="/envoi?type=sorties" label="Importer" busy="Import…">
          <input type="file" name="files" multiple accept=".fit,.gpx,.zip" aria-label="Fichiers FIT, GPX ou ZIP" />
        </UploadForm>
      </section>
    </div>
  );
}
