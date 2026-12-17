// Entry point: loads web-config.json + Database/, renders every section, then plays the intro.
import { $, $$, loadJSON, loadCollection, reveal } from "./utils.js";
import { initI18n, tr, onLangChange } from "./i18n.js";
import { createRain } from "./rain-bg.js";
import { stripRich } from "./richtext.js";
import { loadFrames } from "./ui-frames.js";
import { initCursor } from "./cursor.js";
import { initMenu, setBrand } from "./topbar.js";
import { initPortfolioMenu } from "./portfolio-menu.js";
import { runIntro } from "./intro/index.js";
import { renderFeatured, renderBlender, isFeatured } from "./sections/projects.js";
import { renderArtworks } from "./sections/artworks.js";
import { normalize as art2dModel } from "./art2d/model.js";
import { normalize as art3dModel } from "./art3d/model.js";
import { renderAbout, renderContact } from "./sections/about.js";

async function main() {
  initCursor();
  // image frames (assets/ui/) load alongside the config so panels/buttons are styled before they show
  const [config] = await Promise.all([loadJSON("web-config.json"), loadFrames()]);
  initI18n(config);
  // Portfolio dropdown: after initI18n (labels), before initMenu (phone menu)
  initPortfolioMenu($('#nav a[data-i18n="nav_portfolio"]'));

  const setTitle = () => { document.title = stripRich(tr(config.site?.pageTitle)) || document.title; };
  setTitle();
  onLangChange(setTitle);

  setBrand(config);
  const links = config.links || {};
  // "Other game projects" / "Other 2D Projects": the Video Games / 2D Artwork page unless a link is set
  const linkOr = (v, page) => (v && v.trim() && v.trim() !== "#" ? v.trim() : page);
  $("#otherExplore").href = linkOr(links.otherProjects, "games.html");
  $("#otherArtExplore").href = linkOr(links.artworks, "art2d.html");
  // Read CV: the PDF opens in a new tab (the browser's own viewer)
  const cvBtn = $("#aboutExplore");
  cvBtn.href = links.about || "#";
  if (links.about && links.about.trim() !== "#") { cvBtn.target = "_blank"; cvBtn.rel = "noopener"; }

  // background letter rain — only runs while the hero is not covering the screen
  const rain = createRain($("#rain"), { word: config.background?.rainWord || "thuytiengem" });
  new IntersectionObserver(([e]) => (e.intersectionRatio > 0.98 ? rain.pause() : rain.resume()),
    { threshold: [0.98, 1] }).observe($("#home"));

  // content — 3D Blender / 2D Artwork come from the 3D / 2D Artwork page data (one source for the home page and the sub-page)
  const [projects, art3d, art2d] = await Promise.all([
    loadCollection("Projects"),
    loadJSON("Database/Art3D/data.json").catch(() => ({})),
    loadJSON("Database/Art2D/data.json").catch(() => ({})),
  ]);
  renderFeatured(projects.filter(isFeatured));   // "featured": false → only on the Video Games page
  renderBlender(art3dModel(art3d, "Database/Art3D/").projects);
  renderArtworks(art2dModel(art2d, "Database/Art2D/"));
  renderAbout(config);
  renderContact(config);
  $$("main .reveal:not(.in)").forEach(reveal);
  initNav();
  // sections are rendered after load, so jump to a #hash once they exist
  if (location.hash.length > 1) document.querySelector(location.hash)?.scrollIntoView({ behavior: "instant" });
  // reload → the intro plays at the top, not over the old scroll spot (flag from the inline script in index.html)
  if (window.__reloadTop) scrollTo({ top: 0, behavior: "instant" });

  await runIntro(config, () => {
    $("#topbar").classList.add("show");
    document.documentElement.classList.remove("intro-lock");
  });
  // logo = back to the top only; the intro plays only on a page load / reload (owner)
  $("#brand").addEventListener("click", e => {
    e.preventDefault();
    history.replaceState(null, "", location.pathname + location.search);
    scrollTo({ top: 0, behavior: "smooth" });
  });
}

function initNav() {
  initMenu();

  // highlight the nav item of the section in view
  const map = { home: "#home", featured: "#featured", blender: "#featured", artworks: "#featured", about: "#about", contact: "#contact" };
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    const href = map[e.target.id];
    $$("#nav a").forEach(a => a.classList.toggle("active", a.getAttribute("href") === href));
  }), { rootMargin: "-45% 0px -50% 0px" });
  Object.keys(map).forEach(id => { const s = document.getElementById(id); if (s) io.observe(s); });
}

main().catch(err => {
  console.error(err);
  document.documentElement.classList.remove("intro-lock");
  $("#topbar").classList.add("show");
});
