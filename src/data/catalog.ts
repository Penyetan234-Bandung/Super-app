import { CategoryId, CategoryMeta, DailyShoppingSheet, ShoppingItem } from '../types';

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'sayuran',
    title: 'SAYURAN',
    rekapTitle: 'Sayuran',
    monthlyTitle: 'SAYURAN',
    costGroup: 'bahan_baku_1',
    columnSide: 'left',
    minPrintRows: 74,
  },
  {
    id: 'minuman',
    title: 'MINUMAN',
    rekapTitle: 'Buah dan Minuman',
    monthlyTitle: 'BUAH/MINUMAN',
    costGroup: 'bahan_baku_1',
    columnSide: 'right',
    minPrintRows: 17,
  },
  {
    id: 'daging',
    title: 'DAGING/IKAN/FROZEN FOOD',
    rekapTitle: 'Daging dan Ikan',
    monthlyTitle: 'DAGING/IKAN/TELUR',
    costGroup: 'bahan_baku_1',
    columnSide: 'left',
    minPrintRows: 28,
  },
  {
    id: 'gudang',
    title: 'GUDANG',
    rekapTitle: 'Gudang',
    monthlyTitle: 'GUDANG',
    costGroup: 'bahan_baku_1',
    columnSide: 'right',
    minPrintRows: 34,
  },
  {
    id: 'es_softdrink',
    title: 'ES & SOFT DRINK',
    rekapTitle: 'Es & Soft Drink',
    monthlyTitle: 'ES & SOFT DRINK',
    costGroup: 'bahan_baku_1',
    columnSide: 'right',
    minPrintRows: 7,
  },
  {
    id: 'supplies',
    title: 'SUPPLIES',
    rekapTitle: 'Supplies',
    monthlyTitle: 'SUPPLIES',
    costGroup: 'supplies',
    columnSide: 'right',
    minPrintRows: 58,
  },
  {
    id: 'bumbu',
    title: 'BUMBU',
    rekapTitle: 'Bumbu',
    monthlyTitle: 'BUMBU',
    costGroup: 'bahan_baku_1',
    columnSide: 'right',
    minPrintRows: 16,
  },
  {
    id: 'biang',
    title: 'BIANG',
    rekapTitle: 'Biang',
    monthlyTitle: 'BIANG',
    costGroup: 'bahan_baku_2',
    columnSide: 'right',
    minPrintRows: 4,
  },
  {
    id: 'gas_arang',
    title: 'GAS & ARANG',
    rekapTitle: 'Gas & Arang',
    monthlyTitle: 'GAS & ARANG',
    costGroup: 'gas_arang',
    columnSide: 'right',
    minPrintRows: 3,
  },
  {
    id: 'sayuran_karyawan',
    title: 'SAYURAN KARYAWAN',
    rekapTitle: 'Sayuran Karyawan',
    monthlyTitle: 'SAYURAN KARYAWAN',
    costGroup: 'lainnya',
    columnSide: 'left',
    minPrintRows: 5,
    allowInlineNameEdit: true,
  },
  {
    id: 'lain_lain',
    title: 'LAIN-LAIN',
    rekapTitle: 'Lain-Lain',
    monthlyTitle: 'LAIN-LAIN',
    costGroup: 'lainnya',
    columnSide: 'left',
    minPrintRows: 9,
    allowInlineNameEdit: true,
  },
];

export const REKAP_CATEGORY_ORDER: CategoryId[] = [
  'sayuran',
  'minuman',
  'gudang',
  'es_softdrink',
  'supplies',
  'daging',
  'bumbu',
  'biang',
  'gas_arang',
  'sayuran_karyawan',
  'lain_lain',
];

export const PRINT_REKAP_ORDER: CategoryId[] = [
  'sayuran',
  'minuman',
  'gudang',
  'supplies',
  'daging',
  'sayuran_karyawan',
  'lain_lain',
];

export const MONTHLY_CATEGORY_ORDER: CategoryId[] = [
  'sayuran',
  'minuman',
  'daging',
  'gudang',
  'es_softdrink',
  'supplies',
  'bumbu',
  'biang',
  'gas_arang',
  'sayuran_karyawan',
  'lain_lain',
];

interface RawCatalogItem {
  name: string;
  unit: string;
}

