function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

function field(value, label, max = 160) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    fail("Revisa el campo " + label + ".");
  return value.trim();
}
function integer(value, label, min = 1, max = 1000000) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    fail("Revisa " + label + ".");
  return value;
}

module.exports = { fail, field, integer };
