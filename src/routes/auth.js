const { randomBytes } = require("node:crypto");
const { get } = require("../db");
const { matches } = require("../auth/passwords");
const { business, now } = require("../domain/business");
const { fail, field } = require("../lib/validation");
const { send, readBody } = require("../http/response");

const sessions = new Map();
const cookieName = "pos_session";
const duration = 8 * 60 * 60 * 1000;
const users = "SELECT id,username,name,role,active FROM users";

function getSession(req) {
  const token = req.headers.cookie
    ?.split("; ")
    .find((value) => value.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  const session = sessions.get(token);
  const user =
    session?.expires > Date.now()
      ? get(users + " WHERE id=? AND active=1 AND deleted=0", session.id)
      : null;
  if (session && !user) sessions.delete(token);
  return { token, user };
}

async function authRoutes(req, res, { pathname, method, token, user }) {
  if (method === "POST" && pathname === "/api/login") {
    const body = await readBody(req);
    const account = get(
      "SELECT * FROM users WHERE username=? AND active=1 AND deleted=0",
      field(body.username, "usuario"),
    );
    if (
      !account ||
      typeof body.password !== "string" ||
      body.password.length > 200 ||
      !matches(body.password, account.password)
    ) {
      fail("Usuario o contraseña incorrectos.", 401);
    }
    for (const [key, value] of sessions) {
      if (key === token || value.expires <= Date.now()) sessions.delete(key);
    }
    const newToken = randomBytes(32).toString("hex");
    sessions.set(newToken, { id: account.id, expires: Date.now() + duration });
    return send(
      res,
      {
        user: get(users + " WHERE id=?", account.id),
        business,
        today: now().slice(0, 10),
      },
      200,
      {
        "Set-Cookie":
          cookieName +
          "=" +
          newToken +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
          duration / 1000,
      },
    );
  }
  if (method === "GET" && pathname === "/api/session")
    return send(res, { user, business, today: now().slice(0, 10) });
  if (method === "POST" && pathname === "/api/logout") {
    sessions.delete(token);
    return send(res, {}, 200, {
      "Set-Cookie":
        cookieName + "=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
    });
  }
  fail("Ruta no encontrada.", 404);
}

function admin(user) {
  if (user.role !== "admin")
    fail("Esta acción requiere permisos de administrador.", 403);
}

module.exports = { getSession, authRoutes, admin, users };
