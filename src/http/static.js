const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { fail } = require("../lib/validation");
const { send } = require("./response");

const publicDir = join(__dirname, "..", "..", "public");
const javascript = "text/javascript; charset=utf-8";
const css = "text/css; charset=utf-8";
const html = "text/html; charset=utf-8";

const storePages = new Set([
  "ventas",
  "compras",
  "devoluciones",
  "productos",
  "reportes",
  "usuarios",
]);
const receiptPages = new Set(["ventas", "compras", "devoluciones"]);
const staticFiles = {
  "/": ["index.html", html],
  "/index.html": ["index.html", html],
  "/style.css": ["style.css", css],
  "/images/law-logo.png": ["images/LAW logo.png", "image/png"],
};

function readPublic(file, encoding) {
  try {
    return readFileSync(join(publicDir, file), encoding);
  } catch (error) {
    if (error.code === "ENOENT") fail("Ruta no encontrada.", 404);
    throw error;
  }
}

function renderStorePage(name, pathname) {
  const layout = readPublic("partials/tienda.html", "utf8");
  const parts = {
    module: name,
    page: readPublic("pages/" + name + ".html", "utf8"),
    receipt: receiptPages.has(name) ? readPublic("partials/comprobante.html", "utf8") : "",
  };
  return layout
    .replace('href="' + pathname + '"', '$& aria-current="page"')
    .replace(/\{\{(module|page|receipt)\}\}/g, (_, part) => parts[part]);
}

function serveStatic(res, pathname) {
  const page = /^\/([a-z]+)\.html$/.exec(pathname)?.[1];
  if (storePages.has(page)) {
    send(res, renderStorePage(page, pathname), 200, { "Content-Type": html });
    return true;
  }

  let file = Object.hasOwn(staticFiles, pathname) ? staticFiles[pathname] : null;
  if (/^\/js\/(?:[a-z-]+\/)*[a-z-]+\.js$/.test(pathname))
    file = [pathname.slice(1), javascript];
  if (/^\/styles\/[a-z-]+\.css$/.test(pathname))
    file = [pathname.slice(1), css];
  if (!file) return false;

  send(res, readPublic(file[0]), 200, { "Content-Type": file[1] });
  return true;
}

module.exports = { serveStatic };
