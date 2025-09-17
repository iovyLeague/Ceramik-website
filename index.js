// ========================
// Requires & setup
// ========================
const express = require("express");
const path = require("path");
const fs = require("fs");
const sharp = require("sharp");
const sassLib = require("sass");

const app = express();
const PORT = process.env.PORT || 8080;

// ========================
// Debug info (utile la pornire)
// ========================
console.log("[__dirname]", __dirname);
console.log("[__filename]", __filename);
console.log("[process.cwd()]", process.cwd());

// ========================
// View engine (EJS)
// ========================
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// ========================
// Trust proxy & user IP
// ========================
// prettyIp: normalizeaza IP-ul pentru afisare
function prettyIp(req) {
  const ip = req.ip || "";
  return ip === "::1" ? "127.0.0.1" : ip.replace("::ffff:", "");
}
app.set("trust proxy", true);
app.use((req, res, next) => {
  res.locals.ip = prettyIp(req); // accesibil in EJS ca <%= ip %>
  next();
});

// ========================
// Config erori (citite in memorie)
// ========================
const obGlobal = { obErori: null };

// initErori: citeste resurse/json/erori.json sau foloseste fallback minim
function initErori() {
  const f = path.join(__dirname, "resurse", "json", "erori.json");
  let data;
  try {
    data = JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    // fallback minim daca lipseste JSON-ul sau imaginile
    data = {
      cale_baza: "/resurse/img/erori",
      eroare_default: {
        titlu: "Eroare",
        text: "A aparut o problema.",
        imagine: "default.png",
      },
      info_erori: [
        { identificator: 404, status: true, titlu: "Pagina nu exista", text: "Not found", imagine: "404.png" },
        { identificator: 403, status: true, titlu: "Acces interzis", text: "Forbidden", imagine: "403.png" },
        { identificator: 400, status: true, titlu: "Cerere invalida", text: "Bad request", imagine: "400.png" }
      ]
    };
    console.warn("resurse/json/erori.json lipseste; folosesc fallback.");
  }

  const base = data.cale_baza || "/resurse/img/erori";
  const toAbsUrl = (img) => path.posix.join(base, img || "default.png");

  // normalizeaza path-urile imaginilor
  data.eroare_default.imagine = toAbsUrl(data.eroare_default.imagine);
  const map = {};
  for (const e of data.info_erori) {
    e.imagine = toAbsUrl(e.imagine);
    map[e.identificator] = e;
  }
  data._map = map;
  obGlobal.obErori = data;
}
initErori();

// ========================
// creare folder - cerinta 20 etapa 4
// ========================
const vect_foldere = ["temp"]; 

for (const d of vect_foldere) {
  const p = path.join(__dirname, d);
  if (!fs.existsSync(p)) {
    fs.mkdirSync(p, { recursive: true });
  }
}

// ========================
// util: create directory if missing (used by sharp/SASS outputs)
// ========================
function ensureDir(p) {
  if (!fs.existsSync(p)) {
    fs.mkdirSync(p, { recursive: true });
  }
}

// ========================
// Static assets + protectie directoare
// ========================
const staticRoot = path.join(__dirname, "resurse");

// blochez listarea directoarelor sub /resurse (403)
app.use("/resurse", (req, res, next) => {
  const reqPath = req.path.replace(/^\/+/, "");
  const full = path.join(staticRoot, reqPath || ".");
  try {
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
      return afisareEroare(res, 403);
    }
  } catch {}
  next();
});

// static: serveste fisierele /resurse (no-cache pentru .css in dev)
app.use(
  "/resurse",
  express.static(staticRoot, {
    index: false,
    etag: false,
    lastModified: false,
    setHeaders: (res, p) => {
      if (p.endsWith(".css")) res.setHeader("Cache-Control", "no-store");
      if (p.endsWith(".vtt")) res.type("text/vtt");
    }
  })
);

