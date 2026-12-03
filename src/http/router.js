const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { fail } = require("../lib/validation");
const { send } = require("./response");
const { getSession, authRoutes } = require("../routes/auth");
const { productsRoutes } = require("../routes/products");
const { usersRoutes } = require("../routes/users");
const { operationsRoutes } = require("../routes/operations");
const { reportsRoutes } = require("../routes/reports");

const publicDir = join(__dirname, "..", "..", "public");
const javascript = "text/javascript; charset=utf-8";
const css = "text/css; charset=utf-8";

const staticFiles = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", javascript],
  "/style.css": ["style.css", css],
  "/images/law-logo.png": ["images/LAW logo.png", "image/png"],
};

const apiRoutes = {
  session: authRoutes,
  logout: authRoutes,
  products: productsRoutes,
  staff: usersRoutes,
  users: usersRoutes,
  operations: operationsRoutes,
  reports: reportsRoutes,
};

function serveStatic(res, pathname) {
  let file = Object.hasOwn(staticFiles, pathname) ? staticFiles[pathname] : null;
  if (/^\/js\/(?:[a-z-]+\/)*[a-z-]+\.js$/.test(pathname))
    file = [pathname.slice(1), javascript];
  if (/^\/styles\/[a-z-]+\.css$/.test(pathname))
    file = [pathname.slice(1), css];
  if (!file) return false;

  let body;
  try {
    body = readFileSync(join(publicDir, file[0]));
  } catch (error) {
    if (error.code === "ENOENT") fail("Ruta no encontrada.", 404);
    throw error;
  }
  send(res, body, 200, { "Content-Type": file[1] });
  return true;
}

async function route(req, res) {
  const { pathname, searchParams: params } = new URL(req.url, "http://localhost");
  const method = req.method;
  if (method === "GET" && serveStatic(res, pathname)) return;

  const context = { pathname, method, params, ...getSession(req) };
  if (method === "POST" && pathname === "/api/login")
    return authRoutes(req, res, context);
  if (!context.user) fail("Inicia sesión para continuar.", 401);

  const [, prefix, group] = pathname.split("/");
  if (prefix !== "api" || !Object.hasOwn(apiRoutes, group))
    fail("Ruta no encontrada.", 404);
  return apiRoutes[group](req, res, context);
}

function handle(req, res) {
  route(req, res).catch((error) => {
    if (!error.status) console.error(error);
    if (!res.headersSent)
      send(
        res,
        {
          error: error.status
            ? error.message
            : "Ocurrió un error al procesar la operación.",
        },
        error.status || 500,
      );
  });
}

module.exports = { handle };
