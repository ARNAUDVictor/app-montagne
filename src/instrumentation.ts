/** Au démarrage du serveur : met la base à jour, puis programme la synchronisation. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { start } = await import("./lib/start");
  await start();
}
