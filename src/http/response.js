const { fail } = require("../lib/validation");

function send(res, body, status = 200, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(
    Buffer.isBuffer(body) || typeof body === "string"
      ? body
      : JSON.stringify(body),
  );
}
async function readBody(req) {
  if (!req.headers["content-type"]?.startsWith("application/json"))
    fail("Envía datos en formato JSON.", 415);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= 3_000_000) chunks.push(chunk);
  }
  if (size > 3_000_000) fail("El archivo es demasiado grande.", 413);
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    fail("JSON inválido.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    fail("Datos inválidos.");
  return body;
}

module.exports = { send, readBody };
