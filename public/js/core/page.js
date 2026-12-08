import { api, isAdmin, setSession } from "./api.js";
import { $, main, roleName } from "./ui.js";

const login = () => location.replace("/");

export async function startPage(initialize, adminOnly = false) {
  let result;
  try {
    result = await api("/session");
  } catch {
    login();
    return;
  }

  setSession(result);
  if (adminOnly && !isAdmin()) {
    location.replace("/ventas.html");
    return;
  }

  $("#store-name").textContent = result.business.name;
  $("#identity").textContent = result.user.name;
  $("#role").textContent = roleName(result.user.role);
  for (const element of document.querySelectorAll("[data-admin-only]")) {
    if (isAdmin()) element.hidden = false;
    else element.remove();
  }

  document.addEventListener("session-expired", login);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
  $("#logout").onclick = async () => {
    try {
      await api("/logout", "POST");
      login();
    } catch (error) {
      window.alert(error.message);
    }
  };

  document.body.classList.add("signed-in");
  $("#header").hidden = false;
  main.hidden = false;
  initialize();
}
