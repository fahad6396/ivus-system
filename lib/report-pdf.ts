import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from "pdf-lib";

export type ReportKind = "PM" | "REPAIR" | "INSTALL";

export type PartRow = {
  qty?: string | null;
  partNumber?: string | null;
  description?: string | null;
  lot?: string | null;
  price?: string | null;
  reason?: string | null;
};

export type ReportData = {
  kind: ReportKind;
  caseNo?: string | null;
  hospital?: string | null;
  address?: string | null;
  reportedBy?: string | null;
  zip?: string | null;
  city?: string | null;
  contactPerson?: string | null;
  customerPo?: string | null;
  arrivalDate?: string | null;
  arrivalTime?: string | null;
  problem?: string | null;
  service?: string | null;
  systemModel?: string | null;
  systemSn?: string | null;
  softwareVersion?: string | null;
  pimSn?: string | null;
  ffrPimSn?: string | null;
  pimrSn?: string | null;
  engineer?: string | null;
  date?: string | null;
  customerName?: string | null;
  billable?: "YES" | "NO" | null;
  labourHrs?: string | null;
  travelHrs?: string | null;
  labourCost?: string | null;
  travelCost?: string | null;
  parts?: PartRow[];
  rma?: PartRow[];
};

type Pt = { x: number; y: number };

type Layout = {
  file: string;
  pageHeight: number;
  caseNo: Pt;
  hospital: Pt;
  arrivalDate: Pt;
  arrivalTime: Pt;
  address: Pt;
  reportedBy: Pt;
  zip: Pt;
  city: Pt;
  contactPerson?: Pt;
  customerPo?: Pt;
  boxes: { REPAIR: number; PM: number; INSTALL: number };
  boxY: number;
  problem: { x: number; y: number; lead: number; lines: number; width: number };
  service: { x: number; y: number; lead: number; lines: number; width: number };
  systemModel: Pt;
  systemSn: Pt;
  softwareVersion: Pt;
  pimSn: Pt;
  ffrPimSn: Pt;
  pimrSn?: Pt;
  engineer: Pt;
  date: Pt;
  customerName: Pt;
  billable: { YES: number; NO: number; y: number };
  hours: { labourHrs: Pt; travelHrs: Pt; labourCost: Pt; travelCost: Pt };
  partsY: number[];
  rmaY: number[];
};

const COLS = {
  qty: { x: 46, w: 28 },
  partNumber: { x: 81, w: 100 },
  description: { x: 187, w: 235 },
  lot: { x: 428, w: 78 },
  last: { x: 513, w: 50 },
};

// Coordinates are measured from the top-left of the page (in points).
const FSR: Layout = {
  file: "/templates/field-service-report.pdf",
  pageHeight: 841.89,
  caseNo: { x: 474, y: 125 },
  hospital: { x: 118, y: 176 },
  arrivalDate: { x: 358, y: 156 },
  arrivalTime: { x: 472, y: 156 },
  address: { x: 114, y: 201 },
  reportedBy: { x: 132, y: 226.5 },
  zip: { x: 82, y: 252 },
  city: { x: 224, y: 252 },
  contactPerson: { x: 420, y: 237 },
  customerPo: { x: 420, y: 262 },
  boxes: { REPAIR: 123.0, PM: 159.2, INSTALL: 216.8 },
  boxY: 310.5,
  problem: { x: 50, y: 338.5, lead: 9.5, lines: 4, width: 510 },
  service: { x: 50, y: 395, lead: 10.5, lines: 6, width: 510 },
  systemModel: { x: 126, y: 487 },
  systemSn: { x: 283, y: 480 },
  softwareVersion: { x: 472, y: 487 },
  pimSn: { x: 90, y: 514 },
  ffrPimSn: { x: 284, y: 514 },
  pimrSn: { x: 419, y: 514 },
  engineer: { x: 60, y: 694 },
  date: { x: 480, y: 694 },
  customerName: { x: 60, y: 722 },
  billable: { YES: 94.8, NO: 126.4, y: 540.8 },
  hours: {
    labourHrs: { x: 117, y: 555.3 },
    travelHrs: { x: 244, y: 555.3 },
    labourCost: { x: 386, y: 555.3 },
    travelCost: { x: 513.5, y: 555.3 },
  },
  partsY: [597.2, 611.4, 625.6],
  rmaY: [668.2],
};

