const { all, get } = require("../db");
const { now, folio } = require("./business");
const { fail } = require("../lib/validation");
const { productFilters } = require("./products");

const money = (value) => (value / 100).toFixed(2);
const reports = {
  inventory: {
    title: "Inventario actual",
    columns: ["Código", "Nombre", "Precio", "Existencia", "Estado"],
    numeric: [2, 3],
    row: (r) => [
      r.code,
      r.name,
      money(r.price),
      r.stock,
      r.active ? "Activo" : "Inactivo",
    ],
    totals: (rows) => ({
      Productos: rows.length,
      Unidades: sum(rows, "stock"),
    }),
  },
  sales: {
    title: "Ventas por rango",
    kind: "sale",
    columns: ["Folio", "Fecha", "Cajero", "Subtotal", "IVA", "Total"],
    numeric: [3, 4, 5],
    row: (r) => [
      folio(r.kind, r.id),
      r.date,
      r.cashier,
      money(r.subtotal),
      money(r.tax),
      money(r.total),
    ],
    totals: (rows) => ({
      Tickets: rows.length,
      "Total facturado": money(sum(rows, "total")),
      "Ticket promedio": money(
        rows.length ? sum(rows, "total") / rows.length : 0,
      ),
    }),
  },
  detail: {
    title: "Detalle de ventas",
    kind: "sale",
    detail: true,
    columns: [
      "Fecha",
      "Folio",
      "Código",
      "Nombre",
      "Cantidad",
      "Precio unitario",
      "Importe",
    ],
    numeric: [4, 5, 6],
    row: (r) => [
      r.date,
      folio(r.kind, r.id),
      r.code,
      r.name,
      r.qty,
      money(r.unit),
      money(r.amount),
    ],
    totals: (rows) => ({
      "Unidades vendidas": sum(rows, "qty"),
      "Importe acumulado": money(sum(rows, "amount")),
    }),
  },
  purchases: {
    title: "Compras por rango",
    kind: "purchase",
    columns: ["Folio", "Fecha", "Proveedor", "Total"],
    numeric: [3],
    row: (r) => [folio(r.kind, r.id), r.date, r.supplier, money(r.total)],
    totals: (rows) => ({ "Total comprado": money(sum(rows, "total")) }),
  },
  returns: {
    title: "Devoluciones por rango",
    kind: "return",
    detail: true,
    columns: [
      "Fecha",
      "Folio de venta",
      "Código",
      "Nombre",
      "Cantidad devuelta",
      "Importe ajustado",
      "Motivo",
    ],
    numeric: [4, 5],
    row: (r) => [
      r.date,
      folio("sale", r.sale_id),
      r.code,
      r.name,
      r.qty,
      money(r.amount),
      r.reason,
    ],
    totals: (rows) => ({
      "Unidades devueltas": sum(rows, "qty"),
      "Total devuelto": money(sum(rows, "amount")),
    }),
  },
  cash: {
    title: "Corte de caja",
    columns: ["Folio", "Fecha", "Usuario", "Operación", "Importe"],
    numeric: [4],
    row: (r) => [
      folio(r.kind, r.id),
      r.date,
      r.cashier,
      labels[r.kind],
      money(r.kind === "return" ? -r.total : r.total),
    ],
    totals: (rows) => {
      const sales = sum(
        rows.filter((row) => row.kind === "sale"),
        "total",
      );
      const returns = sum(
        rows.filter((row) => row.kind === "return"),
        "total",
      );
      return {
        Ventas: money(sales),
        Devoluciones: money(returns),
        "Venta neta": money(sales - returns),
      };
    },
  },
  movements: {
    title: "Movimientos por usuario",
    columns: ["Folio", "Fecha", "Usuario", "Operación", "Total"],
    numeric: [4],
    row: (r) => [
      folio(r.kind, r.id),
      r.date,
      r.cashier,
      labels[r.kind],
      money(r.total),
    ],
    totals: (rows) => ({
      Movimientos: rows.length,
      Ventas: rows.filter((r) => r.kind === "sale").length,
      Compras: rows.filter((r) => r.kind === "purchase").length,
      Devoluciones: rows.filter((r) => r.kind === "return").length,
    }),
  },
};
const labels = { sale: "Venta", purchase: "Compra", return: "Devolución" };
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

// Pantalla, impresión y CSV salen del mismo reporte.
function report(type, params, user, paginated = true) {
  if (!Object.hasOwn(reports, type)) fail("Reporte desconocido.", 404);
  const spec = reports[type];
  const filters = [];
  const conditions = [];
  const args = [];
  let table = "products";
  if (type === "inventory") {
    productFilters(params, conditions, args, filters);
  } else {
    table =
      "operations o" +
      (spec.detail ? " JOIN lines l ON l.operation_id=o.id" : "");
    if (spec.kind) {
      conditions.push("o.kind=?");
      args.push(spec.kind);
    }
    if (type === "cash") conditions.push("o.kind IN ('sale','return')");
    const from = params.get("from") || "";
    const to = type === "cash" ? from : params.get("to") || "";
    for (const [date, operator, label] of [
      [from, ">=", "Desde"],
      [to, "<=", "Hasta"],
    ]) {
      if (!date) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail("Revisa las fechas.");
      conditions.push("substr(o.date,1,10)" + operator + "?");
      args.push(date);
      filters.push(label + ": " + date);
    }
    if (from && to && from > to)
      fail("La fecha inicial debe ser anterior o igual a la fecha final.");
    const person = params.get("user");
    if (person) {
      const owner = get(
        "SELECT id,name FROM users WHERE id=?",
        Number(person) || 0,
      );
      if (!owner) fail("Usuario desconocido.");
      conditions.push("o.user_id=?");
      args.push(owner.id);
      filters.push("Usuario: " + owner.name);
    }
    if (user.role === "operator" && (type === "cash" || type === "movements")) {
      conditions.push("o.user_id=?");
      args.push(user.id);
    }
  }
  const where = conditions.length ? " WHERE " + conditions.join(" AND ") : "";
  const select = spec.detail ? "o.*, l.code,l.name,l.qty,l.unit,l.amount" : "*";
  const order =
    type === "inventory"
      ? "name,id"
      : "o.date DESC,o.id DESC" + (spec.detail ? ",l.id" : "");
  const rows = all(
    "SELECT " + select + " FROM " + table + where + " ORDER BY " + order,
    ...args,
  );
  const page = Math.min(
    Math.ceil(rows.length / 12) || 1,
    Math.max(1, Math.trunc(Number(params.get("page"))) || 1),
  );
  const visible = paginated ? rows.slice((page - 1) * 12, page * 12) : rows;
  return {
    title: spec.title,
    columns: spec.columns,
    numeric: spec.numeric,
    rows: visible.map(spec.row),
    totals: spec.totals(rows),
    count: rows.length,
    page,
    pageSize: 12,
    filters,
    date: now(),
    responsible: user.name,
  };
}

function csv(data) {
  return (
    "\uFEFF" +
    [data.columns, ...data.rows]
      .map((row) =>
        row
          .map((value) => '"' + String(value ?? "").replaceAll('"', '""') + '"')
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}

module.exports = { report, csv };
