import {
  KebersihanAreaId,
  KebersihanBagianGroupId,
  KebersihanBagianId,
  MonitoringKebersihanMonthData,
} from '../types';

export interface KebersihanTaskItem {
  id: string;
  label: string;
  freqNote?: string;
}

export interface KebersihanAreaMeta {
  id: KebersihanAreaId;
  shortLabel: string;
  title: string;
  subtitle: string;
  notes: string[];
  tasks: KebersihanTaskItem[];
}

export interface KebersihanBagianGroupMeta {
  id: KebersihanBagianGroupId;
  label: string;
  description: string;
}

export interface KebersihanBagianTaskRef {
  key: string;
  sourceAreaId: KebersihanAreaId | KebersihanBagianId;
  sourceTaskId: string;
  label: string;
  freqNote?: string;
}

export interface KebersihanBagianMeta {
  id: KebersihanBagianId;
  group: KebersihanBagianGroupId;
  shortLabel: string;
  title: string;
  subtitle: string;
  /** Area penyimpanan lama untuk fallback baca paraf/catatan agar data lama tetap tampil */
  legacyMetaAreaId?: KebersihanAreaId;
  notes: string[];
  tasks: KebersihanBagianTaskRef[];
}

export const KEBERSIHAN_AREAS: KebersihanAreaMeta[] = [
  {
    id: 'area',
    shortLabel: 'Area Makan',
    title: 'Checklist Housekeeping Area',
    subtitle: 'Area Makan, Wastafel, Stelling & Clear Up',
    notes: [
      '*) Lakukan sekali dalam sehari saat closing',
      '**) Lakukan 30 menit sekali setiap jam operasional',
    ],
    tasks: [
      { id: '1', label: 'Memeriksa fungsi lampu, kran air, kipas angin, & hand dryer (jika ada)' },
      { id: '2', label: 'Membersihkan wastafel, karpet wastafel, hand dryer, cermin, tempat tisu wastafel, tempat handsoap, & tempat sampah wastafel' },
      { id: '3', label: 'Mengganti plastik tempat sampah wastafel' },
      { id: '4', label: 'Mengisi handsoap & tisu wastafel (jika ada)' },
      { id: '5', label: 'Menyapu & mengepel lantai area makan & depan semua stelling' },
      { id: '6', label: 'Mengelap semua stelling, besi tiang, & pembatas area makan' },
      { id: '7', label: 'Mengelap stiker & akrilik pada semua stelling' },
      { id: '8', label: 'Mengelap wadah tisu, meja, dan kursi makan' },
      { id: '9', label: 'Mengisi tisu meja & tusuk gigi *)', freqNote: 'Closing' },
      { id: '10', label: 'Mengisi & membersihkan gelas lilin' },
      { id: '11', label: 'Mencuci & menjemur keset area makan & pintu masuk' },
      { id: '12', label: 'Menyalakan/mematikan kipas angin, lampu area makan, lampu parkiran, & hand dryer (jika ada)' },
      { id: '13', label: 'Membersihkan & mencuci lap area & foodpan clear up' },
      { id: '14', label: 'Membersihkan & menyikat tempat sampah clear up & area clear up' },
      { id: '15', label: 'Menyiram tumbuhan di taman' },
      { id: '16', label: 'Menyemprotkan cairan anti lalat ke area yang terdapat lalat' },
      { id: '17', label: 'Membersihkan area sambal, lalapan, & nasi **)', freqNote: '30 menit' },
      { id: '18', label: 'Membersihkan area janitor & merapikan kembali peralatan kebersihan ke janitor' },
    ],
  },
  {
    id: 'sb',
    shortLabel: 'Produksi SB',
    title: 'Checklist Housekeeping Produksi — Sambal / Blonk',
    subtitle: 'Area Produksi Sambal, Blonk & Cuci Piring',
    notes: [],
    tasks: [
      { id: '1', label: 'Menyapu & menyikat lantai area produksi & lorong produksi' },
      { id: '2', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '3', label: 'Membersihkan & merapikan area tempat cuci piring & minuman' },
      { id: '4', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian sambal' },
      { id: '5', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian blonk' },
      { id: '6', label: 'Mencuci & menjemur kain lap setiap bagian produksi' },
      { id: '7', label: 'Membersihkan grease trap, selokan, & bak kontrol area produksi' },
      { id: '8', label: 'Membersihkan kotoran kolong bawah meja kerja & semua stelling' },
    ],
  },
  {
    id: 'sgp',
    shortLabel: 'Produksi SGP',
    title: 'Checklist Housekeeping Produksi — Stelling / Gorengan / Pantry',
    subtitle: 'Area Stelling, Gorengan & Pantry',
    notes: [],
    tasks: [
      { id: '1', label: 'Lap & merapikan piring' },
      { id: '2', label: 'Menyapu & menyikat lantai area produksi' },
      { id: '3', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '4', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian stelling' },
      { id: '5', label: 'Mencuci & menjemur kain lap setiap bagian stelling' },
      { id: '6', label: 'Mencuci & menjemur kain lap setiap bagian pantry' },
      { id: '7', label: 'Mencuci & menjemur kain lap setiap bagian gorengan' },
      { id: '8', label: 'Membersihkan grease trap, selokan, & bak kontrol area produksi' },
      { id: '9', label: 'Membersihkan kotoran kolong bawah meja kerja & semua stelling' },
      { id: '10', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian pantry' },
      { id: '11', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian gorengan' },
    ],
  },
  {
    id: 'tgk',
    shortLabel: 'Produksi TGK',
    title: 'Checklist Housekeeping Produksi — Tongseng / Bakaran / Kasir',
    subtitle: 'Area Tongseng, Bakaran, Display & Kasir',
    notes: ['*) Lakukan sekali dalam sehari saat closing'],
    tasks: [
      { id: '1', label: 'Memeriksa fungsi kompor, keran, pemantik api, dan bakaran' },
      { id: '2', label: 'Menyapu & menyikat lantai area produksi' },
      { id: '3', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '4', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian tong/gor' },
      { id: '5', label: 'Mencuci & menjemur kain lap setiap bagian produksi' },
      { id: '6', label: 'Membersihkan grease trap, selokan, & bak kontrol area produksi' },
      { id: '7', label: 'Membersihkan kotoran kolong bawah meja kerja & semua stelling' },
      { id: '8', label: 'Memeriksa fungsi mesin kasir & mesin EDC' },
      { id: '9', label: 'Mengelap foodpan display & tutupnya' },
      { id: '10', label: 'Mengelap capitan display' },
      { id: '11', label: 'Mengelap nampan pengambilan lauk' },
      { id: '12', label: 'Merapikan rak bagian bawah stelling display' },
      { id: '13', label: 'Mencuci & menjemur kain lap display *)', freqNote: 'Closing' },
      { id: '14', label: 'Menyimpan mesin kasir & mesin EDC ke bawah meja kasir *)', freqNote: 'Closing' },
    ],
  },
  {
    id: 'toilet',
    shortLabel: 'Toilet',
    title: 'Checklist Housekeeping Toilet',
    subtitle: 'Toilet, Urinoir, Karpet Lorong & Rak Sepatu',
    notes: [
      '*) Lakukan sekali dalam sehari saat closing',
      '**) Lakukan 30 menit sekali setiap jam operasional',
    ],
    tasks: [
      { id: '1', label: 'Memeriksa fungsi lampu, kran air, lubang angin, & pengharum ruangan' },
      { id: '2', label: 'Membersihkan karpet, lantai, & dinding lorong menuju toilet' },
      { id: '3', label: 'Menyikat karpet, lantai, & dinding lorong menuju toilet' },
      { id: '4', label: 'Memasang karpet lorong menuju toilet' },
      { id: '5', label: 'Menjemur karpet lorong menuju toilet *)', freqNote: 'Closing' },
      { id: '6', label: 'Membersihkan kamar mandi bagian lantai, dinding, closet, lubang angin, & pintu **)', freqNote: '30 menit' },
      { id: '7', label: 'Menyikat closet toilet & urinoir **)', freqNote: '30 menit' },
      { id: '8', label: 'Membersihkan & membuang isi sampah toilet' },
      { id: '9', label: 'Mengganti plastik tempat sampah' },
      { id: '10', label: 'Mengisi ulang tisu toilet & sabun cuci tangan toilet' },
      { id: '11', label: 'Membersihkan rak sepatu' },
      { id: '12', label: 'Merapikan kembali peralatan kebersihan ke janitor' },
    ],
  },
  {
    id: 'mushola',
    shortLabel: 'Mushola',
    title: 'Checklist Housekeeping Mushola & Tempat Wudhu',
    subtitle: 'Mushola, Tempat Wudhu & Lorong',
    notes: ['*) Lakukan 2 hari sekali'],
    tasks: [
      { id: '1', label: 'Memeriksa fungsi lampu, kran air, kipas angin, & pengharum ruangan' },
      { id: '2', label: 'Menyapu & mengepel lantai mushola' },
      { id: '3', label: 'Membersihkan & mematikan kipas angin mushola' },
      { id: '4', label: 'Membersihkan & mengganti keset mushola *)', freqNote: '2 hari' },
      { id: '5', label: 'Merapikan kelengkapan alat sholat & rak alat sholat' },
      { id: '6', label: 'Mengganti & mencuci kelengkapan alat sholat *)', freqNote: '2 hari' },
      { id: '7', label: 'Membersihkan lantai & dinding tempat wudhu' },
      { id: '8', label: 'Membersihkan dinding lorong menuju mushola' },
      { id: '9', label: 'Menyikat karpet & lantai lorong menuju mushola' },
      { id: '10', label: 'Merapikan kembali peralatan kebersihan ke janitor' },
    ],
  },
  {
    id: 'mess',
    shortLabel: 'Mess',
    title: 'Checklist Housekeeping Mess',
    subtitle: 'Kamar Mess, Kamar Mandi, Area Makan Karyawan & Rak Sepatu',
    notes: ['*) Lakukan 3 hari sekali', '**) Lakukan 2 minggu sekali'],
    tasks: [
      { id: '1', label: 'Membersihkan area mess, tempat tidur, lantai, dinding, & langit-langit' },
      { id: '2', label: 'Membersihkan tangga mess' },
      { id: '3', label: 'Membersihkan & mengganti keset mess *)', freqNote: '3 hari' },
      { id: '4', label: 'Membersihkan kamar mandi bagian lantai, dinding, closet, & pintu' },
      { id: '5', label: 'Membersihkan lantai & dinding lorong menuju mess' },
      { id: '6', label: 'Menyikat lantai lorong menuju mess' },
      { id: '7', label: 'Membersihkan area makan karyawan' },
      { id: '8', label: 'Merapikan rak sepatu mess' },
      { id: '9', label: 'Merapikan kardus bekas & barang-barang yang sudah tidak terpakai' },
      { id: '10', label: 'Merapikan kembali peralatan kebersihan ke janitor' },
    ],
  },
  {
    id: 'kantor',
    shortLabel: 'Kantor',
    title: 'Checklist Housekeeping Kantor',
    subtitle: 'Ruang Kantor, Inventaris, P3K & Keamanan',
    notes: ['*) Lakukan 3 hari sekali'],
    tasks: [
      { id: '1', label: 'Memeriksa fungsi lampu, komputer, printer, & AC' },
      { id: '2', label: 'Membersihkan AC, karpet, lantai, dinding, & langit-langit kantor' },
      { id: '3', label: 'Mengepel lantai area kantor' },
      { id: '4', label: 'Membersihkan pintu & jendela kantor' },
      { id: '5', label: 'Mengecek inventaris kantor, obat P3K' },
      { id: '6', label: 'Mencuci & mengganti keset kantor *)', freqNote: '3 hari' },
      { id: '7', label: 'Membersihkan & membuang isi tempat sampah kantor' },
      { id: '8', label: 'Mematikan komputer, printer, & AC kantor' },
      { id: '9', label: 'Merapikan kursi & meja kantor' },
      { id: '10', label: 'Merapikan ATK, arsip, & dokumen kantor' },
      { id: '11', label: 'Mengunci lemari & pintu kantor' },
      { id: '12', label: 'Merapikan kembali peralatan kebersihan ke janitor' },
    ],
  },
  {
    id: 'jam_ramai',
    shortLabel: 'Jam Ramai 15m',
    title: 'Checklist Housekeeping Jam Ramai Area 15 Menit',
    subtitle: 'Shift 1 (11.15–14.00) · Shift 2 (18.15–21.00)',
    notes: ['Cek kebersihan wastafel & kamar mandi setiap 15 menit pada jam ramai operasional.'],
    tasks: [
      { id: '1', label: 'Memeriksa kebersihan wastafel & kamar mandi (11.15 / 18.15)' },
      { id: '2', label: 'Memeriksa kebersihan wastafel & kamar mandi (11.30 / 18.30)' },
      { id: '3', label: 'Memeriksa kebersihan wastafel & kamar mandi (11.45 / 18.45)' },
      { id: '4', label: 'Memeriksa kebersihan wastafel & kamar mandi (12.00 / 19.00)' },
      { id: '5', label: 'Memeriksa kebersihan wastafel & kamar mandi (12.15 / 19.15)' },
      { id: '6', label: 'Memeriksa kebersihan wastafel & kamar mandi (12.30 / 19.30)' },
      { id: '7', label: 'Memeriksa kebersihan wastafel & kamar mandi (12.45 / 19.45)' },
      { id: '8', label: 'Memeriksa kebersihan wastafel & kamar mandi (13.00 / 20.00)' },
      { id: '9', label: 'Memeriksa kebersihan wastafel & kamar mandi (13.15 / 20.15)' },
      { id: '10', label: 'Memeriksa kebersihan wastafel & kamar mandi (13.30 / 20.30)' },
      { id: '11', label: 'Memeriksa kebersihan wastafel & kamar mandi (13.45 / 20.45)' },
      { id: '12', label: 'Memeriksa kebersihan wastafel & kamar mandi (14.00 / 21.00)' },
    ],
  },
];

const AREA_BY_ID = new Map<KebersihanAreaId, KebersihanAreaMeta>(
  KEBERSIHAN_AREAS.map((area) => [area.id, area])
);

function pickTasks(
  sourceAreaId: KebersihanAreaId,
  taskIds?: string[]
): KebersihanBagianTaskRef[] {
  const area = AREA_BY_ID.get(sourceAreaId);
  if (!area) return [];
  const chosen = taskIds
    ? taskIds
        .map((id) => area.tasks.find((t) => t.id === id))
        .filter((t): t is KebersihanTaskItem => Boolean(t))
    : area.tasks;
  return chosen.map((t) => ({
    key: `${sourceAreaId}:${t.id}`,
    sourceAreaId,
    sourceTaskId: t.id,
    label: t.label,
    ...(t.freqNote ? { freqNote: t.freqNote } : {}),
  }));
}

function ownTasks(
  areaId: KebersihanBagianId,
  items: Array<{ id: string; label: string; freqNote?: string }>
): KebersihanBagianTaskRef[] {
  return items.map((t) => ({
    key: `${areaId}:${t.id}`,
    sourceAreaId: areaId,
    sourceTaskId: t.id,
    label: t.label,
    ...(t.freqNote ? { freqNote: t.freqNote } : {}),
  }));
}

export const KEBERSIHAN_BAGIAN_GROUPS: KebersihanBagianGroupMeta[] = [
  {
    id: 'bagian',
    label: 'Per Bagian',
    description: 'Sambal, Blonk, Stelling, Gorengan, Pantry, Tongseng/Bakaran, Kasir',
  },
  {
    id: 'fasilitas',
    label: 'Area Umum & Fasilitas',
    description: 'Area Makan, 15 Menit, Toilet, Mushola, Mess & Kantor',
  },
];

/**
 * Daftar Monitoring Kebersihan sesuai 13 sheet terbaru pada Google Spreadsheet:
 * - 7 Bagian operasional (penyimpanan mandiri per bagian agar centang tidak saling menimpa)
 * - 6 Area Umum & Fasilitas (mempertahankan areaId lama agar data historis tetap utuh)
 */
export const KEBERSIHAN_BAGIAN: KebersihanBagianMeta[] = [
  // 7 BAGIAN OPERASIONAL
  {
    id: 'sambal',
    group: 'bagian',
    shortLabel: 'Sambal',
    title: 'Bagian Sambal',
    subtitle: 'Area sambal, cuci piring, lantai, sampah, kain lap, grease trap & kolong meja',
    notes: [],
    tasks: ownTasks('sambal', [
      { id: '1', label: 'Menyapu & menyikat lantai area produksi & lorong produksi' },
      { id: '2', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '3', label: 'Membersihkan & merapikan area tempat cuci piring' },
      { id: '4', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian sambal' },
      { id: '5', label: 'Mencuci & menjemur kain lap setiap bagian produksi' },
      { id: '6', label: 'Membersihkan grease trap, selokan, & bak kontrol area produksi' },
      { id: '7', label: 'Membersihkan kotoran kolong bawah meja kerja' },
    ]),
  },
  {
    id: 'blonk',
    group: 'bagian',
    shortLabel: 'Blonk',
    title: 'Bagian Blonk',
    subtitle: 'Area blonk, lantai, sampah, kain lap, grease trap & kolong meja',
    notes: [],
    tasks: ownTasks('blonk', [
      { id: '1', label: 'Menyapu & menyikat lantai area produksi & lorong produksi' },
      { id: '2', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '3', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian blonk' },
      { id: '4', label: 'Mencuci & menjemur kain lap setiap bagian produksi' },
      { id: '5', label: 'Membersihkan grease trap, selokan, & bak kontrol area produksi' },
      { id: '6', label: 'Membersihkan kotoran kolong bawah meja kerja' },
    ]),
  },
  {
    id: 'stelling',
    group: 'bagian',
    shortLabel: 'Stelling',
    title: 'Bagian Stelling',
    subtitle: 'Piring, lantai, sampah, area kerja & kain lap stelling, kolong meja',
    notes: [],
    tasks: ownTasks('stelling', [
      { id: '1', label: 'Lap & merapikan piring' },
      { id: '2', label: 'Menyapu & menyikat lantai area produksi' },
      { id: '3', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '4', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian stelling' },
      { id: '5', label: 'Mencuci & menjemur kain lap setiap bagian stelling' },
      { id: '6', label: 'Membersihkan kotoran kolong bawah meja kerja' },
    ]),
  },
  {
    id: 'gorengan',
    group: 'bagian',
    shortLabel: 'Gorengan',
    title: 'Bagian Gorengan',
    subtitle: 'Lantai, sampah, kain lap, grease trap, kolong & area kerja gorengan',
    notes: [],
    tasks: ownTasks('gorengan', [
      { id: '1', label: 'Menyapu & menyikat lantai area produksi' },
      { id: '2', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '3', label: 'Mencuci & menjemur kain lap setiap bagian gorengan' },
      { id: '4', label: 'Membersihkan grease trap, selokan, & bak kontrol area produksi' },
      { id: '5', label: 'Membersihkan kotoran kolong bawah meja kerja' },
      { id: '6', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian gorengan' },
    ]),
  },
  {
    id: 'pantry',
    group: 'bagian',
    shortLabel: 'Pantry',
    title: 'Bagian Pantry',
    subtitle: 'Gelas, lantai, sampah, kain lap, grease trap, kolong & area kerja pantry',
    notes: [],
    tasks: ownTasks('pantry', [
      { id: '1', label: 'Lap & merapikan gelas' },
      { id: '2', label: 'Menyapu & menyikat lantai area produksi' },
      { id: '3', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '4', label: 'Mencuci & menjemur kain lap setiap bagian pantry' },
      { id: '5', label: 'Membersihkan grease trap, selokan, & bak kontrol area produksi' },
      { id: '6', label: 'Membersihkan kotoran kolong bawah meja kerja' },
      { id: '7', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian pantry' },
    ]),
  },
  {
    id: 'tongseng',
    group: 'bagian',
    shortLabel: 'Tongseng/Bakaran',
    title: 'Bagian Tongseng/Bakaran',
    subtitle: 'Kompor, bakaran, lantai, sampah, area tongseng, kain lap, grease trap & kolong',
    notes: ['*) Lakukan sekali dalam sehari saat closing'],
    tasks: ownTasks('tongseng', [
      { id: '1', label: 'Memeriksa fungsi kompor, keran, pemantik api, dan bakaran' },
      { id: '2', label: 'Menyapu & menyikat lantai area produksi' },
      { id: '3', label: 'Membuang isi sampah & mengganti plastik tempat sampah produksi' },
      { id: '4', label: 'Membersihkan & merapikan area kerja, meja kerja, & peralatan bagian tongseng' },
      { id: '5', label: 'Mencuci & menjemur kain lap setiap bagian produksi' },
      { id: '6', label: 'Membersihkan grease trap, selokan, & bak kontrol area produksi' },
      { id: '7', label: 'Membersihkan kotoran kolong bawah meja kerja' },
      { id: '8', label: 'Mencuci & menjemur kain lap *)', freqNote: 'Closing' },
    ]),
  },
  {
    id: 'kasir',
    group: 'bagian',
    shortLabel: 'Kasir',
    title: 'Bagian Kasir',
    subtitle: 'Mesin kasir, EDC, foodpan, capitan, nampan lauk & stelling display',
    notes: ['*) Lakukan sekali dalam sehari saat closing'],
    tasks: ownTasks('kasir', [
      { id: '1', label: 'Memeriksa fungsi mesin kasir & mesin EDC' },
      { id: '2', label: 'Mengelap foodpan display & tutupnya' },
      { id: '3', label: 'Mengelap capitan display' },
      { id: '4', label: 'Mengelap nampan pengambilan lauk' },
      { id: '5', label: 'Merapikan rak bagian bawah stelling display' },
      { id: '6', label: 'Mencuci & menjemur kain lap display *)', freqNote: 'Closing' },
      { id: '7', label: 'Menyimpan mesin kasir & mesin EDC ke bawah meja kasir *)', freqNote: 'Closing' },
    ]),
  },

  // 6 AREA UMUM & FASILITAS
  {
    id: 'area',
    group: 'fasilitas',
    shortLabel: 'Area Makan',
    title: 'Area Makan & Wastafel',
    subtitle: 'Area Makan, Wastafel, Stelling, Clear Up, Taman & Janitor',
    notes: AREA_BY_ID.get('area')?.notes || [],
    tasks: pickTasks('area'),
  },
  {
    id: 'jam_ramai',
    group: 'fasilitas',
    shortLabel: '15 Menit',
    title: 'Jam Ramai Area 15 Menit',
    subtitle: 'Cek wastafel & kamar mandi · Shift 1 (11.15–14.00) · Shift 2 (18.15–21.00)',
    notes: AREA_BY_ID.get('jam_ramai')?.notes || [],
    tasks: pickTasks('jam_ramai'),
  },
  {
    id: 'toilet',
    group: 'fasilitas',
    shortLabel: 'Toilet',
    title: 'Toilet',
    subtitle: 'Toilet, Urinoir, Karpet Lorong & Rak Sepatu',
    notes: AREA_BY_ID.get('toilet')?.notes || [],
    tasks: pickTasks('toilet'),
  },
  {
    id: 'mushola',
    group: 'fasilitas',
    shortLabel: 'Mushola',
    title: 'Mushola & Tempat Wudhu',
    subtitle: 'Mushola, Tempat Wudhu & Lorong',
    notes: AREA_BY_ID.get('mushola')?.notes || [],
    tasks: pickTasks('mushola'),
  },
  {
    id: 'mess',
    group: 'fasilitas',
    shortLabel: 'Mess',
    title: 'Mess',
    subtitle: 'Kamar Mess, Kamar Mandi, Area Makan Karyawan & Rak Sepatu',
    notes: AREA_BY_ID.get('mess')?.notes || [],
    tasks: pickTasks('mess'),
  },
  {
    id: 'kantor',
    group: 'fasilitas',
    shortLabel: 'Kantor',
    title: 'Kantor',
    subtitle: 'Ruang Kantor, Inventaris, P3K & Keamanan',
    notes: AREA_BY_ID.get('kantor')?.notes || [],
    tasks: pickTasks('kantor'),
  },
];

export function createEmptyKebersihanMonthData(
  monthKey: string
): MonitoringKebersihanMonthData {
  return {
    monthKey,
    areas: {},
  };
}
