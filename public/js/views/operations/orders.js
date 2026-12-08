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
  totals,
} from "../../core/ui.js";
import { historyPanel } from "./history.js";
import { receiptView } from "./receipt.js";

export function orderView(kind) {
  const sale = kind === "sale";
  const root = $("#view");
  const scan = $("#scan", root);
  const input = controls(scan, "code");
  const lookup = $("#lookup", root);
  const lookupResults = $("#lookup-results", root);
  const lookupPages = $("#lookup-pages", root);
  const cartForm = $("#cart", root);
  if (!sale) controls(cartForm, "supplier").value = session.business.supplier;
  const cartItems = $("#cart-items", root);
  const cartNotice = $("#cart-notice", root);
  const confirmButton = $("#confirm", root);
  const clearButton = $("#clear-cart", root);
  const cart = new Map();
  const requestId = crypto.randomUUID();
  let previewSequence = 0;
  let lookupSequence = 0;
  let scanning = 0;
  let queue = Promise.resolve();
  let saving = false;
  let validPreview = false;
  let term = "";
  let pageSize = 0;
  let firstProduct = 0;
  let noticeTimer;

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
  function updateCartButtons() {
    const pending = saving || scanning > 0;
    confirmButton.disabled = pending || !validPreview;
    clearButton.disabled = pending || !cart.size;
  }
  // Esperamos los totales del servidor antes de dejar confirmar.
  async function preview() {
    const index = ++previewSequence;
    validPreview = false;
    updateCartButtons();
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
      updateCartButtons();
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
    message(root);
    draw();
    cartNotice.textContent = `Agregado al carrito: ${product.name} (${qty})`;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      cartNotice.textContent = "";
    }, 2400);
  }
  // Si escanean varios seguidos, entran en el mismo orden.
  scan.onsubmit = (event) => {
    event.preventDefault();
    const code = input.value.trim();
    if (saving || !code) return;
    input.value = "";
    input.focus({ preventScroll: true });
    scanning++;
    updateCartButtons();
    queue = queue.then(async () => {
      try {
        add(await api("/products/code?" + query({ code })));
      } catch (error) {
        message(root, error.message, true);
      } finally {
        scanning--;
        updateCartButtons();
      }
    });
  };
  async function search(page = 1) {
    const ticket = ++lookupSequence;
    firstProduct = (page - 1) * pageSize;
    try {
      const result = await api(
        "/products?" + query({ q: term, state: 1, page, pageSize }),
      );
      if (ticket !== lookupSequence) return;
      firstProduct = (result.page - 1) * result.pageSize;
      lookupResults.innerHTML = result.rows.length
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
      lookupResults.onclick = (event) => {
        const item = result.rows.find(
          (row) => row.id === Number(event.target.dataset.add),
        );
        if (!item) return;
        try {
          add(item);
        } catch (error) {
          message(root, error.message, true);
        }
      };
      lookupPages.hidden = result.count <= result.pageSize;
      pagination(lookupPages, result, search);
    } catch (error) {
      if (ticket === lookupSequence) message(root, error.message, true);
    }
  }
  function resizeCatalog() {
    if (!lookupResults.isConnected) return;
    // auto-fill conserva las columnas vacías incluso antes de cargar productos.
    const columns = getComputedStyle(lookupResults).gridTemplateColumns.split(" ").length;
    const nextPageSize = columns * 2;
    if (nextPageSize === pageSize) return;
    pageSize = nextPageSize;
    search(Math.floor(firstProduct / pageSize) + 1);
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
  clearButton.onclick = () => {
    if (clearButton.disabled) return;
    cart.clear();
    clearTimeout(noticeTimer);
    cartNotice.textContent = "";
    draw();
  };
  cartForm.onsubmit = async (event) => {
    event.preventDefault();
    if (saving || !validPreview || scanning) return;
    saving = true;
    updateCartButtons();
    try {
      const record = await api("/operations/" + kind, "POST", payload());
      if (root.isConnected) receiptView(record, () => location.reload(), false);
    } catch (error) {
      message(root, error.message, true);
      saving = false;
      updateCartButtons();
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
  resizeCatalog();
  new ResizeObserver(resizeCatalog).observe(lookupResults);
  if (window.matchMedia("(pointer: fine)").matches) input.focus();
}