// favicon dedicat
app.get("/favicon.ico", (req, res) => {
  res.type("image/x-icon");
  res.sendFile(path.join(__dirname, "resurse", "ico", "favicon.ico"));
});

// ========================
// eroare - blocheaza cereri catre .ejs (400)
// ========================
app.use((req, res, next) => {
  if (req.path.toLowerCase().endsWith(".ejs")) return afisareEroare(res, 400);
  next();
});

// ========================
// Helper randare pagini
// ========================
// randare EJS cu detectie 404 la "Failed to lookup view"
function renderPage(res, view, locals = {}) {
  res.render(view, locals, (err, html) => {
    if (err) {
      const msg = err?.message || "";
      if (msg.startsWith("Failed to lookup view")) return afisareEroare(res, 404);
      return afisareEroare(res); // fallback: eroare_default
    }
    res.send(html);
  });
}

// ========================
// GALLERY config + utilitare
// ========================
const obGalerie = { cfg: null };

// initGalerie: citeste configuratia galeriei
function initGalerie() {
  const f = path.join(__dirname, "resurse", "json", "galerie.json");
  try {
    obGalerie.cfg = JSON.parse(fs.readFileSync(f, "utf8"));
  } catch (e) {
    console.error("Nu pot citi resurse/json/galerie.json:", e.message);
    obGalerie.cfg = { cale_galerie: "/resurse/galerie", imagini: [] };
  }
}
initGalerie();

// getQuarter: imparte ora curenta in 4 sferturi pe minute
function getQuarter(d) {
  const m = d.getMinutes();
  if (m < 15) return 1;
  if (m < 30) return 2;
  if (m < 45) return 3;
  return 4;
}

// inQuarter: testeaza daca o valoare (numar/string/lista) contine sfertul q
function inQuarter(val, q) {
  if (Array.isArray(val)) return val.map(Number).includes(q);
  if (typeof val === "string") return val.split(/[,\s]+/).map(Number).includes(q);
  return Number(val) === q;
}

// conversii path URL <-> FS pentru imagini
function urlToFs(urlPath) {
  return path.join(__dirname, urlPath.replace(/^\/+/, ""));
}
function fsToUrl(absPath) {
  const rel = path.relative(__dirname, absPath).split(path.sep).join(path.posix.sep);
  return "/" + rel;
}

// versiuni responsive generate cu sharp
const VARIANTS = [
  { dir: "sm", width: 400, suffix: "-sm.jpg" },
  { dir: "md", width: 700, suffix: "-md.jpg" },
  { dir: "lg", width: 1000, suffix: "-lg.jpg" }
];

// needsRebuild: decide daca trebuie regenerata varianta
function needsRebuild(srcAbs, outAbs) {
  try {
    const s = fs.statSync(srcAbs);
    const o = fs.statSync(outAbs);
    return s.mtimeMs > o.mtimeMs || o.size === 0;
  } catch {
    return true;
  }
}

// ensureVariants: face sm/md/lg pentru o imagine originala
async function ensureVariants(srcAbs, baseUrl, relUnderOriginalsNoExt) {
  const promises = VARIANTS.map(async (v) => {
    const outDirUrl = `${baseUrl}/${v.dir}/${path.posix.dirname(relUnderOriginalsNoExt)}`.replace(/\/+$/, "");
    const outBaseUrl = `${outDirUrl}/${path.posix.basename(relUnderOriginalsNoExt)}`;
    const outAbs = urlToFs(outBaseUrl + v.suffix);

    // ensure output dir exists
    ensureDir(path.dirname(outAbs));

    if (needsRebuild(srcAbs, outAbs)) {
      await sharp(srcAbs).resize({ width: v.width }).jpeg({ quality: 82, mozjpeg: true }).toFile(outAbs);
    }
    return { key: v.dir, url: fsToUrl(outAbs) };
  });

  const built = await Promise.all(promises);
  return built.reduce((acc, it) => ((acc[it.key] = it.url), acc), {});
}

