/** Résultat d'un formulaire, affiché sous son bouton. */
export type Report = { message: string; errors: string[] };
export type State = Report | null;
export const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
