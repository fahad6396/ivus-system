"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Download } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activity-log";
import SearchSelect from "@/components/SearchSelect";
import {
  buildReportPdf,
  downloadPdf,
  type PartRow,
  type ReportKind,
} from "@/lib/report-pdf";

type DeviceRow = {
  id: string;
  device_description: string;
  serial_number: string;
  customer_name: string | null;
  city: string | null;
  software_version: string | null;
};

type FormState = {
  caseNo: string;
  arrivalDate: string;
  arrivalTime: string;
  hospital: string;
  address: string;
  reportedBy: string;
  zip: string;
  city: string;
  contactPerson: string;
  customerPo: string;
  problem: string;
  service: string;
  systemModel: string;
  systemSn: string;
  softwareVersion: string;
  billable: "" | "YES" | "NO";
  labourHrs: string;
  travelHrs: string;
  labourCost: string;
  travelCost: string;
  engineer: string;
  date: string;
  customerName: string;
};

const emptyPart = (): PartRow => ({
  qty: "",
  partNumber: "",
  description: "",
  lot: "",
  price: "",
  reason: "",
});

const today = () => new Date().toLocaleDateString("en-CA");

function emptyForm(): FormState {
  return {
    caseNo: "",
    arrivalDate: today(),
    arrivalTime: "",
    hospital: "",
    address: "",
    reportedBy: "",
    zip: "",
    city: "",
    contactPerson: "",
    customerPo: "",
    problem: "",
    service: "",
    systemModel: "",
    systemSn: "",
    softwareVersion: "",
    billable: "",
    labourHrs: "",
    travelHrs: "",
    labourCost: "",
    travelCost: "",
    engineer: "",
    date: today(),
    customerName: "",
  };
}

function defaultProblem(kind: ReportKind, model: string) {
  const name = model || "the device";
  if (kind === "PM") return `Scheduled preventive maintenance (PPM) for ${name}.`;
  if (kind === "INSTALL") return `Installation of ${name}.`;
  return "";
}

function defaultService(kind: ReportKind, model: string) {
  const name = model || "the device";
  if (kind === "PM")
    return "Preventive maintenance performed according to the maintenance schedule.";
  if (kind === "INSTALL")
    return `Installed and configured ${name}; functional tests completed.`;
  return "";
}

const KIND_LABEL: Record<ReportKind, string> = {
  PM: "Generate PM",
  REPAIR: "Generate CM",
  INSTALL: "Generate Installation",
};

const inputClass =
  "mt-1.5 w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm";

