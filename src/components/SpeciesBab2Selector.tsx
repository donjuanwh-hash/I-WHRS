import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Search, ShieldAlert } from 'lucide-react';
import {
  MasterBurungBab2Item,
  formatMasterSpeciesLabel,
  sortMasterSpeciesAlphabetical,
} from '../data/masterBurungBab2';
import { SpeciesSelectionMeta } from '../types/officialReports';

interface SpeciesBab2SelectorProps {
  masterSpecies: MasterBurungBab2Item[];
  masterLoaded?: boolean;
  valueLabel: string;
  selectedMeta?: SpeciesSelectionMeta | null;
  disabled?: boolean;
  isAdmin?: boolean;
  onImportMasterClick?: () => void;
  placeholder?: string;
  onSelect: (selection: {
    displayLabel: string;
    meta: SpeciesSelectionMeta;
  }) => void;
}

export const SpeciesBab2Selector: React.FC<SpeciesBab2SelectorProps> = ({
  masterSpecies,
  masterLoaded = true,
  valueLabel,
  selectedMeta,
  disabled = false,
  isAdmin = false,
  onImportMasterClick,
  placeholder = 'Cari nama lokal / nama latin (BAB 2)...',
  onSelect,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [customMode, setCustomMode] = useState(Boolean(selectedMeta?.isUnregistered));
  const [customName, setCustomName] = useState(
    selectedMeta?.isUnregistered ? valueLabel || '' : ''
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCustomMode(Boolean(selectedMeta?.isUnregistered));
    if (selectedMeta?.isUnregistered) {
      setCustomName(valueLabel || '');
    } else if (!valueLabel) {
      setCustomName('');
    }
  }, [selectedMeta?.isUnregistered, valueLabel]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeSortedSpecies = useMemo(() => {
    const activeOnly = (masterSpecies || []).filter((s) => s.aktif !== false);
    return sortMasterSpeciesAlphabetical(activeOnly);
  }, [masterSpecies]);

  const filteredSpecies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeSortedSpecies;
    return activeSortedSpecies.filter(
      (s) =>
        s.nama_lokal.toLowerCase().includes(q) ||
        s.nama_latin.toLowerCase().includes(q) ||
        s.kode.toLowerCase().includes(q)
    );
  }, [activeSortedSpecies, search]);

  const isMasterEmpty = masterLoaded && (masterSpecies || []).length === 0;

  if (isMasterEmpty) {
    return (
      <div className="p-2.5 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] text-xs text-[#991B1B] space-y-1.5">
        <div className="font-bold flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 flex-shrink-0" />
          <span>Data BAB 2 belum diimpor</span>
        </div>
        <p className="text-[11px] leading-relaxed">
          Pemilihan spesies diblokir sampai Administrator mengimpor master 60 jenis burung BAB 2 ke database.
        </p>
        {isAdmin && onImportMasterClick && (
          <button
            type="button"
            disabled={disabled}
            onClick={onImportMasterClick}
            className="px-2.5 py-1 rounded bg-[#991B1B] text-white text-[11px] font-bold hover:bg-[#7F1D1D] cursor-pointer"
          >
            Impor 60 Spesies BAB 2 Sekarang
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full min-h-[38px] px-2.5 py-1.5 text-left text-xs rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-white flex items-center justify-between gap-2 disabled:opacity-60 cursor-pointer"
      >
        <span className={`truncate ${!valueLabel ? 'text-[#94A3B8] italic' : 'font-medium'}`}>
          {customMode
            ? `Lainnya (belum terdaftar): ${valueLabel || 'ketik nama satwa...'}`
            : valueLabel || placeholder}
        </span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {selectedMeta?.kategoriRisiko && !customMode && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE]">
              {selectedMeta.kategoriRisiko}
            </span>
          )}
          {customMode && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
              Review Admin
            </span>
          )}
          <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
        </div>
      </button>

      {isOpen && !disabled && (
        <div className="absolute z-40 left-0 right-0 mt-1 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden">
          <div className="p-2 border-b border-[#E5E7EB] dark:border-slate-800 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-[#64748B] flex-shrink-0" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama lokal atau nama latin..."
              className="w-full text-xs bg-transparent text-[#0F172A] dark:text-white focus:outline-none"
            />
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-[#F1F5F9] dark:divide-slate-800">
            {filteredSpecies.map((item) => {
              const label = formatMasterSpeciesLabel(item);
              const isSelected = !customMode && selectedMeta?.kode === item.kode;
              return (
                <button
                  key={item.kode}
                  type="button"
                  onClick={() => {
                    setCustomMode(false);
                    setIsOpen(false);
                    setSearch('');
                    onSelect({
                      displayLabel: label,
                      meta: {
                        kode: item.kode,
                        namaLokal: item.nama_lokal,
                        namaLatin: item.nama_latin,
                        kategoriRisiko: item.kategori_risiko,
                        skorRisiko: item.skor_risiko,
                        isUnregistered: false,
                        statusReview: null,
                      },
                    });
                  }}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[#F8FAFC] dark:hover:bg-slate-800 cursor-pointer ${
                    isSelected ? 'bg-[#EFF6FF] dark:bg-slate-800' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] dark:text-white truncate">
                      {item.nama_lokal}{' '}
                      <span className="italic font-normal text-[#475569] dark:text-slate-400">
                        ({item.nama_latin})
                      </span>
                    </div>
                    <div className="text-[10px] text-[#64748B]">
                      {item.kode} · Risiko BAB 2: {item.kategori_risiko} (Skor {item.skor_risiko})
                    </div>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#1D4ED8] flex-shrink-0" />}
                </button>
              );
            })}

            {filteredSpecies.length === 0 && (
              <div className="px-3 py-3 text-xs text-[#64748B] text-center">
                Tidak ada jenis pada BAB 2 yang cocok dengan &ldquo;{search}&rdquo;.
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setCustomMode(true);
                setIsOpen(false);
                const nextText = search.trim() || customName;
                setCustomName(nextText);
                onSelect({
                  displayLabel: nextText,
                  meta: {
                    kode: null,
                    namaLokal: nextText,
                    namaLatin: '',
                    kategoriRisiko: 'Belum diklasifikasikan',
                    skorRisiko: null,
                    isUnregistered: true,
                    statusReview: 'Menunggu review admin',
                  },
                });
              }}
              className="w-full px-3 py-2.5 text-left text-xs bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Lainnya (belum terdaftar di BAB 2)</span>
            </button>
          </div>
        </div>
      )}

      {customMode && (
        <div className="p-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#92400E]">
            <span>Input Manual — Menunggu review admin</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setCustomMode(false);
                setCustomName('');
                setIsOpen(true);
              }}
              className="underline cursor-pointer"
            >
              Pilih dari BAB 2
            </button>
          </div>
          <input
            type="text"
            disabled={disabled}
            value={customName}
            onChange={(e) => {
              const val = e.target.value;
              setCustomName(val);
              onSelect({
                displayLabel: val,
                meta: {
                  kode: null,
                  namaLokal: val,
                  namaLatin: '',
                  kategoriRisiko: 'Belum diklasifikasikan',
                  skorRisiko: null,
                  isUnregistered: true,
                  statusReview: 'Menunggu review admin',
                },
              });
            }}
            placeholder="Wajib ketik nama jenis satwa yang ditemukan..."
            className="w-full min-h-[34px] px-2.5 py-1 text-xs rounded border border-[#F59E0B] bg-white text-[#0F172A]"
          />
          <p className="text-[10px] text-[#92400E]">
            Akan dicetak sebagai &ldquo;(*) belum terdaftar di BAB 2&rdquo; dan tidak otomatis masuk ke tabel master.
          </p>
        </div>
      )}
    </div>
  );
};
