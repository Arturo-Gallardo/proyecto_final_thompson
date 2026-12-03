import { api, isAdmin, session } from "../core/api.js";
import {
  $,
  controls,
  escapeHtml,
  message,
  pagination,
  printDocument,
  query,
  stateOptions,
  status,
  storeLogo,
  table,
  totals,
  view,
} from "../core/ui.js";

const reportNames = {
  inventory: "Inventario actual",
  sales: "Ventas por rango",
  detail: "Detalle de ventas",
  purchases: "Compras por rango",
  returns: "Devoluciones por rango",
  cash: "Corte de caja",
  movements: "Movimientos por usuario",
};
function reportTable(data) {
  return (
    table(
      data.columns,
      data.rows.map((row) => row.map(escapeHtml)),
      data.numeric,
    ) + totals(data.totals)
  );
}
export function reportsView() {
  const root = view(
    "Reportes",
    '<section class="panel"><label class="report-picker">Reporte<select id="report-type">' +
      Object.entries(reportNames)
        .filter(([key]) => key !== "purchases" || isAdmin())
        .map(
          ([key, label]) =>
            '<option value="' + key + '">' + label + "</option>",
        )
        .join("") +
      "</select></label>" +
      '<form id="report-filter" class="controls"></form><div class="actions"><button class="primary" id="print-report" disabled>Imprimir reporte</button>' +
      '<a class="button" id="csv" hidden>Exportar CSV</a></div>' +
      status +
      '<div id="report-results"></div><div class="pages actions"></div></section>',
  );
  const picker = $("#report-type", root);
  const form = $("#report-filter", root);
  const print = $("#print-report", root);
  const download = $("#csv", root);
  let staff = [];
  let applied = null;
  let sequence = 0;

  function reset() {
    sequence++;
    applied = null;
    print.disabled = true;
    download.hidden = true;
    $("#report-results", root).replaceChildren();
    $(".pages", root).replaceChildren();
  }
  function configure() {
    reset();
    const type = picker.value;
    form.innerHTML =
      (type === "inventory"
        ? '<label>Buscar<input name="q" placeholder="Código o nombre"></label><label>Estado<select name="state">' +
          stateOptions +
          "</select></label>"
        : (type === "movements"
            ? '<label>Periodo<select id="period"><option value="0">Diario</option>' +
              '<option value="6">Semanal</option><option value="month">Mensual</option><option value="custom">Personalizado</option></select></label>'
            : "") +
          "<label>" +
          (type === "cash" ? "Día" : "Desde") +
          '<input type="date" name="from"></label>' +
          (type === "cash"
            ? ""
            : '<label>Hasta<input type="date" name="to"></label>') +
          (["sales", "cash", "movements"].includes(type)
            ? '<label>Usuario<select name="user"><option value="">Todos</option>' +
              staff
                .map(
                  (person) =>
                    '<option value="' +
                    person.id +
                    '">' +
                    escapeHtml(person.name) +
                    "</option>",
                )
                .join("") +
              "</select></label>"
            : "")) + "<button>Aplicar filtros</button>";
    if (type === "cash") {
      controls(form, "from").value = session.today;
      controls(form, "from").required = true;
    }
    if (type === "movements") {
      const period = $("#period", form);
      const updatePeriod = () => {
        if (period.value === "custom") return;
        const day = new Date(session.today + "T00:00:00Z");
        if (period.value === "month") day.setUTCDate(1);
        else day.setUTCDate(day.getUTCDate() - Number(period.value));
        controls(form, "from").value = day.toISOString().slice(0, 10);
        controls(form, "to").value = session.today;
      };
      period.onchange = updatePeriod;
      updatePeriod();
    }
    apply();
  }
  // La tabla, el CSV y la impresión usan los filtros que ya se aplicaron.
  function apply() {
    applied = {
      type: picker.value,
      filters: Object.fromEntries(new FormData(form)),
    };
    load();
  }
  async function load(page = 1) {
    const value = applied;
    const index = ++sequence;
    print.disabled = true;
    download.hidden = true;
    message(root);
    try {
      const data = await api(
        "/reports/" + value.type + "?" + query({ ...value.filters, page }),
      );
      if (index !== sequence) return;
      $("#report-results", root).innerHTML = reportTable(data);
      pagination(root, data, load);
      print.disabled = false;
      download.hidden = false;
      download.href =
        "/api/reports/" + value.type + "/csv?" + query(value.filters);
    } catch (error) {
      if (index !== sequence) return;
      $("#report-results", root).replaceChildren();
      $(".pages", root).replaceChildren();
      message(root, error.message, true);
    }
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    apply();
  };
  picker.onchange = configure;
  print.onclick = async () => {
    const value = applied;
    const index = sequence;
    print.disabled = true;
    try {
      const data = await api(
        "/reports/" + value.type + "?" + query({ ...value.filters, print: 1 }),
      );
      if (index !== sequence || !root.isConnected) return;
      const html =
        '<article class="report-paper">' +
        storeLogo +
        "<strong>" +
        escapeHtml(session.business.name) +
        "</strong><h1>" +
        escapeHtml(data.title) +
        "</h1>" +
        "<p>Generado: " +
        escapeHtml(data.date) +
        "<br>Filtros: " +
        escapeHtml(data.filters.join(" · ") || "Todos") +
        "</p>" +
        reportTable(data) +
        '<footer class="report-footer">Responsable: ' +
        escapeHtml(data.responsible) +
        "<br>Firma o Vo. Bo. __________________________</footer></article>";
      await printDocument(html);
    } catch (error) {
      if (index === sequence) message(root, error.message, true);
    } finally {
      if (index === sequence) print.disabled = false;
    }
  };
  api("/staff")
    .then((result) => {
      staff = result;
      if (root.isConnected) configure();
    })
    .catch((error) => message(root, error.message, true));
}
