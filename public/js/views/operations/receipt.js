import {
  $,
  escapeHtml,
  message,
  money,
  operationTotals,
  printDocument,
  status,
  storeLogo,
  table,
  view,
} from "../../core/ui.js";

const receipts = {
  sale: {
    title: "Ticket de venta",
    next: "Nueva venta",
    saved: "Venta registrada",
  },
  purchase: {
    title: "Comprobante de compra",
    next: "Nueva compra",
    saved: "Compra registrada",
  },
  return: {
    title: "Devolución",
    next: "Nueva devolución",
    saved: "Devolución registrada",
  },
};

export function receiptView(record, back, copy) {
  const purchase = record.kind === "purchase";
  const returned = record.kind === "return";
  const { title, next, saved } = receipts[record.kind];
  const business = record.business;
  const details = [
    ["Folio", record.folio],
    ["Fecha", record.date],
    [purchase ? "Responsable" : "Cajero", record.cashier],
  ];
  if (purchase) details.push(["Proveedor", record.supplier]);
  if (returned) details.push(["Venta", record.saleFolio]);
  if (returned && record.reason) details.push(["Motivo", record.reason]);

  const items = record.lines.map((line) => [
    line.qty,
    escapeHtml(line.name),
    money(line.unit),
    money(line.amount),
  ]);

  // Este mismo ticket se usa en pantalla y al imprimir.
  const html = `
    <article class="receipt">
      <header class="receipt-head">
        ${storeLogo}
        <strong>${escapeHtml(business.name)}</strong><br>
        ${escapeHtml(business.address)}
        ${business.phone ? `<br>Tel. ${escapeHtml(business.phone)}` : ""}
        <h2>${title}</h2>
        ${copy ? "<strong>COPIA</strong>" : ""}
      </header>
      <p>${details.map(([label, value]) => `${label}: ${escapeHtml(value)}`).join("<br>")}</p>
      ${table(["Cant.", "Artículo", "P. unit.", "Importe"], items, [0, 2, 3])}
      ${operationTotals(record)}
      ${purchase ? "" : `<p>${escapeHtml(business.footer)}</p>`}
    </article>`;

  const root = view(
    copy ? "Comprobante" : saved,
    `
    <div class="actions">
      <button class="primary" id="print-ticket">Imprimir</button>
      <button id="next-operation">${copy ? "Volver" : next}</button>
    </div>
    ${status}
    ${html}`,
  );

  $("#print-ticket", root).onclick = async () => {
    try {
      await printDocument(html, true);
    } catch {
      message(root, "No se pudo abrir la impresión.", true);
    }
  };
  $("#next-operation", root).onclick = back;
}
