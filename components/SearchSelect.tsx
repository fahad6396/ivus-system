"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: (string | null | undefined)[];
  allLabel: string;
  className?: string;
  wrapperClassName?: string;
};

function fuzzy(text: string, query: string) {
  let i = 0;
  for (let k = 0; k < text.length; k++) {
    if (text[k] === query[i]) i++;
    if (i === query.length) return true;
  }
  return false;
}

export default function SearchSelect({
  value,
  onChange,
  options,
  allLabel,
  className = "",
  wrapperClassName = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const list = useMemo(
    () => options.filter((o): o is string => !!o),
    [options]
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    const words = q.split(/\s+/);
    const direct = list.filter((o) => {
      const t = o.toLowerCase();
      return words.every((w) => t.includes(w));
    });
    if (direct.length > 0 || q.length < 4) return direct;
    const compact = q.replace(/\s+/g, "");
    return list.filter((o) =>
      fuzzy(o.toLowerCase().replace(/\s+/g, ""), compact)
    );
  }, [list, query]);

  function pick(next: string) {
    onChange(next);
    setOpen(false);
    setQuery("");
  }

  const selected = value !== "All";

  return (
    <div ref={boxRef} className={`relative ${wrapperClassName}`}>
      <input
        value={open ? query : selected ? value : ""}
        placeholder={selected ? value : allLabel}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches.length > 0) {
            e.preventDefault();
            pick(matches[0]);
          }
          if (e.key === "Escape") {
            setOpen(false);
            setQuery("");
          }
        }}
        className={`w-full ${className} ${selected ? "font-bold text-blue-800" : ""}`}
      />

      {selected && !open && (
        <button
          type="button"
          onClick={() => pick("All")}
          aria-label="Clear"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 font-bold"
        >
          ×
        </button>
      )}

      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[220px] max-h-72 overflow-auto bg-white border border-slate-200 rounded-xl shadow-lg">
          <button
            type="button"
            onClick={() => pick("All")}
            className="block w-full text-left px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
          >
            {allLabel}
          </button>

          {matches.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => pick(o)}
              className={`block w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 ${
                o === value
                  ? "bg-blue-50 font-bold text-blue-800"
                  : "text-slate-700"
              }`}
            >
              {o}
            </button>
          ))}

          {matches.length === 0 && (
            <p className="px-4 py-3 text-sm text-slate-400">No matches</p>
          )}
        </div>
      )}
    </div>
  );
}