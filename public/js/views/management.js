import { api, isAdmin } from "../core/api.js";
import { $, busy, controls, message, pagination, query, table } from "../core/ui.js";

export function manageView({ path, label, headers, rowCells, numeric, fill, prepare, canDelete }) {
  const root = $("#view");
  const editable = isAdmin();
  const filter = $("#list-filter", root);
  const editor = $("#editor", root);
  const results = $("#results", root);
  const template = $("#editor-template", root);
  let filters = {};
  let current = 1;
  let sequence = 0;

  async function load(page = 1) {
    const ticket = ++sequence;
    try {
      const result = await api(path + "?" + query({ ...filters, page }));
      if (ticket !== sequence) return;
      current = result.page;
      const columns = editable ? [...headers, "Acciones"] : headers;
      const rows = result.rows.map((row) => {
        const values = rowCells(row);
        if (editable) values.push('<button data-edit="' + row.id + '">Editar</button>');
        return values;
      });
      results.innerHTML = table(columns, rows, numeric);
      results.onclick = (event) => {
        const row = result.rows.find(
          (item) => item.id === Number(event.target.dataset.edit),
        );
        if (row) edit(row);
      };
      pagination(root, result, load);
    } catch (error) {
      if (ticket === sequence) message(root, error.message, true);
    }
  }

  filter.onsubmit = (event) => {
    event.preventDefault();
    filters = Object.fromEntries(new FormData(filter));
    message(root);
    load();
  };
  if (editable) $("#new", root).onclick = () => edit();

  function edit(item) {
    editor.replaceChildren(template.content.cloneNode(true));
    const heading = $("h2", editor);
    heading.textContent = (item ? "Editar " : "Nuevo ") + label;
    const form = $("form", editor);
    const deleteButton = $("#delete", form);
    if (item) controls(form, "active").value = item.active;
    fill(form, item);

    const cancel = $("#cancel", form);
    cancel.onclick = () => editor.replaceChildren();
    const remove = item && canDelete(item);
    deleteButton.hidden = !remove;
    const lock = (locked) => {
      busy(form, locked);
      deleteButton.disabled = locked;
      cancel.disabled = locked;
    };
    const finish = (status) => {
      if (form.isConnected) editor.replaceChildren();
      message(root, status);
      load(current);
    };
    const showError = (error) => {
      message(form.isConnected ? editor : root, error.message, true);
      lock(false);
    };

    if (remove) {
      deleteButton.onclick = async () => {
        if (!window.confirm("¿Eliminar " + item.name + "?")) return;
        lock(true);
        try {
          await api(path + "/" + item.id, "DELETE");
          finish("Se eliminó el " + label + ".");
        } catch (error) {
          showError(error);
        }
      };
    }

    form.onsubmit = async (event) => {
      event.preventDefault();
      lock(true);
      try {
        const data = Object.fromEntries(new FormData(form));
        data.active = Number(data.active);
        if (prepare) await prepare(data);
        await api(path + (item ? "/" + item.id : ""), item ? "PUT" : "POST", data);
        finish("Cambios guardados.");
      } catch (error) {
        showError(error);
      }
    };

    if (item) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      editor.scrollIntoView({ block: "start" });
    }
  }

  load();
}
