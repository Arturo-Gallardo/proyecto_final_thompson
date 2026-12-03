import { api, isAdmin, session, setSession } from "./js/core/api.js";
import {
  $,
  busy,
  escapeHtml,
  main,
  message,
  roleName,
  status,
  storeLogo,
} from "./js/core/ui.js";
import { manageView } from "./js/views/management.js";
import { orderView } from "./js/views/operations/orders.js";
import { returnsView } from "./js/views/operations/returns.js";
import { reportsView } from "./js/views/reports.js";

const nav = $("#nav");

function login() {
  setSession(null);
  $("#header").hidden = true;
  document.body.classList.remove("signed-in");
  main.innerHTML = `
    <section class="login-card">
      <div class="login-banner"><strong class="brand">${escapeHtml(document.title)}</strong>${storeLogo}</div>
      <div class="login-form">
        <h1>Iniciar sesión</h1>
        <form class="stack">
          <label>Usuario<input name="username" required autocomplete="username"></label>
          <label>Contraseña<input name="password" type="password" required autocomplete="current-password"></label>
          <button class="primary">Entrar</button>
        </form>
        ${status}
      </div>
    </section>`;
  const root = $(".login-card", main);
  const form = $("form", root);
  form.onsubmit = async (event) => {
    event.preventDefault();
    busy(form, true);
    try {
      start(
        await api("/login", "POST", Object.fromEntries(new FormData(form))),
      );
    } catch (error) {
      message(root, error.message, true);
      busy(form, false);
    }
  };
}
function start(result) {
  setSession(result);
  document.body.classList.add("signed-in");
  $("#header").hidden = false;
  $("#store-name").textContent = result.business.name;
  $("#identity").textContent = result.user.name;
  $("#role").textContent = roleName(result.user.role);
  const entries = [
    ["sale", "Ventas"],
    ["return", "Devoluciones"],
    ["products", "Productos"],
    ["reports", "Reportes"],
  ];
  if (isAdmin()) entries.splice(1, 0, ["purchase", "Compras"]);
  if (isAdmin()) entries.push(["users", "Usuarios"]);
  nav.innerHTML = entries
    .map(
      ([id, label]) =>
        `<button type="button" data-view="${id}">${label}</button>`,
    )
    .join("");
  nav.onclick = (event) => {
    const button = event.target.closest("[data-view]");
    if (button) navigate(button.dataset.view);
  };
  navigate("sale");
}
function navigate(id) {
  for (const button of nav.querySelectorAll("button")) {
    if (button.dataset.view === id) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (id === "sale" || id === "purchase") orderView(id);
  if (id === "return") returnsView();
  if (id === "products" || id === "users") manageView(id);
  if (id === "reports") reportsView();
}
$("#logout").onclick = async () => {
  try {
    await api("/logout", "POST");
    login();
  } catch (error) {
    if (session) window.alert(error.message);
  }
};

document.addEventListener("session-expired", login);
api("/session").then(start).catch(login);
