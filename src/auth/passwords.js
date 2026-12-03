const { randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");

// Con una sal por usuario, dos contraseñas iguales dan hashes distintos.
function hash(password, salt = randomBytes(16).toString("hex")) {
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
function matches(password, stored) {
  return timingSafeEqual(
    Buffer.from(hash(password, stored.split(":")[0])),
    Buffer.from(stored),
  );
}

module.exports = { hash, matches };
