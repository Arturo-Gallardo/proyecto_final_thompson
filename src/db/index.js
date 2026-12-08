const { DatabaseSync } = require("node:sqlite");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const { hash } = require("../auth/passwords");

const db = new DatabaseSync(
  process.env.POS_DB || join(__dirname, "..", "..", "tienda.sqlite"),
);
db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000");
db.exec(readFileSync(join(__dirname, "schema.sql"), "utf8"));

const get = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);

function transaction(work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const readPlaceholder = () =>
  readFileSync(join(__dirname, "..", "..", "public", "images", "lucide-image.svg"));

if (db.prepare("PRAGMA user_version").get().user_version === 0) {
  // Cargamos los usuarios y productos iniciales al abrir una base nueva.
  transaction(() => {
    if (db.prepare("PRAGMA user_version").get().user_version !== 0) return;
    run(
      "INSERT INTO users(username,name,password,role) VALUES(?,?,?,?)",
      "admin",
      "Administración",
      hash("admin123"),
      "admin",
    );
    run(
      "INSERT INTO users(username,name,password,role) VALUES(?,?,?,?)",
      "operador",
      "Caja",
      hash("operador123"),
      "operator",
    );
    const image = readPlaceholder();
    for (const [code, name, description, price, stock] of [
      [
        "7501000000017",
        "Cuaderno",
        "Cuaderno rayado de 100 hojas",
        3500,
        15,
      ],
      [
        "7501000000024",
        "Pluma azul",
        "Pluma de tinta azul",
        1000,
        30,
      ],
      ["7501000000031", "Lápiz", "Lápiz de grafito HB", 800, 20],
    ]) {
      run(
        "INSERT INTO products(code,name,description,price,stock,image,mime) VALUES(?,?,?,?,?,?,?)",
        code,
        name,
        description,
        price,
        stock,
        image,
        "image/svg+xml",
      );
    }
    db.exec("PRAGMA user_version = 2");
  });
}

if (db.prepare("PRAGMA user_version").get().user_version === 1) {
  transaction(() => {
    if (db.prepare("PRAGMA user_version").get().user_version !== 1) return;
// Cambiamos solo los íconos viejos para conservar las fotos subidas.
    const oldImages = new Set([
      "595de68c3c402d7ddecd46f9fc524d30ff7d6191dfa2381af31a756fa9745356",
      "ae38e0ef1b437ad960320583c3ed84fb31d552928fcea3c7348bb3fd7fa7e6c4",
      "b1f352a2e0657867e808a9a5e7d28b3f18fe25b4c6b6eabc8602e59e3e68b385",
    ]);
    const image = readPlaceholder();
    for (const product of all("SELECT id,image FROM products WHERE mime=?", "image/svg+xml")) {
      const checksum = createHash("sha256").update(product.image).digest("hex");
      if (oldImages.has(checksum)) run("UPDATE products SET image=? WHERE id=?", image, product.id);
    }
    db.exec("PRAGMA user_version = 2");
  });
}

if (db.prepare("PRAGMA user_version").get().user_version === 2) {
  transaction(() => {
    if (db.prepare("PRAGMA user_version").get().user_version !== 2) return;
    db.exec(`
      ALTER TABLE products ADD COLUMN tax_rate INTEGER NOT NULL DEFAULT 16 CHECK (tax_rate IN (0, 16));
      ALTER TABLE lines ADD COLUMN tax_rate INTEGER CHECK (tax_rate IN (0, 16));
      ALTER TABLE lines ADD COLUMN tax INTEGER NOT NULL DEFAULT 0;
      PRAGMA user_version = 3;
    `);
  });
}

if (db.prepare("PRAGMA user_version").get().user_version === 3) {
  transaction(() => {
    if (db.prepare("PRAGMA user_version").get().user_version !== 3) return;
    db.exec(`
      ALTER TABLE products RENAME COLUMN tax_rate TO old_tax_rate;
      ALTER TABLE products ADD COLUMN tax_rate REAL NOT NULL DEFAULT 16
        CHECK (tax_rate BETWEEN 0 AND 100 AND tax_rate = round(tax_rate, 2));
      UPDATE products SET tax_rate = old_tax_rate;
      ALTER TABLE products DROP COLUMN old_tax_rate;

      ALTER TABLE lines RENAME COLUMN tax_rate TO old_tax_rate;
      ALTER TABLE lines ADD COLUMN tax_rate REAL
        CHECK (tax_rate BETWEEN 0 AND 100 AND tax_rate = round(tax_rate, 2));
      UPDATE lines SET tax_rate = old_tax_rate;
      ALTER TABLE lines DROP COLUMN old_tax_rate;
      PRAGMA user_version = 4;
    `);
  });
}

if (db.prepare("PRAGMA user_version").get().user_version === 4) {
  transaction(() => {
    if (db.prepare("PRAGMA user_version").get().user_version !== 4) return;
    db.exec(`
      ALTER TABLE users ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0
        CHECK (deleted IN (0, 1));
      PRAGMA user_version = 5;
    `);
  });
}

if (db.prepare("PRAGMA user_version").get().user_version === 5) {
  transaction(() => {
    if (db.prepare("PRAGMA user_version").get().user_version !== 5) return;
    db.exec(`
      ALTER TABLE products ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0
        CHECK (deleted IN (0, 1));
      PRAGMA user_version = 6;
    `);
  });
}

function paged(sql, table, where, args, order, params, pageSize = 12) {
  const { count } = get(
    "SELECT COUNT(*) AS count FROM " + table + where,
    ...args,
  );
  const page = Math.min(
    Math.ceil(count / pageSize) || 1,
    Math.max(1, Math.trunc(Number(params.get("page"))) || 1),
  );
  return {
    rows: all(
      sql + where + " ORDER BY " + order + " LIMIT ? OFFSET ?",
      ...args,
      pageSize,
      (page - 1) * pageSize,
    ),
    count,
    page,
    pageSize,
  };
}

module.exports = { get, all, run, transaction, paged, readPlaceholder };
