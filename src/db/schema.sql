CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL, password TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'operator')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  description TEXT NOT NULL, price INTEGER NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  image BLOB NOT NULL, mime TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS operations (
  id INTEGER PRIMARY KEY, request_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('sale', 'purchase', 'return')),
  date TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id),
  cashier TEXT NOT NULL, supplier TEXT, reason TEXT, sale_id INTEGER REFERENCES operations(id),
  subtotal INTEGER NOT NULL, tax INTEGER NOT NULL, total INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS lines (
  id INTEGER PRIMARY KEY, operation_id INTEGER NOT NULL REFERENCES operations(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  original_line_id INTEGER REFERENCES lines(id), code TEXT NOT NULL, name TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0), unit INTEGER NOT NULL, amount INTEGER NOT NULL,
  UNIQUE (operation_id, product_id)
);
CREATE INDEX IF NOT EXISTS operations_kind_date ON operations(kind, date);
CREATE INDEX IF NOT EXISTS operations_user_date ON operations(user_id, date);
CREATE INDEX IF NOT EXISTS lines_product ON lines(product_id);
CREATE INDEX IF NOT EXISTS lines_original ON lines(original_line_id);
