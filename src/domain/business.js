const business = {
  name: "Tienda de abarrotes",
  supplier: "abarrotes",
  address: process.env.POS_ADDRESS?.trim() ||
    "Carretera Municipal Libre, Lote Higueras, km 3, Genaro Estrada, C.P. 82199, Mazatlán, Sinaloa",
  phone: process.env.POS_PHONE?.trim() || "669 427 6117",
  footer: "Conserve su ticket para cambios o devoluciones.",
};
const dateFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Mazatlan",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const now = () => dateFormat.format(new Date());
const folio = (kind, id) =>
  ({ sale: "V", purchase: "C", return: "D" })[kind] +
  "-" +
  String(id).padStart(6, "0");

module.exports = { business, now, folio };
