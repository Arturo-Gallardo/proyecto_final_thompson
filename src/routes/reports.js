const { report, csv } = require("../domain/reports");
const { now } = require("../domain/business");
const { fail } = require("../lib/validation");
const { send } = require("../http/response");
const { admin } = require("./auth");

async function reportsRoutes(req, res, { pathname, params, method, user }) {
  const match = /^\/api\/reports\/(\w+)(\/csv)?$/.exec(pathname);
  if (match && method === "GET") {
    if (match[1] === "purchases") admin(user);
    const data = report(
      match[1],
      params,
      user,
      !match[2] && params.get("print") !== "1",
    );
    if (!match[2]) return send(res, data);
    const stamp = now().replaceAll("-", "").replace(" ", "_").replace(":", "");
    const names = {
      inventory: "inventario",
      sales: "ventas",
      detail: "ventas_detalle",
      purchases: "compras",
      returns: "devoluciones",
      cash: "corte",
      movements: "movimientos",
    };
    return send(res, csv(data), 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="reporte_' +
        names[match[1]] +
        "_" +
        stamp +
        '.csv"',
    });
  }
  fail("Ruta no encontrada.", 404);
}

module.exports = { reportsRoutes };
