"use client";

import { useRef, useState } from "react";

/** Vignette qui s'ouvre en plein écran, sans quitter la fiche. */
export function Photo({ id, name }: { id: number; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="shot" aria-label={`Agrandir ${name}`} onClick={() => { setOpen(true); dialog.current?.showModal(); }}>
        <img src={`/photos/${id}`} alt={name} loading="lazy" />
      </button>
      <dialog ref={dialog} className="viewer" aria-label={name} onClose={() => setOpen(false)}>
        {open && <img src={`/photos/${id}`} alt={name} />}
        <div><a href={`/photos/${id}?original`} target="_blank">Photo d'origine</a><button type="button" autoFocus onClick={() => dialog.current?.close()}>Fermer</button></div>
      </dialog>
    </>
  );
}
