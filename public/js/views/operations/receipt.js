import {
  $,
  escapeHtml,
  main,
  message,
  money,
  operationTotals,
  printDocument,
  table,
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

  const content = $("#receipt-template").content.cloneNode(true);
  $("h1", content).textContent = copy ? "Comprobante" : saved;
  const root = $("#view", content);
  const article = $(".receipt", root);
  $("h2", article).textContent = title;
  $("[data-business]", article).textContent = business.name;
  $("[data-address]", article).textContent = business.address;
  if (business.phone) {
    for (const field of article.querySelectorAll("[data-phone]")) field.hidden = false;
    $("span[data-phone]", article).textContent = "Tel. " + business.phone;
  }
  $("[data-copy]", article).hidden = !copy;
  $("[data-details]", article).innerHTML = details
    .map(([label, value]) => label + ": " + escapeHtml(value))
    .join("<br>");
  $("[data-items]", article).innerHTML = table(
    ["Cant.", "Artículo", "P. unit.", "Importe"], items, [0, 2, 3],
  );
  $("[data-totals]", article).innerHTML = operationTotals(record);
  const footer = $("[data-footer]", article);
  footer.hidden = purchase;
  footer.textContent = business.footer;

  $("#print-ticket", root).onclick = async () => {
    try {
      await printDocument(article.cloneNode(true), true);
    } catch {
      message(root, "No se pudo abrir la impresión.", true);
    }
  };
  const nextOperation = $("#next-operation", root);
  nextOperation.textContent = copy ? "Volver" : next;
  nextOperation.onclick = back;
  main.replaceChildren(content);
}
