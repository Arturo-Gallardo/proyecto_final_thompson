import { api } from "../../core/api.js";
import {
  $,
  controls,
  escapeHtml,
  message,
  money,
  pagination,
  query,
  status,
  table,
} from "../../core/ui.js";

export function historyPanel(root, kind, select, label = "Ver") {
  const form = $("form", root);
  let applied = "";
  let sequence = 0;
  async function load(page = 1) {
    const ticket = ++sequence;
    try {
      const result = await api(
        "/operations?" + query({ kind, q: applied, page }),
      );
      if (ticket !== sequence) return;
      const rows = result.rows.map((item) => [
        escapeHtml(item.folio),
        escapeHtml(item.date),
        escapeHtml(item.supplier || item.cashier),
        money(item.total),
        '<button data-record="' + item.id + '">' + label + "</button>",
      ]);
      const results = $(".results", root);
      results.innerHTML = table(
        [
          "Folio",
          "Fecha",
          kind === "purchase" ? "Proveedor" : "Usuario",
          "Total",
          "Acciones",
        ],
        rows,
        [3],
      );
      results.onclick = (event) => {
        const id = Number(event.target.dataset.record);
        if (id) select(id);
      };
      pagination(root, result, load);
    } catch (error) {
      if (ticket === sequence) message(root, error.message, true);
    }
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    applied = controls(form, "q").value;
    message(root);
    load();
  };
  load();
}
export const historyHtml =
  '<form class="controls"><label>Folio<input name="q"></label><button>Buscar</button></form>' +
  status +
  '<div class="results"></div><div class="pages actions"></div>';