// prepareGalerieItems: selecteaza imagini in functie de sfertul de ora si construieste URLs sm/md/lg
async function prepareGalerieItems(req) {
  const cfg = obGalerie.cfg || { cale_galerie: "/resurse/img", imagini: [] };
  const baseUrl = cfg.cale_galerie;

  let now = new Date();
  const m = req?.query?.t && /^(\d{1,2}):(\d{2})$/.exec(req.query.t);
  if (m) now.setHours(parseInt(m[1], 10), parseInt(m[2], 10), 0, 0);
  const q = getQuarter(now);

  const showAll = req.query.all === "1";
  const all = cfg.imagini || [];
  const chosen = (showAll ? all : all.filter((it) => inQuarter(it.sfert_ora, q))).slice(0, 10);

  const items = [];
  for (const it of chosen) {
    const rel = it.cale_imagine;
    const srcUrl = `${baseUrl}/${rel}`;
    const srcAbs = urlToFs(srcUrl);

    const parsed = path.posix.parse(rel);
    const relNoExt = path.posix.join(parsed.dir.replace(/^originals\/?/, ""), parsed.name);

    // genereaza sm/md/lg sau pica pe original daca sharp esueaza
    let urls = {};
    try {
      urls = await ensureVariants(srcAbs, baseUrl, relNoExt);
    } catch (e) {
      console.warn("sharp failed for", srcAbs, e.message);
      urls = { sm: srcUrl, md: srcUrl, lg: srcUrl };
    }

    const nameNoExt = path.parse(rel).name;
    const alt = it.alt || it.titlu || nameNoExt;

    items.push({
      titlu: it.titlu || "",
      descriere: it.descriere || "",
      alt,
      title: it.descriere || it.titlu || alt,
      src_sm: urls.sm,
      src_md: urls.md,
      src_lg: urls.lg
    });
  }

  return { base: baseUrl, items };
}

// ========================
// Animated gallery (CSS generat din SASS)
// ========================

// animatedGalleryScss: genereaza SASS pentru numar dat de slide-uri
function animatedGalleryScss(slides) {
  return `
@use "sass:math";
$slides: ${slides};
$step: 3s;
$dur:  $slides * $step;
$win:  math.div(100%, $slides);
$growRatio: 0.90;

.ag { position: relative; width: 50vw; height: 50svh; height: 50vh; margin: 1.5rem auto 2.25rem;
  border: 16px solid transparent; border-image: url("/resurse/img/frame-border.png") 30 round;
  border-radius: 16px; overflow: hidden; background: #000; }
.ag:hover .ag__slide { animation-play-state: paused; }
.ag__slide { position:absolute; inset:0; will-change: clip-path; }
.ag__img { width:100%; height:100%; object-fit:cover; display:block; }

@for $i from 1 through $slides {
  $name: agWin-#{$i};
  $start:   ($i - 1) * $win;
  $end:     $i * $win;
  $growEnd: $start + ($win * $growRatio);
  .ag__slide:nth-child(#{$i}) {
    z-index: $i; animation-name: #{$name}; animation-duration: $dur;
    animation-iteration-count: infinite; animation-timing-function: linear; animation-fill-mode: both;
  }
  @keyframes #{$name} {
    #{$start} { clip-path: inset(50% 0% 50% 0%); animation-timing-function: cubic-bezier(0,0,0.5,1); }
    #{$growEnd} { clip-path: inset(0% 0% 0% 0%); animation-timing-function: linear; }
    #{$end} { clip-path: inset(0% 0% 0% 0%); }
  }
}
@media (max-width: 420px){ .ag { margin: 1rem auto; border-width: 12px; } }
@media (prefers-reduced-motion: reduce) { .ag__slide { animation: none; } }
`;}

// buildAnimatedCss: compileaza SASS -> CSS, salveaza si intoarce URL catre fisier
function buildAnimatedCss(slideCount) {
  const css = sassLib.compileString(animatedGalleryScss(slideCount), { style: "compressed" }).css;
  const outDir = path.join(__dirname, "resurse", "css", "generated");
  ensureDir(outDir);
  const file = path.join(outDir, "animated-gallery.css");
  fs.writeFileSync(file, css);
  return "/resurse/css/generated/animated-gallery.css?v=" + Date.now();
}

