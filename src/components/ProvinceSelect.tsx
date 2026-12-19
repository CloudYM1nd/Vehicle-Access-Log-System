"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import { ChevronDown, Search } from "lucide-react";
import { THAI_PROVINCES } from "@/lib/constants";

interface ProvinceSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function ProvinceSelect({
  id = "province-select",
  value,
  onChange,
  className = "",
}: ProvinceSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return THAI_PROVINCES;
    return THAI_PROVINCES.filter((p) => p.includes(q));
  }, [search]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full h-12 px-3.5 rounded-xl border border-slate-300 bg-white hover:border-slate-400 focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20 flex items-center justify-between text-left text-base font-medium text-slate-900 transition cursor-pointer"
      >
        <span className="truncate">{value || "เลือกจังหวัด"}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0 ml-2" />
      </button>

      {open && (
        <div className="absolute z-40 mt-1.5 w-full bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="พิมพ์ค้นหาจังหวัด..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-sky-600"
              />
            </div>
          </div>
          <ul className="max-h-60 overflow-y-auto divide-y divide-slate-50">
            {filtered.map((province) => (
              <li key={province}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(province);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={`w-full text-left px-3.5 py-2.5 text-sm transition cursor-pointer ${
                    province === value
                      ? "bg-sky-50 text-sky-800 font-semibold"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {province}
                </button>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="px-3.5 py-4 text-sm text-slate-400 text-center">
                ไม่พบจังหวัดที่ค้นหา
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
