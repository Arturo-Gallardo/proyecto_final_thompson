import { startPage } from "../core/page.js";
import { cents, controls, escapeHtml, money, productImage, stateName } from "../core/ui.js";
import { manageView } from "../views/management.js";

function dataUrl(file) {
  if (file.size > 2_000_000)
    return Promise.reject(new Error("La imagen debe pesar hasta 2 MB."));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}

startPage(() => manageView({
  path: "/products",
  label: "producto",
  headers: ["Imagen", "Código", "Nombre", "Descripción", "Precio", "Existencia", "Estado"],
  numeric: [4, 5],
  rowCells: (row) => [
    productImage(row, "product-image"),
    escapeHtml(row.code),
    escapeHtml(row.name),
    escapeHtml(row.description),
    money(row.price),
    row.stock,
    stateName(row.active),
  ],
  fill(form, item) {
    const stock = controls(form, "stock");
    stock.disabled = Boolean(item);
    stock.closest("label").hidden = stock.disabled;
    if (!item) return;
    for (const field of ["code", "name", "description", "taxRate"])
      controls(form, field).value = item[field];
    controls(form, "price").value = (item.price / 100).toFixed(2);
  },
  async prepare(data) {
    data.price = cents(data.price);
    data.taxRate = Number(data.taxRate);
    if (data.stock !== undefined) data.stock = Number(data.stock);
    data.image = data.image.size ? await dataUrl(data.image) : null;
  },
  canDelete: () => true,
}));