const INSTALL: Layout = {
  file: "/templates/installation-report.pdf",
  pageHeight: 842,
  caseNo: { x: 474, y: 125 },
  hospital: { x: 118, y: 176 },
  arrivalDate: { x: 358, y: 156 },
  arrivalTime: { x: 472, y: 156 },
  address: { x: 114, y: 201 },
  reportedBy: { x: 132, y: 226.5 },
  zip: { x: 82, y: 252 },
  city: { x: 224, y: 252 },
  boxes: { REPAIR: 122.6, PM: 159.1, INSTALL: 216.7 },
  boxY: 310.5,
  problem: { x: 50, y: 338.5, lead: 9.5, lines: 4, width: 510 },
  service: { x: 50, y: 396, lead: 10.5, lines: 6, width: 510 },
  systemModel: { x: 126, y: 488.7 },
  systemSn: { x: 283, y: 481.7 },
  softwareVersion: { x: 472, y: 488.7 },
  pimSn: { x: 90, y: 515.8 },
  ffrPimSn: { x: 284, y: 515.8 },
  engineer: { x: 60, y: 696.5 },
  date: { x: 480, y: 696.5 },
  customerName: { x: 60, y: 724.5 },
  billable: { YES: 94.6, NO: 126.6, y: 543.9 },
  hours: {
    labourHrs: { x: 117, y: 557.8 },
    travelHrs: { x: 244, y: 557.8 },
    labourCost: { x: 386, y: 557.8 },
    travelCost: { x: 513.5, y: 557.8 },
  },
  partsY: [600.4, 614.8, 628.9],
  rmaY: [671.4],
};

const INK = rgb(0.04, 0.16, 0.44);

function clean(value: string | null | undefined) {
  return (value || "")
    .replace(/\r/g, "")
    .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, "?");
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const out: string[] = [];

  for (const paragraph of text.split("\n")) {
    let line = "";

    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;

      if (font.widthOfTextAtSize(test, size) <= width) {
        line = test;
      } else {
        if (line) out.push(line);
        line = word;
      }
    }

    out.push(line);
  }

  return out;
}

function put(
  page: PDFPage,
  font: PDFFont,
  layout: Layout,
  pt: Pt | undefined,
  value: string | null | undefined,
  size = 8.5,
  maxWidth = 0
) {
  const text = clean(value).replace(/\n/g, " ").trim();
  if (!pt || !text) return;

  let s = size;
  while (maxWidth && s > 6 && font.widthOfTextAtSize(text, s) > maxWidth) {
    s -= 0.5;
  }

  page.drawText(text, {
    x: pt.x,
    y: layout.pageHeight - pt.y,
    size: s,
    font,
    color: INK,
  });
}

function block(
  page: PDFPage,
  font: PDFFont,
  layout: Layout,
  box: Layout["problem"],
  value: string | null | undefined
) {
  const text = clean(value).trim();
  if (!text) return;

  const size = 8.5;
  const lines = wrap(text, font, size, box.width);
  const shown = lines.slice(0, box.lines);

  if (lines.length > box.lines) {
    const last = shown[shown.length - 1];
    shown[shown.length - 1] = last.replace(/.{0,3}$/, "...");
  }

  shown.forEach((line, i) => {
    page.drawText(line, {
      x: box.x,
      y: layout.pageHeight - (box.y + i * box.lead),
      size,
      font,
      color: INK,
    });
  });
}

