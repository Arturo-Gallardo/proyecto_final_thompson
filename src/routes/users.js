const { all, get, run, transaction, paged } = require("../db");
const { hash } = require("../auth/passwords");
const { fail, field, integer } = require("../lib/validation");
const { send, readBody } = require("../http/response");
const { admin, users } = require("./auth");

async function usersRoutes(req, res, { pathname, params, method, user }) {
  if (method === "GET" && pathname === "/api/staff") {
    return send(
      res,
      user.role === "admin"
        ? all(`SELECT id,name FROM users
               WHERE deleted=0 OR EXISTS (SELECT 1 FROM operations WHERE user_id=users.id)
               ORDER BY name,id`)
        : [user],
    );
  }
  if (pathname === "/api/users" && method === "GET") {
    admin(user);
    const q = (params.get("q") || "").trim();
    return send(
      res,
      paged(
        users,
        "users",
        " WHERE deleted=0 AND (instr(lower(username),lower(?))>0 OR instr(lower(name),lower(?))>0)",
        [q, q],
        "username,id",
        params,
      ),
    );
  }
  const match = /^\/api\/users(?:\/(\d+))?$/.exec(pathname);
  if (match?.[1] && method === "DELETE") {
    admin(user);
    const id = Number(match[1]);
    if (id === user.id) fail("No puedes eliminar tu propia cuenta.", 409);
    // Conservamos la referencia de los movimientos en los reportes.
    const result = run(
      "UPDATE users SET deleted=1,active=0 WHERE id=? AND deleted=0",
      id,
    );
    if (!result.changes) fail("Usuario no encontrado.", 404);
    return send(res, {});
  }
  if (
    match &&
    ((method === "POST" && !match[1]) || (method === "PUT" && match[1]))
  ) {
    admin(user);
    const body = await readBody(req);
    const id = match[1] ? Number(match[1]) : null;
    const username = field(body.username, "usuario", 60);
    const name = field(body.name, "nombre");
    const role = body.role;
    const active = integer(body.active, "el estado", 0, 1);
    if (!["admin", "operator"].includes(role)) fail("Rol inválido.");
    if (id === user.id && (role !== "admin" || !active))
      fail("Tu cuenta debe conservar el acceso de administrador.");
    if (body.password || !id) {
      if (
        typeof body.password !== "string" ||
        body.password.length < 8 ||
        body.password.length > 200
      )
        fail("Usa una contraseña de 8 a 200 caracteres.");
    }
    return send(
      res,
      transaction(() => {
        if (
          get("SELECT id FROM users WHERE username=? AND id<>?", username, id ?? 0)
        )
          fail("Ese usuario ya existe.", 409);
        if (id === null) {
          const result = run(
            "INSERT INTO users(username,name,password,role,active) VALUES(?,?,?,?,?)",
            username,
            name,
            hash(body.password),
            role,
            active,
          );
          return get(users + " WHERE id=?", result.lastInsertRowid);
        }
        if (!get("SELECT id FROM users WHERE id=? AND deleted=0", id))
          fail("Usuario no encontrado.", 404);
        run(
          "UPDATE users SET username=?,name=?,role=?,active=?,password=COALESCE(?,password) WHERE id=?",
          username,
          name,
          role,
          active,
          body.password ? hash(body.password) : null,
          id,
        );
        return get(users + " WHERE id=?", id);
      }),
      id ? 200 : 201,
    );
  }
  fail("Ruta no encontrada.", 404);
}

module.exports = { usersRoutes };
