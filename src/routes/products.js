const { get, run, transaction, paged, readPlaceholder } = require("../db");
const { productData, productFilters } = require("../domain/products");
const { fail, integer } = require("../lib/validation");
const { send, readBody } = require("../http/response");
const { admin } = require("./auth");

const products =
  "SELECT id,code,name,description,price,stock,active,tax_rate AS taxRate FROM products";

async function productsRoutes(req, res, { pathname, params, method, user }) {
  if (method === "GET" && pathname === "/api/products") {
    const conditions = [];
    const args = [];
    productFilters(params, conditions, args);
    const requestedSize = params.get("pageSize");
    const pageSize = requestedSize === null
      ? undefined
      : integer(Number(requestedSize), "el tamaño de página", 1, 200);
    return send(
      res,
      paged(
        products,
        "products",
        conditions.length ? " WHERE " + conditions.join(" AND ") : "",
        args,
        "name,id",
        params,
        pageSize,
      ),
    );
  }
  if (method === "GET" && pathname === "/api/products/code") {
    const item = get(
      products + " WHERE code=? AND active=1 AND deleted=0",
      params.get("code") || "",
    );
    if (!item) fail("No se encontró un producto activo con ese código.", 404);
    return send(res, item);
  }
  const match = /^\/api\/products\/(\d+)(\/image)?$/.exec(pathname);
  if (match) {
    const id = Number(match[1]);
    if (method === "GET" && match[2]) {
      const item = get("SELECT image,mime FROM products WHERE id=? AND deleted=0", id);
      if (!item) fail("Imagen no encontrada.", 404);
      return send(res, Buffer.from(item.image), 200, {
        "Content-Type": item.mime,
        "X-Content-Type-Options": "nosniff",
      });
    }
    if (!match[2] && (method === "PUT" || method === "DELETE")) {
      admin(user);
      if (method === "DELETE") {
        transaction(() => {
          const removed = run(
            "DELETE FROM products WHERE id=? AND deleted=0 AND NOT EXISTS (SELECT 1 FROM lines WHERE product_id=?)",
            id,
            id,
          );
          if (removed.changes) return;
          // Las devoluciones y el historial siguen ligados al producto original.
          const archived = run(
            "UPDATE products SET deleted=1,active=0 WHERE id=? AND deleted=0",
            id,
          );
          if (!archived.changes) fail("Producto no encontrado.", 404);
        });
        return send(res, {});
      }
      const item = productData(await readBody(req));
      if (!get("SELECT id FROM products WHERE id=? AND deleted=0", id))
        fail("Producto no encontrado.", 404);
      if (get("SELECT id FROM products WHERE code=? AND id<>?", item.code, id))
        fail("Ese código ya existe.", 409);
      run(
        "UPDATE products SET code=?,name=?,description=?,price=?,tax_rate=COALESCE(?,tax_rate),active=?,image=COALESCE(?,image),mime=COALESCE(?,mime) WHERE id=? AND deleted=0",
        item.code,
        item.name,
        item.description,
        item.price,
        item.taxRate ?? null,
        item.active,
        item.image ?? null,
        item.mime ?? null,
        id,
      );
      return send(res, get(products + " WHERE id=?", id));
    }
  }
  if (method === "POST" && pathname === "/api/products") {
    admin(user);
    const body = await readBody(req);
    const item = productData(body);
    const stock = integer(body.stock === undefined ? 0 : body.stock, "las existencias iniciales", 0);
    if (get("SELECT id FROM products WHERE code=?", item.code))
      fail("Ese código ya existe.", 409);
    const { lastInsertRowid: id } = run(
      "INSERT INTO products(code,name,description,price,tax_rate,active,stock,image,mime) VALUES(?,?,?,?,?,?,?,?,?)",
      item.code,
      item.name,
      item.description,
      item.price,
      item.taxRate ?? 16,
      item.active,
      stock,
      item.image ?? readPlaceholder(),
      item.mime ?? "image/svg+xml",
    );
    return send(res, get(products + " WHERE id=?", id), 201);
  }
  fail("Ruta no encontrada.", 404);
}

module.exports = { productsRoutes };
