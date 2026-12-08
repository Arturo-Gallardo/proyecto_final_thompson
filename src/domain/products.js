const { fail, field, integer } = require("../lib/validation");

function productData(body) {
  const code = field(body.code, "código", 120);
  if (!/^[0-9]+$/.test(code))
    fail("El código de barras solo puede contener dígitos del 0 al 9.");
  const name = field(body.name, "nombre");
  const description = field(body.description, "descripción", 500);
  const price = integer(body.price, "el precio", 0, 100000000);
  const taxRate = body.taxRate;
  if (
    taxRate !== undefined &&
    (!Number.isFinite(taxRate) ||
      taxRate < 0 ||
      taxRate > 100 ||
      Math.round(taxRate * 100) / 100 !== taxRate)
  )
    fail("Ingresa una tasa de IVA entre 0 % y 100 %, con hasta dos decimales.");
  const active = integer(body.active, "el estado", 0, 1);
  let image;
  let mime;
  if (body.image) {
    const match =
      typeof body.image === "string" &&
      /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(
        body.image,
      );
    if (!match) fail("Selecciona una imagen PNG, JPEG, WebP o GIF.");
    mime = match[1];
    image = Buffer.from(match[2], "base64");
    if (!image.length || image.length > 2_000_000)
      fail("La imagen debe pesar hasta 2 MB.");
  }
  return { code, name, description, price, taxRate, active, image, mime };
}

// El catálogo y el reporte de inventario filtran igual.
function productFilters(params, conditions, args, filters = []) {
  conditions.push("deleted=0");
  const term = (params.get("q") || "").trim();
  if (term) {
    conditions.push(
      "(instr(lower(code),lower(?))>0 OR instr(lower(name),lower(?))>0)",
    );
    args.push(term, term);
    filters.push("Búsqueda: " + term);
  }
  const state = params.get("state");
  if (state === "1" || state === "0") {
    conditions.push("active=?");
    args.push(Number(state));
    filters.push(state === "1" ? "Activos" : "Inactivos");
  }
}

module.exports = { productData, productFilters };
