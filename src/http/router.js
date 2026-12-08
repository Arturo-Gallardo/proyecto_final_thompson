const { fail } = require("../lib/validation");
const { send } = require("./response");
const { serveStatic } = require("./static");
const { getSession, authRoutes } = require("../routes/auth");
const { productsRoutes } = require("../routes/products");
const { usersRoutes } = require("../routes/users");
const { operationsRoutes } = require("../routes/operations");
const { reportsRoutes } = require("../routes/reports");

const apiRoutes = {
  session: authRoutes,
  logout: authRoutes,
  products: productsRoutes,
  staff: usersRoutes,
  users: usersRoutes,
  operations: operationsRoutes,
  reports: reportsRoutes,
};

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
