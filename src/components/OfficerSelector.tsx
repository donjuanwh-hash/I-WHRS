import React, { useState, useMemo } from 'react';
import {
  Users,
  CheckSquare,
  Square,
  Check,
  ChevronDown,
  ChevronUp,
  UserCheck,
  Plus,
  Shield,
  X,
  Sparkles,
} from 'lucide-react';
import { DEFAULT_OFFICERS, DEFAULT_PLETON_LIST, PetugasWildlife } from '../types';

interface OfficerSelectorProps {
  value: string;
  onChange: (newValue: string) => void;
  officersList?: PetugasWildlife[];
  label?: string;
  placeholder?: string;
  required?: boolean;
}

export const OfficerSelector: React.FC<OfficerSelectorProps> = ({
  value,
  onChange,
  officersList = DEFAULT_OFFICERS,
  label = 'Petugas / Personel',
  placeholder = 'Pilih petugas dan pleton...',
  required = false,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [selectedPleton, setSelectedPleton] = useState<string>('Pleton Alpha');
  const [newOfficerName, setNewOfficerName] = useState<string>('');
  const [customOfficers, setCustomOfficers] = useState<PetugasWildlife[]>([]);

  // Combine default with any newly added custom officers
  const allOfficers = useMemo(() => {
    return [...officersList, ...customOfficers];
  }, [officersList, customOfficers]);

  // Determine currently selected officers based on value string
  // If value contains names, we check which ones match
  const selectedNames = useMemo(() => {
    if (!value) return new Set<string>();
    const set = new Set<string>();
    allOfficers.forEach((off) => {
      if (value.toLowerCase().includes(off.nama.toLowerCase())) {
        set.add(off.nama);
      }
    });
    return set;
  }, [value, allOfficers]);

  // Filter officers by selected pleton tab
  const filteredOfficers = useMemo(() => {
    if (selectedPleton === 'Semua') return allOfficers;
    return allOfficers.filter((off) => off.pleton === selectedPleton);
  }, [allOfficers, selectedPleton]);

  // Toggle individual officer
  const handleToggleOfficer = (off: PetugasWildlife) => {
    const isCurrentlySelected = selectedNames.has(off.nama);
    const newSet = new Set<string>(selectedNames);

    if (isCurrentlySelected) {
      newSet.delete(off.nama);
    } else {
      newSet.add(off.nama);
    }

    applySelection(newSet, off.pleton);
  };

  // Select all in active pleton
  const handleSelectAllInPleton = (pleton: string) => {
    const pletonOfficers = allOfficers.filter((off) => off.pleton === pleton);
    const newSet = new Set<string>(selectedNames);

    const allAlreadySelected = pletonOfficers.every((off) => newSet.has(off.nama));

    if (allAlreadySelected) {
      // Uncheck all in this pleton
      pletonOfficers.forEach((off) => newSet.delete(off.nama));
    } else {
      // Check all in this pleton
      pletonOfficers.forEach((off) => newSet.add(off.nama));
    }

    applySelection(newSet, pleton);
  };

  // Quick select full squad of a pleton
  const handleQuickSelectSquad = (pleton: string) => {
    const pletonOfficers = allOfficers.filter((off) => off.pleton === pleton);
    const newSet = new Set<string>();
    pletonOfficers.forEach((off) => newSet.add(off.nama));
    applySelection(newSet, pleton);
  };

  // Clear all selections
  const handleClearAll = () => {
    onChange('');
  };

  // Helper to format the result string: e.g. "[Pleton Alpha] Nama Personel 1, Nama Personel 2"
  const applySelection = (namesSet: Set<string>, contextPleton?: string) => {
    if (namesSet.size === 0) {
      onChange('');
      return;
    }

    const namesList = Array.from(namesSet);
    // Find which pletons are represented
    const pletonsUsed = new Set<string>();
    allOfficers.forEach((off) => {
      if (namesSet.has(off.nama)) {
        pletonsUsed.add(off.pleton);
      }
    });

    let prefix = '';
    if (pletonsUsed.size === 1) {
      prefix = `[${Array.from(pletonsUsed)[0]}] `;
    } else if (pletonsUsed.size > 1) {
      prefix = `[Gabungan ${Array.from(pletonsUsed).join(' & ')}] `;
    }

    onChange(`${prefix}${namesList.join(', ')}`);
  };

  const handleAddNewOfficer = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newOfficerName.trim();
    if (!clean) return;

    const newOff: PetugasWildlife = {
      id: 'custom-' + Date.now(),
      nama: clean,
      pleton: selectedPleton === 'Semua' ? 'Pleton Alpha' : selectedPleton,
      jabatan: 'Personel Lapangan',
      isActive: true,
    };

    setCustomOfficers((prev) => [...prev, newOff]);
    const newSet = new Set<string>(selectedNames);
    newSet.add(clean);
    applySelection(newSet, newOff.pleton);
    setNewOfficerName('');
  };

  return (
    <div className="space-y-1.5 relative">
      <div className="flex items-center justify-between">
        <label className="font-bold text-[#263238] text-xs flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-[#0E6B6E]" />
          <span>{label}</span>
          {required && <span className="text-[#B92B1C]">*</span>}
        </label>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="text-xs text-[#0E6B6E] hover:text-[#263238] font-semibold flex items-center gap-1 bg-[#E8F7F7] hover:bg-[#79CDD0]/30 px-2.5 py-0.5 rounded-lg border border-[#79CDD0]/60 transition cursor-pointer"
        >
          <UserCheck className="w-3 h-3" />
          <span>{isOpen ? 'Tutup Pilihan' : 'Pilih dari Pleton (Ceklis)'}</span>
          {isOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {/* Main Text Input (Editable directly or populated via checklist) */}
      <div className="relative">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          className="w-full border border-[#E5E7EB] rounded-xl p-2 text-xs font-semibold text-[#263238] bg-[#F9FBFC] focus:ring-2 focus:ring-[#79CDD0]/40 focus:border-[#79CDD0] focus:outline-none pr-8"
        />
        {value && (
          <button
            type="button"
            onClick={handleClearAll}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#B92B1C] p-0.5 rounded cursor-pointer"
            title="Hapus pilihan petugas"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Popover / Expandable Checklist Box */}
      {isOpen && (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl shadow-xl p-3.5 space-y-3 z-30 text-xs animate-in fade-in duration-150">
          {/* Header with Quick Pleton Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
            <div className="flex items-center gap-1 text-[11px] font-bold text-[#263238]">
              <Users className="w-3.5 h-3.5 text-[#0E6B6E]" />
              <span>Daftar Pleton Regu Jaga:</span>
            </div>

            <div className="flex flex-wrap gap-1">
              {[...DEFAULT_PLETON_LIST, 'Semua'].map(
                (plt) => {
                  const isActive = selectedPleton === plt;
                  return (
                    <button
                      key={plt}
                      type="button"
                      onClick={() => setSelectedPleton(plt)}
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        isActive
                          ? 'bg-[#79CDD0] text-[#263238] font-bold shadow-2xs'
                          : 'bg-[#F9FBFC] text-[#64748B] border border-[#E5E7EB] hover:bg-[#E8F7F7] hover:text-[#263238]'
                      }`}
                    >
                      {plt}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Action Bar: Quick check entire pleton & clear */}
          <div className="flex items-center justify-between bg-[#F9FBFC] px-2.5 py-1.5 rounded-xl border border-[#E5E7EB] text-[11px]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleQuickSelectSquad(
                    selectedPleton === 'Semua' ? 'Pleton Alpha' : selectedPleton
                  )
                }
                className="text-[#0E6B6E] hover:text-[#263238] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>
                  Pilih 1 Regu {selectedPleton === 'Semua' ? 'Alpha' : selectedPleton}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleClearAll}
              className="text-[#64748B] hover:text-[#B92B1C] font-semibold text-[10px] cursor-pointer"
            >
              Kosongkan Pilihan
            </button>
          </div>

          {/* Officers Checklist Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1">
            {filteredOfficers.map((off) => {
              const isChecked = selectedNames.has(off.nama);
              return (
                <div
                  key={off.id}
                  onClick={() => handleToggleOfficer(off)}
                  className={`flex items-center gap-2.5 p-2 rounded-xl border cursor-pointer select-none transition ${
                    isChecked
                      ? 'bg-[#E8F7F7] border-[#79CDD0] text-[#263238] font-semibold shadow-2xs'
                      : 'bg-white border-[#E5E7EB] text-[#263238] hover:bg-[#F9FBFC]'
                  }`}
                >
                  <div className="flex-shrink-0">
                    {isChecked ? (
                      <div className="w-4 h-4 rounded bg-[#79CDD0] text-[#263238] flex items-center justify-center font-bold">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    ) : (
                      <div className="w-4 h-4 rounded border border-[#E5E7EB] bg-white" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs">{off.nama}</span>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {off.jenis_penugasan === 'Dinamis' && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#E8F7F7] text-[#0E6B6E] border border-[#79CDD0] font-bold">
                            Dinamis
                          </span>
                        )}
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#F5F7F9] text-[#64748B] border border-[#E5E7EB] font-medium">
                          {off.pleton.replace('Pleton ', '')}
                        </span>
                      </div>
                    </div>
                    {off.jabatan && (
                      <div className="text-[10px] text-[#64748B] truncate">{off.jabatan}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add custom officer if not listed */}
          <form
            onSubmit={handleAddNewOfficer}
            className="flex items-center gap-1.5 pt-2 border-t border-[#E5E7EB]"
          >
            <input
              type="text"
              placeholder="+ Nama personel baru / BKO..."
              value={newOfficerName}
              onChange={(e) => setNewOfficerName(e.target.value)}
              className="flex-1 border border-[#E5E7EB] bg-[#F9FBFC] text-[#263238] rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#79CDD0]"
            />
            <button
              type="submit"
              disabled={!newOfficerName.trim()}
              className="bg-[#79CDD0] hover:bg-[#64bfc3] text-[#263238] font-bold text-[11px] px-3 py-1.5 rounded-xl disabled:opacity-40 flex items-center gap-1 transition cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Tambah</span>
            </button>
          </form>

          {/* Done Button */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-[#64748B]">
              Terpilih: <b className="text-[#263238]">{selectedNames.size}</b> personel
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="bg-[#A2C02F] hover:bg-[#91ad26] text-[#263238] font-bold px-3.5 py-1.5 rounded-xl text-xs transition shadow-2xs cursor-pointer"
            >
              Selesai Memilih
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