const RAW_CATALOG: Record<CategoryId, RawCatalogItem[]> = {
  sayuran: [
    { name: 'Asam Jawa', unit: 'Pcs' },
    { name: 'Bawang Merah (kupas)', unit: 'kg' },
    { name: 'Bawang Putih (kupas)', unit: 'kg' },
    { name: 'Belimbing Wuluh', unit: 'kg' },
    { name: 'Brokoli', unit: 'kg' },
    { name: 'Bunga Kol', unit: 'kg' },
    { name: 'Cabe Hijau Gembung', unit: 'kg' },
    { name: 'Cabe Merah Gembung', unit: 'kg' },
    { name: 'Cabe Rawit Hijau', unit: 'kg' },
    { name: 'Cabe Rawit Merah', unit: 'kg' },
    { name: 'Daun Jeruk', unit: 'kg' },
    { name: 'Daun Kuchai', unit: 'kg' },
    { name: 'Daun Kunyit', unit: 'kg' },
    { name: 'Daun Melinjo', unit: 'kg' },
    { name: 'Daun Prey (Loncang)', unit: 'kg' },
    { name: 'Daun Salam', unit: 'Ikat' },
    { name: 'Daun Seledri', unit: 'kg' },
    { name: 'Ebi', unit: 'Kg' },
    { name: 'Garam Dolphin', unit: 'Pcs' },
    { name: 'Genjer', unit: 'Kg' },
    { name: 'Jagung Manis', unit: 'kg' },
    { name: 'Jahe Gajah', unit: 'kg' },
    { name: 'Jamur Tiram', unit: 'kg' },
    { name: 'Janten', unit: 'kg' },
    { name: 'Jeruk Limau', unit: 'kg' },
    { name: 'Jeruk Nipis', unit: 'kg' },
    { name: 'Jengkol', unit: 'Kg' },
    { name: 'Kacang Panjang', unit: 'kg' },
    { name: 'Kacang Tanah', unit: 'kg' },
    { name: 'Kangkung', unit: 'kg' },
    { name: 'Kapri Arcis', unit: 'kg' },
    { name: 'Kecombrang', unit: 'kg' },
    { name: 'Kemangi', unit: 'Ikat' },
    { name: 'Kemiri', unit: 'kg' },
    { name: 'Kencur', unit: 'kg' },
    { name: 'Kentang', unit: 'kg' },
    { name: 'Kerupuk', unit: 'pcs' },
    { name: 'Ketumbar', unit: 'kg' },
    { name: 'Kol', unit: 'kg' },
    { name: 'Kunyit', unit: 'kg' },
    { name: 'Kunyit bubuk', unit: 'kg' },
    { name: 'Labu Siam', unit: 'kg' },
    { name: 'Lengkuas', unit: 'kg' },
    { name: 'Leunca', unit: 'kg' },
    { name: 'Melinjo', unit: 'kg' },
    { name: 'Merica Halus', unit: 'kg' },
    { name: 'Pete', unit: 'papan' },
    { name: 'Pete (Kupas)', unit: 'kg' },
    { name: 'Santan Kara (Isi 12)', unit: 'Pcs' },
    { name: 'Sawi Hijau', unit: 'ikat' },
    { name: 'Sawi Putih', unit: 'kg' },
    { name: 'Selada Air/Jukut (1 ikat 120gr)', unit: 'ikat' },
    { name: 'Sere', unit: 'kg' },
    { name: 'Tahu Putih', unit: 'biji' },
    { name: 'Tahu Kuning', unit: 'biji' },
    { name: 'Tauge Besar', unit: 'Kg' },
    { name: 'Teri Medan', unit: 'Kg' },
    { name: 'Tempe', unit: 'Papan' },
    { name: 'Terong Ungu (isi 6-7)', unit: 'kg' },
    { name: 'Terong ijo bulat', unit: 'kg' },
    { name: 'Tespong', unit: 'kg' },
    { name: 'Timun Beby', unit: 'kg' },
    { name: 'Tomat Hijau', unit: 'kg' },
    { name: 'Tomat Merah', unit: 'kg' },
    { name: 'Wortel', unit: 'kg' },
    { name: 'Pewarna Kuning Tua (Koepoe)', unit: 'botol' },
    { name: 'Baking Powder (Koepoe) Isi 6', unit: 'botol' },
    { name: 'Poh Pohan', unit: 'Ikat' },
    { name: 'Kelapa Parut', unit: 'Kg' },
    { name: 'Buncis', unit: 'Kg' },
    { name: 'Selada bokor', unit: 'Kg' },
    { name: 'Pakcoy', unit: 'Kg' },
    { name: 'Bihun', unit: 'Pcs' },
    { name: 'Kerupuk Finna', unit: 'Pcs' },
  ],
  minuman: [
    { name: 'Alpukat', unit: 'Kg' },
    { name: 'Daun Pandan', unit: 'Ikat' },
    { name: 'Jeruk Nipis', unit: 'Kg' },
    { name: 'Jeruk Peras', unit: 'Kg' },
    { name: 'Kelapa Muda Kerok', unit: 'Biji' },
    { name: 'Lecy Kaleng', unit: 'Klg' },
    { name: 'Lemon (Impor)', unit: 'Kg' },
    { name: 'Lidah Buaya (Wong Coco)', unit: 'Pack' },
    { name: 'Mutiara', unit: 'Kg' },
    { name: 'Nangka', unit: 'Kg' },
    { name: 'Nata De Coco', unit: 'Pack' },
    { name: 'Selasih', unit: 'Kg' },
    { name: 'Tape Singkong', unit: 'Kg' },
    { name: 'Timun Kuwut', unit: 'Kg' },
    { name: 'Vanilli Bubuk (Isi 6)', unit: 'pack' },
    { name: 'Yakult (Isi 5)', unit: 'Pcs' },
    { name: 'Strawberry', unit: 'Kg' },
  ],
  daging: [
    { name: 'Ikan Asin Jambal', unit: 'Kg' },
    { name: 'Asin cumi', unit: 'Kg' },
    { name: 'Ikan Lele isi 5', unit: 'Ekor' },
    { name: 'Ikan gurame', unit: 'Ekor' },
    { name: 'Ikan Nila isi 4 (pepes)', unit: 'Ekor' },
    { name: 'Gereh Layur/ sepat', unit: 'Kg' },
    { name: 'Cumi', unit: 'Kg' },
    { name: 'Udang', unit: 'Kg' },
    { name: 'Ati Ampela', unit: 'pasang' },
    { name: 'Babat', unit: 'Kg' },
    { name: 'Paru', unit: 'Kg' },
    { name: 'Peda', unit: 'ekor' },
    { name: 'Kulit Ayam', unit: 'Kg' },
    { name: 'Usus Ayam', unit: 'Kg' },
    { name: 'Telur Ayam', unit: 'Kg' },
    { name: 'Telur Asin', unit: 'butir' },
    { name: 'Telur Bebek', unit: 'butir' },
    { name: 'Telur Puyuh', unit: 'Kg' },
    { name: 'Ayam Broiler Logistik', unit: 'Ekor' },
    { name: 'Asin Jambal Ori', unit: 'Ptg' },
    { name: 'Ayam Paha', unit: 'Ptg' },
    { name: 'Ayam Pejantan Logistik', unit: 'Ekor' },
    { name: 'Ayam Dada', unit: 'Kg' },
    { name: 'Bebek Logistik', unit: 'Ekor' },
    { name: 'Bebek Supplier', unit: 'Ekor' },
    { name: 'Kepala ayam', unit: 'kg' },
    { name: 'Daging Sapi', unit: 'Kg' },
    { name: 'Asin Kakap', unit: 'Kg' },
  ],
  gudang: [
    { name: 'Beras C4', unit: 'Kg' },
    { name: 'Beras Thayyib', unit: 'Kg' },
    { name: 'Gula Merah', unit: 'Kg' },
    { name: 'Gula Pasir Kuning', unit: 'Kg' },
    { name: 'Gula Pasir Putih (Gulaku)', unit: 'Kg' },
    { name: 'Kecap Bango', unit: 'Pack' },
    { name: 'Kecap Indofood', unit: 'Pack' },
    { name: 'Kopi (Kapal Api)', unit: 'Pack' },
    { name: 'Margarin (Blue Band 200 gr) isi 60', unit: 'Pack' },
    { name: 'Max Creamer', unit: 'Pack' },
    { name: 'Minyak Goreng (1 Dus 18lt)', unit: 'liter' },
    { name: 'Minyak wijen', unit: 'botol' },
    { name: 'Sirup Marjan Cocopandan', unit: 'botol' },
    { name: 'Sirup Marjan Melon', unit: 'botol' },
    { name: 'Sirup Marjan Melon Squash', unit: 'botol' },
    { name: 'Sirup Marjan Lecy Squash', unit: 'botol' },
    { name: 'Susu Carnation', unit: 'kaleng' },
    { name: 'Susu Carnation Evaporasi', unit: 'kaleng' },
    { name: 'Susu FF Cokelat', unit: 'kaleng' },
    { name: 'Susu FF Putih', unit: 'kaleng' },
    { name: 'Susu Tiga Sapi', unit: 'kaleng' },
    { name: 'Thai Tea ChatraMue Green Tea', unit: 'Pack' },
    { name: 'Thai Tea ChatraMue Brand', unit: 'Pack' },
    { name: 'Teh Gopek (1 Ball 100)', unit: 'Pack' },
    { name: 'Teh Poci (Kuning) 1 ball isi 10 pack', unit: 'Pack' },
    { name: 'Tepung Beras (Rose Brand) 1 dus 20', unit: 'Pcs' },
    { name: 'Tepung Cakra', unit: 'Kg' },
    { name: 'Tepung Maizena (Maizenaku) 250gr', unit: 'pcs' },
    { name: 'Tepung Segitiga Biru', unit: 'Kg' },
    { name: 'Tepung Tapioka (Pak Tani) isi 20', unit: 'Pcs' },
    { name: 'Terasi abc', unit: 'Dus' },
    { name: 'Soun Singa', unit: 'Ball' },
    { name: 'Mie Indomie Kari', unit: 'Pcs' },
  ],
  es_softdrink: [
    { name: 'Air Galon', unit: 'Galon' },
    { name: 'Es Batu', unit: 'Bks' },
    { name: 'Le Mineral 600ml', unit: 'Btl' },
    { name: 'Soda Water (Zoda) isi 24', unit: 'Btl' },
    { name: 'Teh Kotak', unit: 'Btl' },
    { name: 'Air Mineral Gelas', unit: 'Pcs' },
    { name: 'Cleo 220 ml isi 24', unit: 'Btl' },
  ],
  supplies: [
    { name: 'Cup Sealer', unit: 'pack' },
    { name: 'Cup Sambal 25 ml (Isi 40)', unit: 'pcs' },
    { name: 'Mika Sambal', unit: 'pcs' },
    { name: 'Daun Pisang', unit: 'ikat' },
    { name: 'Gelas Cup 16 Oz Oval (Isi 50)', unit: 'pcs' },
    { name: 'Gelas Cup 22 Oz Oval (Isi 50)', unit: 'pcs' },
    { name: 'Handglove', unit: 'pack' },
    { name: 'Karet', unit: 'pack' },
    { name: 'Kertas Minyak', unit: 'pack' },
    { name: 'Kertas Nasi', unit: 'pack' },
    { name: 'Kresek 15', unit: 'pack' },
    { name: 'Kresek 30', unit: 'pack' },
    { name: 'Kresek 24', unit: 'pack' },
    { name: 'Kresek 28 (isi 5)', unit: 'pack' },
    { name: 'Kresek 40 (isi 10)', unit: 'pack' },
    { name: 'Kresek 26', unit: 'pack' },
    { name: 'Kotak Take Away Coklat', unit: 'pcs' },
    { name: 'Lilin', unit: 'pcs' },
    { name: 'Mama Lemon', unit: 'pcs' },
    { name: 'Mika Nasi Kotak (1 dus isi 30 isi 50)', unit: 'pcs' },
    { name: 'Mika ayam (Kecil)', unit: 'pcs' },
    { name: 'Diamond 15x30 (1kg)', unit: 'pack' },
    { name: 'Roll kasir', unit: 'pcs' },
    { name: 'Plastik 10x20 (1/4)', unit: 'pack' },
    { name: 'Plastik 12x25 (1/2)', unit: 'pack' },
    { name: 'Plastik Bumbu 6 x 10', unit: 'pack' },
    { name: 'Plastik 1kg', unit: 'pack' },
    { name: 'Plastik 2 kg', unit: 'pack' },
    { name: 'Plastik Sampah 60x100', unit: 'pack' },
    { name: 'Plastic Wrap 20 cm', unit: 'Roll' },
    { name: 'Plastik Wrapping Jumbo', unit: 'Roll' },
    { name: 'Sabun Colek', unit: 'pcs' },
    { name: 'Sabun Cuci Piring (Techno 5 lt) Dishwashing', unit: 'pcs' },
    { name: 'Sabun Cuci Tangan (Techno 5 lt) Handsoap', unit: 'pcs' },
    { name: 'Sabun Pembersih lantai (Techno 5 lt)', unit: 'pcs' },
    { name: 'Sabun Pembersih Kaca (Techno 5 lt) Glass', unit: 'pcs' },
    { name: 'Daia detergent', unit: 'pcs' },
    { name: 'Sedotan Besar Steril', unit: 'pack' },
    { name: 'Sedotan Kecil Steril', unit: 'Pack' },
    { name: 'Sendok Nasi Kotak (1 dus isi 1000 isi 20)', unit: 'pcs' },
    { name: 'Sikat Kawat', unit: 'pcs' },
    { name: 'Spon Busa', unit: 'pcs' },
    { name: 'Spon Kawat (Isi 12)', unit: 'pcs' },
    { name: 'Karbol', unit: 'Liter' },
    { name: 'Stella matic', unit: 'pcs' },
    { name: 'Tissue Handtowel 24', unit: 'pcs' },
    { name: 'Tissue Meja (Besar)', unit: 'pcs' },
    { name: 'Tissue Meja (Kecil) 60', unit: 'pcs' },
    { name: 'Tusuk gigi', unit: 'Pack' },
    { name: 'Tusuk gigi steril', unit: 'pack' },
    { name: 'Tusuk Sate', unit: 'Pack' },
    { name: 'Mika plastik 3 gx (Isi 50) Sedang', unit: 'pcs' },
    { name: 'Doubletip Busa', unit: 'pcs' },
    { name: 'Vixal', unit: 'Btl' },
    { name: 'Kotak Bsr PYT 700', unit: 'pcs' },
    { name: 'Kotak Kcl PYT 1,600', unit: 'pcs' },
    { name: 'Krts Nasi Logo 3,000', unit: 'pcs' },
    { name: 'Kotak Spesial 800', unit: 'pcs' },
  ],
  bumbu: [
    { name: 'Rebus Goreng', unit: 'Kg' },
    { name: 'Rebus Bakar', unit: 'Kg' },
    { name: 'Oles Goreng', unit: 'Kg' },
    { name: 'Oles Bakar', unit: 'Kg' },
    { name: 'Biang Sambal Mentah', unit: 'Kg' },
    { name: 'Sambal Penyet Ijo', unit: 'Kg' },
    { name: 'Sambal Penyet Merah', unit: 'Kg' },
    { name: 'Sambal Padang Ijo', unit: 'Kg' },
    { name: 'Sambal Padang Merah', unit: 'Kg' },
    { name: 'Sambal Mentah Kecombrang', unit: 'Kg' },
    { name: 'Sambal Terasi Mentah', unit: 'Kg' },
    { name: 'Pasta Nasi Goreng', unit: 'Kg' },
    { name: 'Pasta Tumisan', unit: 'Kg' },
    { name: 'Biang Nasi Liwet', unit: 'Kg' },
    { name: 'Pasta Mie Bangladesh', unit: 'Kg' },
    { name: 'Pasta gulai', unit: 'Kg' },
  ],
  biang: [
    { name: 'Biang Penyet', unit: 'kg' },
    { name: 'Biang Kuning Baru', unit: 'kg' },
    { name: 'Biang Cokelat Baru', unit: 'kg' },
    { name: 'Biang Sambal Penyet', unit: 'kg' },
  ],
  gas_arang: [
    { name: 'Gas', unit: 'tabung' },
    { name: 'Batu Bakaran', unit: 'Biji' },
    { name: 'Batu Bakaran Putih', unit: 'kg' },
  ],
  sayuran_karyawan: [
    { name: '', unit: 'kg' },
    { name: '', unit: 'kg' },
    { name: '', unit: 'ikat' },
    { name: '', unit: 'pcs' },
    { name: '', unit: 'kg' },
  ],
  lain_lain: [
    { name: '', unit: 'pcs' },
    { name: '', unit: 'pcs' },
    { name: '', unit: 'kg' },
    { name: '', unit: 'pack' },
    { name: '', unit: 'pcs' },
  ],
};

