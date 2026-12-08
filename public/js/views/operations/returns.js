import { api } from "../../core/api.js";
import {
  $,
  controls,
  escapeHtml,
  message,
  money,
  table,
  totals,
} from "../../core/ui.js";
import { historyPanel } from "./history.js";
import { receiptView } from "./receipt.js";

export function returnsView() {
  const root = $("#view");
  const editor = $("#return-edit", root);
  const sales = $("#sales", root);
  let selection = 0;
  let previewSequence = 0;
  historyPanel(
    sales,
    "sale",
    async (id) => {
      const ticket = ++selection;
      try {
        const record = await api("/operations/" + id);
        if (ticket === selection) edit(record);
      } catch (error) {
        if (ticket === selection) message(sales, error.message, true);
      }
    },
    "Devolver",
  );
  historyPanel($("#returns", root), "return", async (id) => {
    try {
      const record = await api("/operations/" + id);
      if (root.isConnected) receiptView(record, () => location.reload(), true);
    } catch (error) {
      message(root, error.message, true);
    }
  });
  function edit(sale) {
    editor.hidden = false;
    $("h2", editor).textContent = "Venta " + sale.folio;
    message(editor);
    $("#return-lines", editor).innerHTML =
      table(
        [
          "Código",
          "Producto",
          "Vendidas",
          "Disponibles para devolver",
          "Cantidad a devolver",
        ],
        sale.lines.map((line) => [
          escapeHtml(line.code),
          escapeHtml(line.name),
          line.qty,
          line.available,
          '<input aria-label="Cantidad a devolver de ' +
            escapeHtml(line.name) +
            '" name="' +
            line.id +
            '" type="number" min="0" step="1" max="' +
            line.available +
            '" value="0"' +
            (line.available ? "" : " disabled") +
            ">",
        ]),
        [2, 3],
      );
    const form = $("form", editor);
    const submit = $("button", form);
    const output = $("#return-totals", form);
    form.reset();
    submit.disabled = true;
    output.replaceChildren();
    const requestId = crypto.randomUUID();
    previewSequence++;
    function payload() {
      const lines = sale.lines
        .map((line) => ({
          id: line.id,
          qty: Number(controls(form, String(line.id)).value),
        }))
        .filter((line) => line.qty > 0);
      return {
        requestId,
        saleId: sale.id,
        reason: controls(form, "reason").value,
        lines,
      };
    }
    form.oninput = async (event) => {
      if (event.target.name === "reason") return;
      const ticket = ++previewSequence;
      submit.disabled = true;
      output.innerHTML = "";
      const data = payload();
      if (!data.lines.length) return;
      try {
        const result = await api("/operations/return/preview", "POST", data);
        if (ticket !== previewSequence) return;
        output.innerHTML = totals({ "Total a devolver": money(result.total) });
        submit.disabled = false;
      } catch (error) {
        if (ticket === previewSequence) message(editor, error.message, true);
      }
    };
    $("#close-return", editor).onclick = () => {
      previewSequence++;
      editor.hidden = true;
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      submit.disabled = true;
      try {
        const record = await api("/operations/return", "POST", payload());
        if (root.isConnected) receiptView(record, () => location.reload(), false);
      } catch (error) {
        message(editor, error.message, true);
        submit.disabled = false;
      }
    };
    editor.scrollIntoView({ block: "nearest" });
  }
}
