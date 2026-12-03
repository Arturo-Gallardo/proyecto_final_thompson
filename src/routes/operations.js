const { paged } = require("../db");
const { folio } = require("../domain/business");
const { operation, calculate, confirm } = require("../domain/operations");
const { fail } = require("../lib/validation");
const { send, readBody } = require("../http/response");
const { admin } = require("./auth");

async function operationsRoutes(req, res, { pathname, params, method, user }) {
  if (pathname === "/api/operations" && method === "GET") {
    const kind = params.get("kind");
    if (!["sale", "purchase", "return"].includes(kind)) fail("Tipo inválido.");
    if (kind === "purchase") admin(user);
    const q = (params.get("q") || "").trim().toUpperCase();
    const prefix = folio(kind, 0).slice(0, 2);
    const result = paged(
      "SELECT id,kind,date,cashier,total,supplier FROM operations",
      "operations",
      " WHERE kind=? AND instr(? || printf('%06d',id),?)>0",
      [kind, prefix, q],
      "id DESC",
      params,
    );
    return send(res, {
      ...result,
      rows: result.rows.map((row) => ({
        ...row,
        folio: folio(row.kind, row.id),
      })),
    });
  }
  let match = /^\/api\/operations\/(\d+)$/.exec(pathname);
  if (match && method === "GET") {
    const record = operation(Number(match[1]));
    if (record.kind === "purchase") admin(user);
    return send(res, record);
  }
  match = /^\/api\/operations\/(sale|purchase|return)(\/preview)?$/.exec(
    pathname,
  );
  if (match && method === "POST") {
    const kind = match[1];
    if (kind === "purchase") admin(user);
    const body = await readBody(req);
    return send(
      res,
      match[2] ? calculate(kind, body) : confirm(kind, body, user),
      match[2] ? 200 : 201,
    );
  }
  fail("Ruta no encontrada.", 404);
}

module.exports = { operationsRoutes };
