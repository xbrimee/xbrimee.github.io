// English lives in index.html. French is here, under the same keys.
const FR = {
  title: "Noah Temeharo, développeur web et mobile",
  work: "Projets", contact: "Contact", main: "Navigation", language: "Langue",
  who: "Développeur web et mobile, de Huahine, une petite île de Polynésie française.",
  want: "Je cherche un stage, du 5\u00a0avril au 21\u00a0mai\u00a02027.",
  study: "Étudiant en troisième année d’informatique à l’université de la Polynésie française.",
  code: "Code sur GitHub",
  feuillet: "Une librairie en ligne, et l’outil qui sert à la gérer. Nous étions trois, et j’ai construit toute l’interface.",
  feuilletTech: "React, TypeScript, Express, MongoDB. Testé avec Vitest et Playwright.",
  feuilletAlt: "La page d’accueil de Feuillet : un livre ouvert au soleil, et le nom de la librairie en grand.",
  feuilletAlt2: "La même page sur un téléphone.",
  grynd: "Un carnet de musculation pour Android qui marche sans réseau. À chaque record battu, il prévient avant la série suivante.",
  gryndTech: "Java, Android SDK, SQLite. Testé avec JUnit et Espresso. Fait à deux, 106 des 193 commits sont de moi.",
  gryndAlt1: "Une séance en cours dans Grynd, série par série.",
  gryndAlt2: "Un nouveau record, annoncé pendant la séance.",
  gryndAlt3: "La progression sur un exercice, en courbe.",
  wyck: "Un bot de trading qui joue avec de l’argent fictif et m’écrit tous les matins.",
  wyck2: "Testé sur sept ans de données passées, il gagne 44\u00a0% par an. Sa pire chute est de 54\u00a0%, contre 77\u00a0% pour le Bitcoin.",
  wyckTech: "Python sans dépendance, GitHub Actions. Testé en walk-forward.",
  wyckAlt: "Sept ans de test : Wyck finit au-dessus du Bitcoin, avec des chutes moins fortes.",
  lock: "Un nouveau fond d’écran Windows chaque jour, sur le bureau et l’écran de verrouillage. Il s’installe en un double-clic.",
  lockTech: "PowerShell, API Windows. Testé avec Pester. Open source, licence MIT.",
  lockAlt: "Un écran de verrouillage Windows : une Porsche peinte, la nuit, au-dessus des lumières d’une ville.",
  chaze: "Je vends des plats faits maison à Huahine. Ce site, encore en chantier, prendra les commandes sans jamais vendre deux fois le même plat.",
  chaze2: "Mon test préféré envoie 30 commandes au même instant pour 20 plats. 20 passent, 10 sont refusées.",
  chazeTech: "TypeScript, React, Hono, PostgreSQL. Testé avec Vitest.",
  chazeAlt: "Trente commandes pour vingt plats : vingt points pleins, dix points vides.",
  look: "Je cherche un stage en développement web ou mobile, du 5\u00a0avril au 21\u00a0mai\u00a02027. Je parle français, et anglais niveau B2.",
  cv: "Mon CV", back: "Revenir en haut", close: "Fermer", shot: "Capture d’écran", song: "La chanson", whole: "Mon passage préféré, sur YouTube",
  play: "Écouter", pause: "Pause", loading: "Écoute…", failed: "Musique indisponible", network: "Apple ne répond pas, réessayer", output: "Aucune sortie audio, réessayer",
  animate: "Animer", freeze: "Figer",
};
const EN = { title: document.title, close: "Close", song: "The song", play: "Play", pause: "Pause", loading: "Loading", failed: "Music unavailable", network: "Apple is not answering, retry", output: "No sound output, retry", animate: "Animate", freeze: "Freeze" };

// data-t is the text, data-label the aria-label, data-alt the alternative text of an image.
const KINDS = [
  ["t", (e) => e.textContent, (e, v) => (e.textContent = v)],
  ["label", (e) => e.getAttribute("aria-label"), (e, v) => e.setAttribute("aria-label", v)],
  ["alt", (e) => e.alt, (e, v) => (e.alt = v)],
];
for (const [k, read] of KINDS) for (const e of document.querySelectorAll(`[data-${k}]`)) EN[e.dataset[k]] ??= read(e);

let words = EN;
export const say = (key) => words[key];
export function speak(language) {
  words = language === "fr" ? FR : EN;
  document.documentElement.lang = language;
  document.title = words.title;
  for (const [k, , write] of KINDS) for (const e of document.querySelectorAll(`[data-${k}]`)) write(e, words[e.dataset[k]]);
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === language);
}
