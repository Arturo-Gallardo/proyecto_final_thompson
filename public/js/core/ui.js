const $ = (selector, root = document) => root.querySelector(selector);
const main = $("#main");

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
const money = (cents) => "$" + (cents / 100).toFixed(2);
const cents = (amount) => Math.round(Number(amount) * 100);
const query = (values) => new URLSearchParams(values).toString();
const roleName = (role) => (role === "admin" ? "Administrador" : "Operador");
const stateName = (active) =>
  '<span class="stock' +
  (active ? '">Activo' : ' unavailable">Inactivo') +
  "</span>";

function message(root, value = "", error = false) {
  const node = $(".message", root);
  if (node) {
    node.textContent = value;
    node.classList.toggle("error", error);
  }
}
const status = '<p class="message" role="status"></p>';
const storeLogo =
  '<img class="store-logo" src="/images/law-logo.png" alt="Supermercado LAW" width="1672" height="941">';
const activeOptions =
  '<option value="1">Activo</option><option value="0">Inactivo</option>';
const stateOptions = '<option value="">Todos</option>' + activeOptions;
const roleOptions =
  '<option value="admin">Administrador</option><option value="operator">Operador</option>';
function table(headers, rows, numeric = []) {
  const cells = (tag, values) =>
    values
      .map(
        (v, i) =>
          "<" +
          tag +
          (numeric.includes(i) ? ' class="numeric"' : "") +
          ">" +
          v +
          "</" +
          tag +
          ">",
      )
      .join("");
  return (
    '<div class="table-scroll"><table><thead><tr>' +
    cells("th", headers.map(escapeHtml)) +
    "</tr></thead><tbody>" +
    (rows.length
      ? rows.map((row) => "<tr>" + cells("td", row) + "</tr>").join("")
      : '<tr><td colspan="' + headers.length + '">Sin resultados</td></tr>') +
    "</tbody></table></div>"
  );
}
function pagination(root, result, load) {
  const { page, count, pageSize } = result;
  const last = Math.ceil(count / pageSize) || 1;
  const box = $(".pages", root);
  box.innerHTML =
    "<span>" +
    count +
    " resultados · Página " +
    page +
    " de " +
    last +
    "</span> " +
    '<button type="button" data-dir="-1"' +
    (page <= 1 ? " disabled" : "") +
    ">Anterior</button> " +
    '<button type="button" data-dir="1"' +
    (page >= last ? " disabled" : "") +
    ">Siguiente</button>";
  box.onclick = (event) => {
    const direction = Number(event.target.dataset.dir);
    if (direction) load(page + direction);
  };
}
function controls(root, name) {
  return root.elements.namedItem(name);
}
function busy(form, value) {
  for (const button of form.querySelectorAll(
    'button[type="submit"],button:not([type])',
  ))
    button.disabled = value;
}
function totals(data) {
  return (
    '<div class="totals">' +
    Object.entries(data)
      .map(
        ([label, value]) =>
          "<div" +
          (label === "Total" ? ' class="grand-total"' : "") +
          "><strong>" +
          escapeHtml(label) +
          "</strong><span>" +
          escapeHtml(value) +
          "</span></div>",
      )
      .join("") +
    "</div>"
  );
}
function operationTotals(record) {
  const amounts = {};
  const rates = Object.keys(record.taxBreakdown);
  if (rates.length) {
    const percentages = rates.map((rate) => rate + "%").join(" y ");
    amounts["IVA incluido (" + percentages + ")"] = money(record.tax);
  }
  amounts.Total = money(record.total);
  return totals(amounts);
}
function view(title, html) {
  main.innerHTML =
    '<div class="page-head"><h1>' +
    escapeHtml(title) +
    '</h1></div><div id="view">' +
    html +
    "</div>";
  return $("#view");
}

function productImage(product, style) {
  const name = escapeHtml(product.name);
  return (
    '<button type="button" class="' +
    style +
    '" data-preview-name="' +
    name +
    '" aria-label="Ver imagen de ' +
    name +
    '"><img src="/api/products/' +
    product.id +
    '/image" alt=""></button>'
  );
}
main.addEventListener("click", (event) => {
  const button = event.target.closest("[data-preview-name]");
  if (!button) return;
  const dialog = $("#product-preview");
  const name = button.dataset.previewName;
  $("#preview-title", dialog).textContent = name;
  const image = $("#preview-image", dialog);
  image.src = $("img", button).src;
  image.alt = name;
  dialog.showModal();
});

// El navegador imprime esta copia y al cerrar el diálogo la quitamos.
async function printDocument(html, ticket = false) {
  const output = $("#print");
  const page = document.createElement("style");
  page.textContent = ticket
    ? "@page { size: auto; margin: 3mm; }"
    : "@page { size: A4; margin: 12mm; }";
  output.innerHTML = html;
  document.head.append(page);
  const cleanup = () => {
    page.remove();
    output.replaceChildren();
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  try {
    const images = Array.from(output.querySelectorAll("img"));
    await Promise.all(images.map((image) => image.decode()));
    window.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}

export {
  $,
  main,
  escapeHtml,
  money,
  cents,
  query,
  roleName,
  stateName,
  message,
  status,
  storeLogo,
  activeOptions,
  stateOptions,
  roleOptions,
  table,
  pagination,
  controls,
  busy,
  totals,
  operationTotals,
  view,
  productImage,
  printDocument,
};