export default function ReportsPage() {
  const [kind, setKind] = useState<ReportKind>("PM");
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [deviceLabel, setDeviceLabel] = useState("All");
  const [form, setForm] = useState<FormState>(emptyForm());
  const [parts, setParts] = useState<PartRow[]>([
    emptyPart(),
    emptyPart(),
    emptyPart(),
  ]);
  const [rma, setRma] = useState<PartRow[]>([emptyPart()]);
  const [attach, setAttach] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);

  const lastDefaults = useRef({ problem: "", service: "" });

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("devices_v2")
        .select(
          "id, device_description, serial_number, customer_name, city, software_version"
        )
        .order("customer_name");

      setDevices((data as DeviceRow[]) || []);
    }

    load();
  }, []);

  const labels = useMemo(
    () =>
      devices.map((d) => ({
        label: `${d.serial_number} • ${d.device_description} • ${
          d.customer_name || "-"
        }`,
        device: d,
      })),
    [devices]
  );

  const selected = useMemo(
    () => labels.find((l) => l.label === deviceLabel)?.device || null,
    [labels, deviceLabel]
  );

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function applyDefaults(nextKind: ReportKind, model: string) {
    const problem = defaultProblem(nextKind, model);
    const service = defaultService(nextKind, model);

    setForm((current) => ({
      ...current,
      problem:
        !current.problem || current.problem === lastDefaults.current.problem
          ? problem
          : current.problem,
      service:
        !current.service || current.service === lastDefaults.current.service
          ? service
          : current.service,
    }));

    lastDefaults.current = { problem, service };
  }

  function changeKind(next: ReportKind) {
    setKind(next);
    applyDefaults(next, form.systemModel);
  }

  function pickDevice(label: string) {
    setDeviceLabel(label);

    const device = labels.find((l) => l.label === label)?.device;

    if (!device) return;

    setForm((current) => ({
      ...current,
      hospital: device.customer_name || "",
      address: device.city || "",
      city: device.city || "",
      systemModel: device.device_description || "",
      systemSn: device.serial_number || "",
      softwareVersion: device.software_version || "",
    }));

    applyDefaults(kind, device.device_description || "");
  }

  function setRow(
    rows: PartRow[],
    setRows: (rows: PartRow[]) => void,
    index: number,
    key: keyof PartRow,
    value: string
  ) {
    setRows(rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
  }

  async function generate() {
    setBusy(true);
    setMessage("");
    setOk(false);

    try {
      const bytes = await buildReportPdf({
        kind,
        caseNo: form.caseNo,
        hospital: form.hospital,
        address: form.address,
        reportedBy: form.reportedBy,
        zip: form.zip,
        city: form.city,
        contactPerson: form.contactPerson,
        customerPo: form.customerPo,
        arrivalDate: form.arrivalDate,
        arrivalTime: form.arrivalTime,
        problem: form.problem,
        service: form.service,
        systemModel: form.systemModel,
        systemSn: form.systemSn,
        softwareVersion: form.softwareVersion,
        billable: form.billable || null,
        labourHrs: form.labourHrs,
        travelHrs: form.travelHrs,
        labourCost: form.labourCost,
        travelCost: form.travelCost,
        engineer: form.engineer,
        date: form.date,
        customerName: form.customerName,
        parts,
        rma,
      });

      const prefix =
        kind === "PM" ? "PPM" : kind === "REPAIR" ? "CM" : "Installation";
      const serial = (form.systemSn || "device").replace(/[^a-zA-Z0-9._-]/g, "_");
      const fileName = `${prefix}-Report-${serial}-${form.date || today()}.pdf`;

      downloadPdf(bytes, fileName);

      if (attach && selected) {
        const path = `${selected.id}/${Date.now()}-${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from("device-attachments")
          .upload(
            path,
            new Blob([bytes as BlobPart], { type: "application/pdf" }),
            { contentType: "application/pdf" }
          );

        if (uploadError) throw uploadError;

        const { data: publicData } = supabase.storage
          .from("device-attachments")
          .getPublicUrl(path);

        const { error: rowError } = await supabase
          .from("device_attachments")
          .insert({
            device_id: selected.id,
            file_name: fileName,
            file_path: path,
            file_url: publicData.publicUrl,
          });

        if (rowError) throw rowError;

        await logActivity({
          action_type: "GENERATE_REPORT",
          device_id: selected.id,
          device_name: selected.device_description,
          serial_number: selected.serial_number,
          hospital_name: selected.customer_name,
          city: selected.city,
          description: `${prefix} report generated and attached`,
        });

        setMessage("Report downloaded and attached to the device.");
      } else {
        setMessage("Report downloaded.");
      }

      setOk(true);
    } catch (error: any) {
      setMessage(error?.message || "Failed to generate the report.");
    } finally {
      setBusy(false);
    }
  }

  function resetAll() {
    setForm(emptyForm());
    setParts([emptyPart(), emptyPart(), emptyPart()]);
    setRma([emptyPart()]);
    setDeviceLabel("All");
    setAttach(false);
    setMessage("");
    lastDefaults.current = { problem: "", service: "" };
  }

  const field = (
    label: string,
    key: keyof FormState,
    type: string = "text",
    span = ""
  ) => (
    <div className={span}>
      <label className="text-xs font-black text-slate-600">{label}</label>
      <input
        type={type}
        value={form[key]}
        onChange={(e) => set(key, e.target.value as never)}
        className={inputClass}
      />
    </div>
  );

  const partRows = (
    title: string,
    rows: PartRow[],
    setRows: (rows: PartRow[]) => void,
    lastKey: "price" | "reason",
    lastLabel: string
  ) => (
    <div className="md:col-span-2">
      <p className="text-sm font-black text-slate-800 mb-2">{title}</p>

      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="grid grid-cols-12 gap-2">
            <input
              placeholder="Qty"
              value={row.qty || ""}
              onChange={(e) => setRow(rows, setRows, i, "qty", e.target.value)}
              className="col-span-2 sm:col-span-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-sm"
            />
            <input
              placeholder="Part number"
              value={row.partNumber || ""}
              onChange={(e) =>
                setRow(rows, setRows, i, "partNumber", e.target.value)
              }
              className="col-span-10 sm:col-span-3 bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-sm"
            />
            <input
              placeholder="Part description"
              value={row.description || ""}
              onChange={(e) =>
                setRow(rows, setRows, i, "description", e.target.value)
              }
              className="col-span-12 sm:col-span-4 bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-sm"
            />
            <input
              placeholder="Lot# or S/N"
              value={row.lot || ""}
              onChange={(e) => setRow(rows, setRows, i, "lot", e.target.value)}
              className="col-span-6 sm:col-span-2 bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-sm"
            />
            <input
              placeholder={lastLabel}
              value={row[lastKey] || ""}
              onChange={(e) =>
                setRow(rows, setRows, i, lastKey, e.target.value)
              }
              className="col-span-6 sm:col-span-2 bg-slate-50 border border-slate-200 rounded-lg px-2 py-2 text-sm"
            />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <main className="min-h-screen bg-[#f5f7fb]">
      <div className="max-w-[1100px] mx-auto px-5 lg:px-8 py-8">
        <section className="rounded-[32px] bg-gradient-to-br from-[#102a56] via-[#16468d] to-[#2563eb] shadow-xl shadow-blue-100 p-7 md:p-10 text-white">
          <div className="inline-flex items-center gap-2 text-blue-200">
            <FileText size={18} />
            <p className="text-xs font-black tracking-[0.2em] uppercase">
              Service Reports
            </p>
          </div>

          <h1 className="text-3xl md:text-4xl font-black mt-3">
            Report Generator
          </h1>

          <p className="text-blue-100 mt-3 max-w-2xl">
            Pick a report type and a device, review the fields, then generate
            the PDF on your company form.
          </p>
        </section>

        <section className="bg-white border border-slate-200 rounded-3xl shadow-sm mt-6 p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap gap-2">
            {(["PM", "REPAIR", "INSTALL"] as ReportKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => changeKind(k)}
                className={
                  "px-5 py-2.5 rounded-xl font-black text-sm border " +
                  (kind === k
                    ? "bg-blue-700 text-white border-blue-700"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50")
                }
              >
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>

          <div>
            <label className="text-xs font-black text-slate-600">
              Device (type 4–5 letters of serial, device or hospital)
            </label>

            <div className="mt-1.5">
              <SearchSelect
                value={deviceLabel}
                onChange={pickDevice}
                options={labels.map((l) => l.label)}
                allLabel="No device (fill manually)"
                className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {field("Case No.", "caseNo")}
            {field("Customer PO No.", "customerPo")}
            {field("Hospital", "hospital")}
            {field("Address", "address")}
            {field("City", "city")}
            {field("ZIP", "zip")}
            {field("Reported by", "reportedBy")}
            {field("Contact person", "contactPerson")}
            {field("FSE arrival date", "arrivalDate", "date")}
            {field("FSE arrival time", "arrivalTime", "time")}

            <div className="md:col-span-2">
              <label className="text-xs font-black text-slate-600">
                Description of problem
              </label>
              <textarea
                rows={3}
                value={form.problem}
                onChange={(e) => set("problem", e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-xs font-black text-slate-600">
                Service performed
              </label>
              <textarea
                rows={5}
                value={form.service}
                onChange={(e) => set("service", e.target.value)}
                className={inputClass}
              />
            </div>

            {field("System model", "systemModel")}
            {field("System S/N", "systemSn")}
            {field("Software version", "softwareVersion")}

            <div>
              <label className="text-xs font-black text-slate-600">
                Billable
              </label>
              <select
                value={form.billable}
                onChange={(e) =>
                  set("billable", e.target.value as FormState["billable"])
                }
                className={inputClass}
              >
                <option value="">-</option>
                <option value="YES">Yes</option>
                <option value="NO">No</option>
              </select>
            </div>

            {field("Labour hrs", "labourHrs")}
            {field("Travel hrs", "travelHrs")}
            {field("Labour cost", "labourCost")}
            {field("Travel cost", "travelCost")}

            {partRows("Parts", parts, setParts, "price", "Price")}
            {partRows("RMA", rma, setRma, "reason", "Reason")}

            {field("Field service engineer", "engineer")}
            {field("Date", "date", "date")}
            {field("Customer name", "customerName")}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200">
            <label
              className={
                "inline-flex items-center gap-2 text-sm font-bold " +
                (selected ? "text-slate-800" : "text-slate-400")
              }
            >
              <input
                type="checkbox"
                checked={attach}
                disabled={!selected}
                onChange={(e) => setAttach(e.target.checked)}
                className="w-4 h-4"
              />
              Attach to device
              {!selected && " (select a device first)"}
            </label>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={resetAll}
                className="px-5 py-3 rounded-xl border border-slate-300 bg-white font-black text-slate-700 hover:bg-slate-50"
              >
                Reset
              </button>

              <button
                type="button"
                onClick={generate}
                disabled={busy}
                className="px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-400 text-white font-black inline-flex items-center gap-2"
              >
                <Download size={18} />
                {busy ? "Generating..." : "Generate PDF"}
              </button>
            </div>
          </div>

          {message && (
            <div
              className={
                "rounded-xl p-4 text-sm font-bold border " +
                (ok
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-red-50 text-red-700 border-red-200")
              }
            >
              {message}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