export function createInitialItems(): ShoppingItem[] {
  const items: ShoppingItem[] = [];
  (Object.keys(RAW_CATALOG) as CategoryId[]).forEach((categoryId) => {
    RAW_CATALOG[categoryId].forEach((entry, index) => {
      items.push({
        id: `${categoryId}_${index + 1}`,
        categoryId,
        name: entry.name,
        unit: entry.unit,
        sisa: '',
        beli: '',
        jml: 0,
        isCustom: categoryId === 'sayuran_karyawan' || categoryId === 'lain_lain',
      });
    });
  });
  return items;
}

/**
 * Ensures older saved sheets from localStorage automatically receive
 * any newly added master catalog categories or items without losing saved values.
 */
export function hydrateSheetCatalog(sheet: DailyShoppingSheet): DailyShoppingSheet {
  const existingById = new Map(sheet.items.map((item) => [item.id, item]));
  const existingByNameCat = new Map(
    sheet.items
      .filter((i) => i.name.trim() !== '')
      .map((item) => [`${item.categoryId}::${item.name.trim().toLowerCase()}`, item])
  );

  const hydrated: ShoppingItem[] = [];
  const usedIds = new Set<string>();

  (Object.keys(RAW_CATALOG) as CategoryId[]).forEach((categoryId) => {
    RAW_CATALOG[categoryId].forEach((entry, index) => {
      const canonicalId = `${categoryId}_${index + 1}`;
      const matchByName =
        entry.name.trim() !== ''
          ? existingByNameCat.get(`${categoryId}::${entry.name.trim().toLowerCase()}`)
          : undefined;
      const matchById = existingById.get(canonicalId);
      const found = matchByName ?? (categoryId === 'sayuran_karyawan' || categoryId === 'lain_lain' ? matchById : undefined);

      if (found) {
        usedIds.add(found.id);
        const nextUnit =
          canonicalId === 'daging_9' && found.unit === 'Kg'
            ? entry.unit
            : found.unit || entry.unit;
        hydrated.push({
          ...found,
          id: canonicalId,
          name: found.name || entry.name,
          unit: nextUnit,
        });
      } else {
        hydrated.push({
          id: canonicalId,
          categoryId,
          name: entry.name,
          unit: entry.unit,
          sisa: '',
          beli: '',
          jml: 0,
          isCustom: categoryId === 'sayuran_karyawan' || categoryId === 'lain_lain',
        });
      }
    });
  });

  // Preserve any user-added custom items or legacy items with filled values
  for (const oldItem of sheet.items) {
    if (usedIds.has(oldItem.id)) continue;
    const hasValue = oldItem.beli.trim() !== '' || oldItem.sisa.trim() !== '' || oldItem.jml > 0;
    if (oldItem.isCustom || hasValue) {
      hydrated.push(oldItem);
    }
  }

  return {
    ...sheet,
    items: hydrated,
  };
}

const INDONESIAN_DATE_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const INDONESIAN_MONTH_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
});

export function formatIndonesianDateLabel(dateISO: string): string {
  if (!dateISO) return '';
  const date = new Date(`${dateISO}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateISO;
  return INDONESIAN_DATE_FORMATTER.format(date);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  return INDONESIAN_MONTH_FORMATTER.format(date);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createBlankSheet(dateISO: string = getTodayISO()): DailyShoppingSheet {
  return {
    id: `sheet_${dateISO}_${Date.now()}`,
    dateISO,
    dateLabel: formatIndonesianDateLabel(dateISO),
    items: createInitialItems(),
    extraExpenses: {
      belanjaSore: 0,
      bensin: 0,
      parkir: 0,
      uangMakan: 0,
    },
    modalBelanja: 0,
    signOff: {
      disusunOleh: '',
      diperiksaOleh: '',
      disetujuiOleh: '',
    },
    updatedAt: new Date().toISOString(),
  };
}
