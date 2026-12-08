import { api } from "../core/api.js";
import { $, busy, message } from "../core/ui.js";

const root = $(".login-card");
const form = $("form", root);
const openStore = () => location.replace("/ventas.html");

form.onsubmit = async (event) => {
  event.preventDefault();
  busy(form, true);
  try {
    await api("/login", "POST", Object.fromEntries(new FormData(form)));
    openStore();
  } catch (error) {
    message(root, error.message, true);
    busy(form, false);
  }
};

api("/session").then(openStore).catch(() => {});
