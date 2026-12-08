const { all, get, run, transaction } = require("../db");
const { business, now, folio } = require("./business");
const { fail, field, integer } = require("../lib/validation");

function taxBreakdown(lines) {
  const amounts = {};
  for (const line of lines) {
    if (line.tax_rate !== null)
      amounts[line.tax_rate] = (amounts[line.tax_rate] ?? 0) + line.tax;
  }
  return amounts;
}

function includedTax(amount, rate) {
  const rateBasisPoints = BigInt(Math.round(rate * 100));
  const divisor = 10000n + rateBasisPoints;
  return Number((BigInt(amount) * rateBasisPoints + divisor / 2n) / divisor);
}

function operation(id) {
  const record = get("SELECT * FROM operations WHERE id=?", id);
  if (!record) fail("No se encontró el movimiento.", 404);
  const lines = all(
    `SELECT l.*,
    l.qty - COALESCE((SELECT SUM(r.qty) FROM lines r WHERE r.original_line_id=l.id), 0) AS available
    FROM lines l WHERE l.operation_id=? ORDER BY l.id`,
    id,
  );
  return {
    ...record,
    folio: folio(record.kind, id),
    saleFolio: record.sale_id ? folio("sale", record.sale_id) : null,
    lines,
    taxBreakdown: taxBreakdown(lines),
    business,
  };
}

// La vista previa y la confirmación hacen las mismas cuentas.
function calculate(kind, data) {
  if (
    !Array.isArray(data.lines) ||
    data.lines.length < 1 ||
    data.lines.length > 100
  )
    fail("Agrega entre 1 y 100 productos.");
  const sale =
    kind === "return"
      ? operation(integer(data.saleId, "la venta", 1, Number.MAX_SAFE_INTEGER))
      : null;
  if (sale && sale.kind !== "sale") fail("Selecciona un folio de venta.");
  const seen = new Set();
  const lines = data.lines.map((line) => {
    if (!line || typeof line !== "object") fail("Revisa los artículos.");
    const id = integer(line.id, "el producto", 1, Number.MAX_SAFE_INTEGER);
    const qty = integer(line.qty, "la cantidad", 1, 10000);
    if (seen.has(id)) fail("Cada artículo debe aparecer una sola vez.");
    seen.add(id);
    const product = sale
      ? sale.lines.find((item) => item.id === id)
      : get(
          "SELECT id,code,name,stock,price,tax_rate FROM products WHERE id=? AND active=1 AND deleted=0",
          id,
        );
    if (!product) fail("Uno de los productos ya no está disponible.");
    if (kind === "sale" && qty > product.stock)
      fail("Existencias insuficientes para " + product.name + ".");
    if (sale && qty > product.available)
      fail(
        "Solo puedes devolver " +
          product.available +
          " unidades de " +
          product.name +
          ".",
      );
    const unit =
      kind === "purchase"
        ? integer(line.unit, "el costo unitario", 0, 100000000)
        : sale
          ? product.unit
          : product.price;
    const amount = qty * unit;
    const taxRate = kind === "purchase" ? null : product.tax_rate;
    let tax = 0;
    if (taxRate) {
      if (sale) {
// Así el IVA de varias devoluciones parciales suma lo mismo que en la venta.
        const returnedAmount = (product.qty - product.available) * unit;
        tax = includedTax(returnedAmount + amount, taxRate) -
          includedTax(returnedAmount, taxRate);
      } else {
        tax = includedTax(amount, taxRate);
      }
    }
    return {
      productId: sale ? product.product_id : product.id,
      originalLineId: sale ? product.id : null,
      code: product.code,
      name: product.name,
      qty,
      unit,
      amount,
      tax_rate: taxRate,
      tax,
    };
  });
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  const breakdown = taxBreakdown(lines);
  const tax = Object.values(breakdown).reduce((sum, amount) => sum + amount, 0);
  return {
    lines,
    subtotal: total - tax,
    tax,
    taxBreakdown: breakdown,
    total,
    saleId: sale?.id ?? null,
  };
}

// Guardamos el movimiento y el stock juntos, y si se reintenta usamos el mismo folio.
function confirm(kind, data, user) {
  const requestId = field(data.requestId, "referencia", 80);
  return transaction(() => {
    const previous = get(
      "SELECT id,kind,user_id FROM operations WHERE request_id=?",
      requestId,
    );
    if (previous) {
      if (previous.kind !== kind || previous.user_id !== user.id)
        fail("Referencia de operación duplicada.", 409);
      return operation(previous.id);
    }
    const totals = calculate(kind, data);
    const supplier = kind === "purchase" ? business.supplier : null;
    let reason = null;
    if (kind === "return" && data.reason != null) {
      const value = typeof data.reason === "string" ? data.reason.trim() : data.reason;
      if (value !== "") reason = field(value, "motivo", 250);
    }
    const { lastInsertRowid: id } = run(
      `INSERT INTO operations
      (request_id,kind,date,user_id,cashier,supplier,reason,sale_id,subtotal,tax,total) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      requestId,
      kind,
      now(),
      user.id,
      user.name,
      supplier,
      reason,
      totals.saleId,
      totals.subtotal,
      totals.tax,
      totals.total,
    );
    for (const line of totals.lines) {
      run(
        "INSERT INTO lines(operation_id,product_id,original_line_id,code,name,qty,unit,amount,tax_rate,tax) VALUES(?,?,?,?,?,?,?,?,?,?)",
        id,
        line.productId,
        line.originalLineId,
        line.code,
        line.name,
        line.qty,
        line.unit,
        line.amount,
        line.tax_rate,
        line.tax,
      );
      run(
        "UPDATE products SET stock=stock+? WHERE id=?",
        kind === "sale" ? -line.qty : line.qty,
        line.productId,
      );
    }
    return operation(id);
  });
}

module.exports = { operation, calculate, confirm };
