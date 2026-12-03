export let session = null;
export const isAdmin = () => session.user.role === "admin";

export function setSession(value) {
  session = value;
}

// Si la sesión venció, regresamos al inicio.
export async function api(path, method = "GET", data) {
  const response = await fetch("/api" + path, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && session)
      document.dispatchEvent(new Event("session-expired"));
    throw new Error(result.error);
  }
  return result;
}
