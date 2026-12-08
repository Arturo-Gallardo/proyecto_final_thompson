import { api, session } from "../core/api.js";
import { startPage } from "../core/page.js";
import {
  $,
  controls,
  escapeHtml,
  message,
  pagination,
  printDocument,
  query,
  table,
  totals,
} from "../core/ui.js";

function reportTable(data) {
  return (
    table(
      data.columns,
      data.rows.map((row) => row.map(escapeHtml)),
      data.numeric,
    ) + totals(data.totals)
  );
}
function reportsView() {
  const root = $("#view");
  const picker = $("#report-type", root);
  const form = $("#report-filter", root);
  const print = $("#print-report", root);
  const download = $("#csv", root);
  const inventoryFilters = $("#inventory-filters", form);
  const dateFilters = $("#date-filters", form);
  const from = controls(form, "from");
  const to = controls(form, "to");
  const user = controls(form, "user");
  const period = $("#period", form);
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
    form.reset();
    inventoryFilters.hidden = inventoryFilters.disabled = type !== "inventory";
    dateFilters.hidden = dateFilters.disabled = type === "inventory";
    $("#period-filter", form).hidden = type !== "movements";
    $("#to-filter", form).hidden = to.disabled = type === "cash";
    $("#staff-filter", form).hidden = user.disabled =
      !["sales", "cash", "movements"].includes(type);
    $("#from-label", form).textContent = type === "cash" ? "Día" : "Desde";
    from.required = type === "cash";
    if (type === "cash") from.value = session.today;
    if (type === "movements") updatePeriod();
    apply();
  }
  function updatePeriod() {
    if (period.value === "custom") return;
    const day = new Date(session.today + "T00:00:00Z");
    if (period.value === "month") day.setUTCDate(1);
    else day.setUTCDate(day.getUTCDate() - Number(period.value));
    from.value = day.toISOString().slice(0, 10);
    to.value = session.today;
  }
  period.onchange = updatePeriod;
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
      const paper = $("#report-paper").content.cloneNode(true);
      $("[data-business]", paper).textContent = session.business.name;
      $("h1", paper).textContent = data.title;
      $("[data-date]", paper).textContent = data.date;
      $("[data-filters]", paper).textContent = data.filters.join(" · ") || "Todos";
      $("[data-results]", paper).innerHTML = reportTable(data);
      $("[data-responsible]", paper).textContent = data.responsible;
      await printDocument(paper);
    } catch (error) {
      if (index === sequence) message(root, error.message, true);
    } finally {
      if (index === sequence) print.disabled = false;
    }
  };
  api("/staff")
    .then((result) => {
      for (const person of result) user.add(new Option(person.name, person.id));
      if (root.isConnected) configure();
    })
    .catch((error) => message(root, error.message, true));
}

startPage(reportsView);
