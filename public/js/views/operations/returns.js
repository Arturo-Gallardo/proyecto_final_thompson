import { api } from "../../core/api.js";
import {
  $,
  controls,
  escapeHtml,
  message,
  money,
  status,
  table,
  totals,
  view,
} from "../../core/ui.js";
import { historyHtml, historyPanel } from "./history.js";
import { receiptView } from "./receipt.js";

export function returnsView() {
  const root = view(
    "Devoluciones",
    '<section id="return-edit" class="panel" hidden></section><div class="split">' +
      '<section id="sales" class="panel"><h2>Ventas</h2>' +
      historyHtml +
      "</section>" +
      '<section id="returns" class="panel"><h2>Historial de devoluciones</h2>' +
      historyHtml +
      "</section></div>",
  );
  const editor = $("#return-edit", root);
  const sales = $("#sales", root);
  let selection = 0;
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
      if (root.isConnected) receiptView(record, returnsView, true);
    } catch (error) {
      message(root, error.message, true);
    }
  });
  function edit(sale) {
    editor.hidden = false;
    editor.innerHTML =
      "<h2>Venta " +
      escapeHtml(sale.folio) +
      "</h2><form>" +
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
      ) +
      '<label>Motivo (opcional)<textarea name="reason" maxlength="250"></textarea></label><div id="return-totals"></div>' +
      '<div class="actions"><button class="primary" disabled>Confirmar devolución</button><button type="button" id="close-return">Cancelar</button></div>' +
      "</form>" +
      status;
    const form = $("form", editor);
    const submit = $("button", form);
    const output = $("#return-totals", form);
    const requestId = crypto.randomUUID();
    let sequence = 0;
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
      const ticket = ++sequence;
      submit.disabled = true;
      output.innerHTML = "";
      const data = payload();
      if (!data.lines.length) return;
      try {
        const result = await api("/operations/return/preview", "POST", data);
        if (ticket !== sequence) return;
        output.innerHTML = totals({ "Total a devolver": money(result.total) });
        submit.disabled = false;
      } catch (error) {
        if (ticket === sequence) message(editor, error.message, true);
      }
    };
    $("#close-return", editor).onclick = () => {
      editor.hidden = true;
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      submit.disabled = true;
      try {
        const record = await api("/operations/return", "POST", payload());
        if (root.isConnected) receiptView(record, returnsView, false);
      } catch (error) {
        message(editor, error.message, true);
        submit.disabled = false;
      }
    };
    editor.scrollIntoView({ block: "nearest" });
  }
}
