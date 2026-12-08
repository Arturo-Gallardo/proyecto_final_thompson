import { session } from "../core/api.js";
import { startPage } from "../core/page.js";
import { $, controls, escapeHtml, roleName, stateName } from "../core/ui.js";
import { manageView } from "../views/management.js";

startPage(() => manageView({
  path: "/users",
  label: "usuario",
  headers: ["Usuario", "Nombre", "Rol", "Estado"],
  rowCells: (row) => [
    escapeHtml(row.username),
    escapeHtml(row.name),
    roleName(row.role),
    stateName(row.active),
  ],
  fill(form, item) {
    if (!item) return;
    for (const field of ["username", "name", "role"])
      controls(form, field).value = item[field];
    $("#password-label", form).textContent = "Contraseña nueva (opcional)";
    controls(form, "password").required = false;
  },
  canDelete: (item) => item.id !== session.user.id,
}), true);
