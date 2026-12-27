const PATHS = {
  carte: "M9 4 3 6.5v13L9 17l6 2.5 6-2.5V4l-6 2.5zM9 4v13M15 6.5v13",
  dashboard: "M4 20h16M6.5 16v-4M12 16V5M17.5 16V9",
  importer: "M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19.5h16",
  sortir: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9",
  retour: "m14 6-6 6 6 6",
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;

/** Le sommet enneigé, repris par l'icône de l'onglet et de l'écran d'accueil. */
export const Logo = ({ size }: { size?: number }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
    <path d="M1 27 12.500 7 18 16.500 21 12l10 15z" fill="#ffd02e" /><path d="M12.500 7 18 16.500l-2.200 3.300L12 27H31L21 12l-3 4.500z" fill="#e0a800" />
    <path d="m12.500 7-4.300 7.500 2.600 1.600 1.900-1.600 2 2 2-1.400z" fill="#fff" />
  </svg>
);
