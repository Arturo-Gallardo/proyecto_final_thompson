import { api, session } from "../../core/api.js";
import {
  $,
  cents,
  controls,
  escapeHtml,
  main,
  message,
  money,
  operationTotals,
  pagination,
  productImage,
  query,
  status,
  totals,
  view,
} from "../../core/ui.js";
import { historyHtml, historyPanel } from "./history.js";
import { receiptView } from "./receipt.js";

const titles = { sale: "Ventas", purchase: "Compras" };

export function orderView(kind) {
  const sale = kind === "sale";
  const action = sale ? "venta" : "compra";
  const supplierField = sale
    ? ""
    : `<label>Proveedor<input name="supplier" readonly value="${escapeHtml(session.business.supplier)}"></label>`;
  const root = view(
    titles[kind],
    `
    <div class="order-layout">
      <section class="panel">
        <h2>Catálogo</h2>
        <form id="scan" class="controls scan">
          <label>Código de barras
            <span class="scan-input">
              <span class="barcode" aria-hidden="true"></span>
              <input name="code" required autocomplete="off">
            </span>
          </label>
          <button class="primary">Agregar</button>
        </form>
        <form id="lookup" class="controls">
          <label>Buscar producto<input name="q" placeholder="Nombre o código"></label>
          <button>Buscar</button>
        </form>
        ${status}
        <div id="lookup-results" class="product-grid"></div>
        <div id="lookup-pages" hidden><div class="pages actions"></div></div>
      </section>
      <section class="panel cart-panel">
        <div class="cart-heading">
          <h2>${sale ? "Venta actual" : "Compra actual"}</h2>
          <span id="cart-count"></span>
        </div>
        <form id="cart">
          <div id="cart-items"></div>
          ${supplierField}
          <div id="cart-totals" aria-live="polite"></div>
          <button class="primary" id="confirm">Confirmar ${action}</button>
        </form>
      </section>
    </div>
    <section class="panel" id="history">
      <h2>Historial de ${titles[kind].toLowerCase()}</h2>
      ${historyHtml}
    </section>`,
  );
  const scan = $("#scan", root);
  const input = controls(scan, "code");
  const lookup = $("#lookup", root);
  const cartForm = $("#cart", root);
  const cartItems = $("#cart-items", root);
  const confirmButton = $("#confirm", root);
  const cart = new Map();
  const requestId = crypto.randomUUID();
  let previewSequence = 0;
  let lookupSequence = 0;
  let scanning = 0;
  let queue = Promise.resolve();
  let saving = false;
  let validPreview = false;
  let term = "";

  function payload() {
    return {
      requestId,
      lines: [...cart.values()].map((item) => ({
        id: item.id,
        qty: item.qty,
        unit: item.unit,
      })),
    };
  }
  function updateConfirm() {
    confirmButton.disabled = saving || scanning > 0 || !validPreview;
  }
  // Esperamos los totales del servidor antes de dejar confirmar.
  async function preview() {
    const index = ++previewSequence;
    validPreview = false;
    updateConfirm();
    const output = $("#cart-totals", root);
    output.classList.remove("error");
    output.innerHTML = "";
    if (!cart.size) {
      output.innerHTML = totals({ Total: money(0) });
      return;
    }
    try {
      const data = await api(
        "/operations/" + kind + "/preview",
        "POST",
        payload(),
      );
      if (index !== previewSequence) return;
      for (const line of data.lines) {
        $('[data-amount="' + line.productId + '"]', cartItems).textContent =
          money(line.amount);
        if (sale)
          $('[data-unit="' + line.productId + '"]', cartItems).textContent =
            money(line.unit);
      }
      output.innerHTML = operationTotals(data);
      validPreview = true;
      updateConfirm();
    } catch (error) {
      if (index === previewSequence) {
        output.classList.add("error");
        output.textContent = error.message;
      }
    }
  }
  function draw() {
    $("#cart-count", root).textContent =
      cart.size + (cart.size === 1 ? " producto" : " productos");
    cartItems.innerHTML = cart.size
      ? [...cart.values()]
          .map((item) => {
            const name = escapeHtml(item.name);
            return (
              '<div class="cart-line"><div class="cart-line-head"><strong>' +
              name +
              '</strong><button type="button" class="remove" aria-label="Quitar ' +
              name +
              '" data-remove="' +
              item.id +
              '">×</button></div>' +
              '<div class="cart-line-fields"><label>Cant.<input aria-label="Cantidad de ' +
              name +
              '" type="number" min="1" step="1" max="10000" required data-qty="' +
              item.id +
              '" value="' +
              (Number.isFinite(item.qty) ? item.qty : "") +
              '"></label>' +
              (sale
                ? '<div><small>Precio unit.</small><span data-unit="' +
                  item.id +
                  '"></span></div>'
                : '<label>Costo unit.<input aria-label="Costo unitario de ' +
                  name +
                  '" type="number" min="0" step="0.01" required data-cost="' +
                  item.id +
                  '" value="' +
                  (item.unit === null ? "" : (item.unit / 100).toFixed(2)) +
                  '"></label>') +
              '<div class="line-amount"><small>Importe</small><strong data-amount="' +
              item.id +
              '"></strong></div></div></div>'
            );
          })
          .join("")
      : '<div class="cart-empty">Carrito vacío</div>';
    preview();
  }
  function add(product) {
    if (saving) return;
    const previous = cart.get(product.id);
    const qty = (previous?.qty || 0) + 1;
    if (sale && qty > product.stock)
      throw new Error("Existencias insuficientes para " + product.name + ".");
    cart.set(product.id, {
      ...product,
      qty,
      unit: previous?.unit ?? product.price,
    });
    message(root, "Agregado: " + product.name + ".");
    draw();
  }
  // Si escanean varios seguidos, entran en el mismo orden.
  scan.onsubmit = (event) => {
    event.preventDefault();
    const code = input.value.trim();
    if (saving || !code) return;
    input.value = "";
    input.focus();
    scanning++;
    updateConfirm();
    queue = queue.then(async () => {
      try {
        add(await api("/products/code?" + query({ code })));
      } catch (error) {
        message(root, error.message, true);
      } finally {
        scanning--;
        updateConfirm();
      }
    });
  };
  async function search(page = 1) {
    const ticket = ++lookupSequence;
    try {
      const result = await api(
        "/products?" + query({ q: term, state: 1, page }),
      );
      if (ticket !== lookupSequence) return;
      const box = $("#lookup-results", root);
      box.innerHTML = result.rows.length
        ? result.rows
            .map(
              (item) => `
              <article class="product-card">
                ${productImage(item, "product-picture")}
                <div class="product-info">
                  <h3>${escapeHtml(item.name)}</h3>
                  <small>${escapeHtml(item.code)}</small>
                  <div class="product-meta">
                    <strong>${money(item.price)}</strong>
                    <span class="stock${item.stock ? "" : " unavailable"}">
                      ${item.stock ? item.stock + " en stock" : "Agotado"}
                    </span>
                  </div>
                  <button type="button" class="add-product" data-add="${item.id}"
                    ${sale && !item.stock ? "disabled" : ""}>Agregar</button>
                </div>
              </article>`,
            )
            .join("")
        : '<p class="muted">No se encontraron productos.</p>';
      box.onclick = (event) => {
        const item = result.rows.find(
          (row) => row.id === Number(event.target.dataset.add),
        );
        if (!item) return;
        try {
          add(item);
          if (sale) input.focus();
        } catch (error) {
          message(root, error.message, true);
        }
      };
      const pages = $("#lookup-pages", root);
      pages.hidden = result.count <= result.pageSize;
      pagination(pages, result, search);
    } catch (error) {
      if (ticket === lookupSequence) message(root, error.message, true);
    }
  }
  lookup.onsubmit = (event) => {
    event.preventDefault();
    term = controls(lookup, "q").value;
    search();
  };
  cartItems.oninput = (event) => {
    const node = event.target;
    const item = cart.get(Number(node.dataset.qty || node.dataset.cost));
    if (!item) return;
    if (node.dataset.qty) item.qty = node.valueAsNumber;
    else item.unit = node.validity.valid ? cents(node.value) : null;
    for (const amount of cartItems.querySelectorAll("[data-amount]"))
      amount.textContent = "";
    preview();
  };
  cartItems.onclick = (event) => {
    if (saving || !event.target.dataset.remove) return;
    cart.delete(Number(event.target.dataset.remove));
    draw();
  };
  cartForm.onsubmit = async (event) => {
    event.preventDefault();
    if (saving || !validPreview || scanning) return;
    saving = true;
    updateConfirm();
    try {
      const record = await api("/operations/" + kind, "POST", payload());
      if (root.isConnected) receiptView(record, () => orderView(kind), false);
    } catch (error) {
      message(root, error.message, true);
      saving = false;
      updateConfirm();
    }
  };
  historyPanel($("#history", root), kind, async (id) => {
    try {
      const record = await api("/operations/" + id);
      if (root.isConnected)
        receiptView(
          record,
          () => {
            main.replaceChildren(...screen);
          },
          true,
        );
    } catch (error) {
      message(root, error.message, true);
    }
  });
  const screen = [...main.childNodes];
  draw();
  search();
  if (window.matchMedia("(pointer: fine)").matches) input.focus();
}