// prepareAnimatedGallery: alege imagini si pregateste CSS-ul animatiei
async function prepareAnimatedGallery(req) {
  const cfg = obGalerie.cfg || { cale_galerie: "/resurse/img", imagini: [] };
  const base = cfg.cale_galerie;

  const all = Array.isArray(cfg.imagini) ? cfg.imagini : [];
  const even = all.filter((_, i) => i % 2 === 0);
  let baseSet = (req?.query?.all === "1") ? all : even;

  const pickCount = (set) => {
    const allowed = [2, 4, 8, 16].filter(n => n <= set.length);
    return allowed.length ? allowed[Math.floor(Math.random() * allowed.length)] : 0;
  };

  let count = pickCount(baseSet);
  if (count === 0) { console.warn("[AG] Not enough even-index images; switching to ALL."); baseSet = all; count = pickCount(baseSet); }
  if (count === 0) { console.warn("[AG] No images available at all."); return { slides: [], cssHref: buildAnimatedCss(2), count: 0 }; }

  const chosen = baseSet.slice(0, count);

  const slides = chosen.map(it => {
    const rel = String(it.cale_imagine || "")
      .replace(/^\/+/, "")
      .replace(/^resurse\/img\/?/i, "")
      .replace(/^img\/?/i, "");
    return { src: `${base}/${rel}`, alt: it.alt || it.titlu || rel, title: it.titlu || "" };
  });

  const cssHref = buildAnimatedCss(slides.length);
  return { slides, cssHref, count: slides.length };
}

// ========================
// Rute
// ========================
app.get("/profile", (req, res) => {
  renderPage(res, "pagini/profile", { titlu: "Profile" });
});

app.get(["/", "/index", "/home"], async (req, res) => {
  try {
    const galerie = await prepareGalerieItems(req);
    renderPage(res, "pagini/index", { titlu: "Ceramik", galerie });
  } catch (e) {
    console.error(e);
    renderPage(res, "pagini/index", { titlu: "Ceramik", galerie: { items: [] } });
  }
});

app.get("/collections", async (req, res) => {
  const galerie = await prepareGalerieItems(req);
  renderPage(res, "pagini/collections", { titlu: "Collections", galerie });
});

app.get("/limited-collections", async (req, res) => {
  try {
    const ag = await prepareAnimatedGallery(req);
    renderPage(res, "pagini/limited-collections", { titlu: "Limited Collections", ag });
  } catch (e) {
    console.error(e);
    afisareEroare(res);
  }
});

// fallback generic: /:pagina -> incearca views/pagini/:pagina.ejs
app.get("/:pagina", (req, res) => {
  renderPage(res, `pagini/${req.params.pagina}`, { titlu: req.params.pagina });
});

// ========================
// Renderer erori
// ========================
// afisareEroare: seteaza status (daca e cazul) si randare pagini/eroare
function afisareEroare(res, id, titlu, text, imagine) {
  const cfg = obGlobal.obErori;
  const info = id != null ? cfg?._map?.[id] : null;
  const meta = info || cfg?.eroare_default || {
    titlu: "Eroare",
    text: "Problema.",
    imagine: "/resurse/img/erori/default.png"
  };

  const out = {
    titlu: titlu || meta.titlu,
    text: text || meta.text,
    imagine: imagine || meta.imagine
  };

  if (info && info.status) res.status(info.identificator);
  res.render("pagini/eroare", out, (err, html) => {
    if (err) return res.status(500).type("text/plain").send("Eroare la randare.");
    res.send(html);
  });
}

// ========================
// Start server
// ========================
app.listen(PORT, () => {
  console.log(`[SERVER] Server pornit pe http://localhost:${PORT}`);
});
