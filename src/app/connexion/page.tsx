import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/app/action-form";
import { isLoggedIn } from "@/lib/session";
import { loginAction } from "./actions";

export const metadata: Metadata = { title: "Connexion" };

/** Lumière venant de la gauche : chaque sommet a un versant clair et un versant dans l'ombre. */
const Scene = () => (
  <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="ciel" x2="0" y2="1"><stop stopColor="#8fc6d6" /><stop offset=".7" stopColor="#f6ead0" /></linearGradient>
      <linearGradient id="brume" x2="0" y2="1"><stop stopColor="#eaf0e6" stopOpacity="0" /><stop offset="1" stopColor="#eaf0e6" stopOpacity=".85" /></linearGradient>
    </defs>
    <path fill="url(#ciel)" d="M0 0h1600v1000H0z" /><circle cx="560" cy="250" r="62" fill="#fff6d6" />
    <path fill="#a9c9cc" d="M0 620 130 520l90 60 150-170 120 130 90-60 160 150 170-190 130 120 110-90 160 170 120-110 170 130v440H0z" />
    <path fill="#f7faf7" d="m560 760 170-190 60 20 130-190 50 20 110-170 34 30 46-60 96 130 50 10 104 170 70 30 120 200v240H560z" />
    <path fill="#8eb0bb" d="m1160 220 96 130 50 10 104 170 70 30 120 200v240H1100l80-190-60-110 70-120-50-90z" />
    <path fill="#c4d8db" d="m1080 250 34 30-20 110 30 90-70 120 20 120-90 160-60-10 60-160-20-110 70-130-10-110z" />
    <path fill="#5f8791" d="m1256 350 50 10 104 170 70 30 120 200v240h-330l70-150-50-120 40-130z" />
    <path fill="url(#brume)" d="M0 560h1600v240H0z" />
    <path fill="#3f7a69" d="M0 730c150-60 260-20 400-60s260 30 420 60 270-70 440-40 230 20 340-20v330H0z" />
    <path fill="#245a4a" d="M0 830c200-70 380 10 560 0s330-80 540-30 320 20 500-30v230H0z" />
    <g fill="#143d33">
      <path d="M0 920c260-60 520 20 800-10s560-40 800 10v80H0z" />
      {[[70, 1.3], [160, 1], [1010, .9], [1090, 1.25], [1180, 1], [1330, 1.5], [1430, 1.15], [1530, 1.6]].map(([x, s]) =>
        <path key={x} transform={`translate(${x} 935) scale(${s})`} d="m0-130 22 42-10-3 22 38-12-3 26 46H6V8H-6v-18h-42l26-46-12 3 22-38-10 3z" />)}
    </g>
  </svg>
);

export default async function Login() {
  if (await isLoggedIn()) redirect("/");
  return (
    <div className="login">
      <Scene />
      <div>
        <h1>Mes sorties</h1>
        <p className="muted">Ton carnet de montagne, sur la carte.</p>
        <ActionForm action={loginAction} label="Se connecter" busy="Connexion…">
          <label>Mot de passe <input type="password" name="password" autoComplete="current-password" required /></label>
        </ActionForm>
      </div>
    </div>
  );
}
