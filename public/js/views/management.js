import { api, isAdmin } from "../core/api.js";
import {
  $,
  activeOptions,
  busy,
  cents,
  controls,
  escapeHtml,
  message,
  money,
  pagination,
  productImage,
  query,
  roleName,
  roleOptions,
  stateName,
  stateOptions,
  status,
  table,
  view,
} from "../core/ui.js";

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
export function manageView(type) {
  const product = type === "products";
  const editable = isAdmin();
  const label = product ? "producto" : "usuario";
  const path = "/" + type;
  const root = view(
    product ? "Productos e inventario" : "Usuarios",
    `
    <section class="panel">
      <form id="list-filter" class="controls">
        <label>Buscar<input name="q" placeholder="${product ? "Código o nombre" : "Usuario o nombre"}"></label>
        ${product ? `<label>Estado<select name="state">${stateOptions}</select></label>` : ""}
        <button>Buscar</button>
        ${editable ? `<button type="button" id="new" class="primary">Nuevo ${label}</button>` : ""}
      </form>
      ${status}
      <div id="editor"></div>
      <div id="results"></div>
      <div class="pages actions"></div>
    </section>`,
  );
  const filter = $("#list-filter", root);
  const editor = $("#editor", root);
  let filters = {};
  let current = 1;
  let sequence = 0;
  async function load(page = 1) {
    const ticket = ++sequence;
    try {
      const result = await api(path + "?" + query({ ...filters, page }));
      if (ticket !== sequence) return;
      current = result.page;
      const headers = product
        ? [
            "Imagen",
            "Código",
            "Nombre",
            "Descripción",
            "Precio",
            "Existencia",
            "Estado",
          ]
        : ["Usuario", "Nombre", "Rol", "Estado"];
      if (editable) headers.push("Acciones");
      const rows = result.rows.map((row) => {
        const values = product
          ? [
              productImage(row, "product-image"),
              escapeHtml(row.code),
              escapeHtml(row.name),
              escapeHtml(row.description),
              money(row.price),
              row.stock,
              stateName(row.active),
            ]
          : [
              escapeHtml(row.username),
              escapeHtml(row.name),
              roleName(row.role),
              stateName(row.active),
            ];
        if (editable)
          values.push('<button data-edit="' + row.id + '">Editar</button>');
        return values;
      });
      const results = $("#results", root);
      results.innerHTML = table(headers, rows, product ? [4, 5] : []);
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
    const fields = product
      ? `
        <label>Código<input name="code" required maxlength="120"></label>
        <label>Nombre<input name="name" required></label>
        <label>Descripción<textarea name="description" required maxlength="500"></textarea></label>
        <div class="price-fields">
          <label>Precio final (IVA incluido)<input name="price" type="number" min="0" step="0.01" required></label>
          <label>Tasa de IVA (%)<input name="taxRate" type="number" min="0" max="100" step="0.01" value="16" required></label>
        </div>
        <label>Imagen (opcional)<input name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label>`
      : `
        <label>Usuario<input name="username" required maxlength="60"></label>
        <label>Nombre<input name="name" required></label>
        <label>${item ? "Contraseña nueva (opcional)" : "Contraseña"}
          <input name="password" type="password" minlength="8" ${item ? "" : "required"}>
        </label>
        <label>Rol<select name="role">${roleOptions}</select></label>`;
    editor.innerHTML = `
      <section class="panel">
        <h2>${item ? "Editar" : "Nuevo"} ${label}</h2>
        <form class="stack">
          ${fields}
          <label>Estado<select name="active">${activeOptions}</select></label>
          <div class="actions">
            <button class="primary">Guardar</button>
            <button type="button" id="cancel">Cancelar</button>
            ${product && item ? '<button type="button" id="delete" class="danger">Eliminar</button>' : ""}
          </div>
        </form>
        ${status}
      </section>`;
    const form = $("form", editor);
    if (item) {
      const values = product
        ? {
            code: item.code,
            name: item.name,
            description: item.description,
            price: (item.price / 100).toFixed(2),
            taxRate: item.taxRate,
          }
        : { username: item.username, name: item.name, role: item.role };
      for (const [key, value] of Object.entries({
        ...values,
        active: item.active,
      }))
        controls(form, key).value = value;
    } else if (!product) {
      controls(form, "role").value = "operator";
    }
    $("#cancel", editor).onclick = () => {
      editor.innerHTML = "";
    };
    if (product && item)
      $("#delete", editor).onclick = async (event) => {
        if (!window.confirm("¿Eliminar " + item.name + "?")) return;
        const button = event.currentTarget;
        button.disabled = true;
        try {
          await api(path + "/" + item.id, "DELETE");
          editor.innerHTML = "";
          message(root, "Producto eliminado.");
          load(current);
        } catch (error) {
          message(editor, error.message, true);
          button.disabled = false;
        }
      };
    form.onsubmit = async (event) => {
      event.preventDefault();
      busy(form, true);
      try {
        const data = Object.fromEntries(new FormData(form));
        data.active = Number(data.active);
        if (product) {
          data.price = cents(data.price);
          data.taxRate = Number(data.taxRate);
          data.image = data.image.size ? await dataUrl(data.image) : null;
        }
        await api(
          path + (item ? "/" + item.id : ""),
          item ? "PUT" : "POST",
          data,
        );
        editor.innerHTML = "";
        message(root, "Cambios guardados.");
        load(current);
      } catch (error) {
        message(editor, error.message, true);
        busy(form, false);
      }
    };
  }
  load();
}