export async function buildReportPdf(
  data: ReportData,
  templateBytes?: ArrayBuffer | Uint8Array
): Promise<Uint8Array> {
  const layout = data.kind === "INSTALL" ? INSTALL : FSR;

  let bytes = templateBytes;

  if (!bytes) {
    const res = await fetch(layout.file);
    if (!res.ok) throw new Error("Report template not found: " + layout.file);
    bytes = await res.arrayBuffer();
  }

  const pdf = await PDFDocument.load(bytes);
  const page = pdf.getPage(0);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  put(page, font, layout, layout.caseNo, data.caseNo, 8.5, 90);
  put(page, font, layout, layout.hospital, data.hospital, 8.5, 135);
  put(page, font, layout, layout.arrivalDate, data.arrivalDate, 8.5, 90);
  put(page, font, layout, layout.arrivalTime, data.arrivalTime, 8.5, 70);
  put(page, font, layout, layout.address, data.address, 8.5, 140);
  put(page, font, layout, layout.reportedBy, data.reportedBy, 8.5, 140);
  put(page, font, layout, layout.zip, data.zip, 8.5, 100);
  put(page, font, layout, layout.city, data.city, 8.5, 38);
  put(page, font, layout, layout.contactPerson, data.contactPerson, 8.5, 140);
  put(page, font, layout, layout.customerPo, data.customerPo, 8.5, 140);

  const boxKey =
    data.kind === "PM" ? "PM" : data.kind === "REPAIR" ? "REPAIR" : "INSTALL";

  page.drawText("X", {
    x: layout.boxes[boxKey] + 1.8,
    y: layout.pageHeight - layout.boxY,
    size: 10,
    font: bold,
    color: INK,
  });

  block(page, font, layout, layout.problem, data.problem);
  block(page, font, layout, layout.service, data.service);

  put(page, font, layout, layout.systemModel, data.systemModel, 8.5, 90);
  put(page, font, layout, layout.systemSn, data.systemSn, 8.5, 85);
  put(page, font, layout, layout.softwareVersion, data.softwareVersion, 8.5, 85);

  put(page, font, layout, layout.engineer, data.engineer, 8.5, 115);
  put(page, font, layout, layout.date, data.date, 8.5, 75);
  put(page, font, layout, layout.customerName, data.customerName, 8.5, 115);

  if (data.billable) {
    page.drawText("X", {
      x: layout.billable[data.billable] + 1.8,
      y: layout.pageHeight - layout.billable.y,
      size: 10,
      font: bold,
      color: INK,
    });
  }

  put(page, font, layout, layout.hours.labourHrs, data.labourHrs, 8.5, 52);
  put(page, font, layout, layout.hours.travelHrs, data.travelHrs, 8.5, 56);
  put(page, font, layout, layout.hours.labourCost, data.labourCost, 8.5, 48);
  put(page, font, layout, layout.hours.travelCost, data.travelCost, 8.5, 50);

  const rowText = (
    rows: PartRow[] | undefined,
    ys: number[],
    lastKey: "price" | "reason"
  ) => {
    (rows || []).slice(0, ys.length).forEach((row, i) => {
      const y = ys[i];
      put(page, font, layout, { x: COLS.qty.x, y }, row.qty, 8, COLS.qty.w);
      put(page, font, layout, { x: COLS.partNumber.x, y }, row.partNumber, 8, COLS.partNumber.w);
      put(page, font, layout, { x: COLS.description.x, y }, row.description, 8, COLS.description.w);
      put(page, font, layout, { x: COLS.lot.x, y }, row.lot, 8, COLS.lot.w);
      put(page, font, layout, { x: COLS.last.x, y }, row[lastKey], 8, COLS.last.w);
    });
  };

  rowText(data.parts, layout.partsY, "price");
  rowText(data.rma, layout.rmaY, "reason");

  return pdf.save();
}

export function downloadPdf(bytes: Uint8Array, fileName: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
