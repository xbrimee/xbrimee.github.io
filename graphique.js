// Graphique de Wyck : valeur de 1 000 $ placés, Wyck contre le Bitcoin seul.
// Échelle logarithmique, une seule échelle, noms au bout des courbes, bulle au survol.
(function () {
  const boite = document.getElementById("courbe");
  if (!boite) return;
  const D = JSON.parse(document.getElementById("donnees-wyck").textContent);
  const NS = "http://www.w3.org/2000/svg";
  const n = D.t.length;
  const series = [
    { cle: "wyck", nom: "Wyck", classe: "s-wyck" },
    { cle: "btc", nom: "Bitcoin seul", classe: "s-btc" },
  ];
  const euros = (v) => Math.round(v).toLocaleString("fr-FR") + " $";
  const mois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  const tous = D.wyck.concat(D.btc);
  const bas = Math.log(400), haut = Math.log(Math.max(...tous) * 1.15);
  const graduations = [500, 1000, 2000, 5000, 10000, 20000].filter((v) => Math.log(v) < haut);

  function el(nom, attrs, parent) {
    const e = document.createElementNS(NS, nom);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function dessiner() {
    boite.replaceChildren();
    const L = boite.clientWidth;
    const petit = L < 600;
    const H = petit ? 300 : 440;
    const m = { g: petit ? 48 : 64, d: petit ? 112 : 132, h: 16, b: 34 };
    const x = (i) => m.g + (i / (n - 1)) * (L - m.g - m.d);
    const y = (v) => m.h + (1 - (Math.log(v) - bas) / (haut - bas)) * (H - m.h - m.b);

    const svg = el("svg", { width: L, height: H, viewBox: `0 0 ${L} ${H}`, role: "img",
      "aria-label": `Valeur de 1 000 dollars placés : Wyck finit à ${euros(D.fin.wyck)}, le Bitcoin seul à ${euros(D.fin.btc)}.` }, boite);

    // Grille et graduations
    for (const v of graduations) {
      el("line", { x1: m.g, x2: L - m.d, y1: y(v), y2: y(v), class: "grille" }, svg);
      el("text", { x: m.g - 10, y: y(v) + 4, class: "axe", "text-anchor": "end" }, svg).textContent =
        v >= 1000 ? v / 1000 + " k$" : v + " $";
    }
    let annee = null;
    D.t.forEach((t, i) => {
      const a = new Date(t).getUTCFullYear();
      if (a !== annee) {
        if (annee !== null && (!petit || a % 2 === 0)) {
          el("text", { x: x(i), y: H - 10, class: "axe", "text-anchor": "middle" }, svg).textContent = a;
        }
        annee = a;
      }
    });

    // Courbes (Bitcoin dessous, Wyck dessus) et noms au bout
    for (const s of series.slice().reverse()) {
      const d = D[s.cle].map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join("");
      el("path", { d, class: "courbe " + s.classe }, svg);
      const fin = D[s.cle][n - 1];
      const t = el("text", { x: L - m.d + 12, y: y(fin) + 4, class: "nom-courbe" }, svg);
      t.textContent = s.nom;
      el("tspan", { x: L - m.d + 12, dy: 17, class: "val-courbe" }, t).textContent = euros(fin);
    }

    // Survol : ligne verticale, deux points, une bulle
    const guide = el("line", { y1: m.h, y2: H - m.b, class: "guide" }, svg);
    const points = series.map((s) => el("circle", { r: 5, class: "pt " + s.classe }, svg));
    const zone = el("rect", { x: m.g, y: 0, width: L - m.g - m.d, height: H, fill: "transparent" }, svg);
    const bulle = document.createElement("div");
    bulle.className = "bulle-courbe";
    boite.appendChild(bulle);

    const montrer = (i) => {
      const px = x(i);
      guide.setAttribute("x1", px); guide.setAttribute("x2", px);
      series.forEach((s, k) => { points[k].setAttribute("cx", px); points[k].setAttribute("cy", y(D[s.cle][i])); });
      bulle.innerHTML = `<b>${mois.format(new Date(D.t[i]))}</b>` +
        series.map((s) => `<span><i class="${s.classe}"></i>${s.nom}<em>${euros(D[s.cle][i])}</em></span>`).join("");
      const gauche = Math.min(Math.max(px + 14, 0), L - bulle.offsetWidth - 4);
      bulle.style.left = (px + 14 + bulle.offsetWidth > L - 4 ? px - 14 - bulle.offsetWidth : gauche) + "px";
      const dessus = y(D.wyck[i]) - bulle.offsetHeight - 12;
      bulle.style.top = (dessus >= 0 ? dessus : y(Math.min(D.wyck[i], D.btc[i])) + 14) + "px";
      boite.classList.add("survol");
    };
    const cacher = () => boite.classList.remove("survol");
    zone.addEventListener("pointermove", (e) => {
      const b = svg.getBoundingClientRect();
      const i = Math.round(((e.clientX - b.left - m.g) / (L - m.g - m.d)) * (n - 1));
      montrer(Math.max(0, Math.min(n - 1, i)));
    });
    zone.addEventListener("pointerleave", cacher);
  }

  dessiner();
  let attente;
  new ResizeObserver(() => { clearTimeout(attente); attente = setTimeout(dessiner, 80); }).observe(boite);
})();
