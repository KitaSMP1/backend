/**
 * Google Sheets Data Parser Service
 * Membaca data dari Google Sheets sesuai struktur PANEL, EMPLOYEE, CASH, LOAD, UNLOAD
 */

import { readFromSheet } from './googleSheetsService.js';

// Helper untuk parsing angka dengan dukungan format lokal ("67.527,20" atau "67,527.20")
function parseNumericString(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return isNaN(raw) ? null : raw;

  if (typeof raw !== 'string') {
    const num = Number(raw);
    return isNaN(num) ? null : num;
  }

  let value = raw.trim();
  if (!value) return null;

  // Buang semua karakter selain digit, tanda minus, titik, dan koma
  value = value.replace(/[^0-9,.-]/g, '');

  const hasComma = value.includes(',');
  const hasDot = value.includes('.');

  if (hasComma && hasDot) {
    // Jika ada koma dan titik, dan koma muncul setelah titik terakhir,
    // anggap format "67.527,20" (titik = ribuan, koma = desimal)
    if (value.lastIndexOf(',') > value.lastIndexOf('.')) {
      value = value.replace(/\./g, '');
      value = value.replace(',', '.');
    } else {
      // Format "67,527.20" (koma = ribuan, titik = desimal)
      value = value.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    // Hanya ada koma: anggap koma sebagai desimal
    value = value.replace(',', '.');
  } else {
    // Hanya titik atau tidak ada pemisah.
    // Jika polanya seperti "6.000" atau "136.852" (kelompok 3 digit),
    // anggap titik sebagai pemisah ribuan -> buang semua titik.
    const thousandPattern = /^\d{1,3}(\.\d{3})+$/;
    if (hasDot && thousandPattern.test(value)) {
      value = value.replace(/\./g, '');
    }
  }

  const num = parseFloat(value);
  return isNaN(num) ? null : num;
}

// Helper function untuk get cell value
function getCellValue(range, sheetData) {
  try {
    // Parse range seperti "B4" menjadi row dan column
    const match = range.match(/([A-Z]+)(\d+)/);
    if (!match) return null;
    
    const colLetter = match[1];
    const rowNum = parseInt(match[2]) - 1; // Convert to 0-based
    
    // Convert column letter ke index
    let colIndex = 0;
    for (let i = 0; i < colLetter.length; i++) {
      colIndex = colIndex * 26 + (colLetter.charCodeAt(i) - 64);
    }
    colIndex--; // Convert to 0-based
    
    if (sheetData[rowNum] && sheetData[rowNum][colIndex] !== undefined) {
      const value = sheetData[rowNum][colIndex];
      // Coba parse sebagai angka dengan dukungan format lokal
      const numValue = parseNumericString(value);
      return numValue === null ? value : numValue;
    }
    return null;
  } catch (error) {
    console.error('Error getting cell value:', error);
    return null;
  }
}

// Helper function untuk format currency dengan simbol $
function formatCurrency(value) {
  const numValue = parseNumericString(value);
  if (numValue === null) return value;
  return `$${numValue}`;
}

// Helper function untuk get range values
function getRangeValues(startRange, endRange, sheetData) {
  try {
    const startMatch = startRange.match(/([A-Z]+)(\d+)/);
    const endMatch = endRange.match(/([A-Z]+)(\d+)/);

    if (!startMatch || !endMatch) return [];

    const startRow = parseInt(startMatch[2]) - 1;
    const endRow = parseInt(endMatch[2]) - 1;
    const startCol = startMatch[1].charCodeAt(0) - 65;
    const endCol = endMatch[1].charCodeAt(0) - 65;

    const values = [];
    for (let row = startRow; row <= endRow; row++) {
      if (sheetData[row]) {
        for (let col = startCol; col <= endCol; col++) {
          if (sheetData[row][col]) {
            values.push(sheetData[row][col]);
          }
        }
      }
    }
    return values;
  } catch (error) {
    console.error('Error getting range values:', error);
    return [];
  }
}

/**
 * Parse PANEL Sheet
 * Reads: Bank summary, Plant sales, Warehouse data
 */
export async function parsePanelSheet() {
  try {
    const sheetData = await readFromSheet('PANEL', 'A1:H20');

    const panelData = {
      bank: {
        income: formatCurrency(getCellValue('B4', sheetData) || 0),      // Pemasukan: PANEL!B4
        expense: formatCurrency(getCellValue('C4', sheetData) || 0),    // Pengeluaran: PANEL!C4
        net: formatCurrency(getCellValue('D4', sheetData) || 0),        // Bersih: PANEL!D4
        ownerIncome: formatCurrency(getCellValue('E4', sheetData) || 0), // Pendapatan Owner: PANEL!E4
        managerIncome: formatCurrency(getCellValue('G4', sheetData) || 0), // Pendapatan Manager: PANEL!G4
      },
      plantSales: {
        onion: formatCurrency(getCellValue('B8', sheetData) || 0),      // Onion: PANEL!B8
        corn: formatCurrency(getCellValue('C8', sheetData) || 0),       // CORN: PANEL!C8
        potato: formatCurrency(getCellValue('D8', sheetData) || 0),     // POTATO: PANEL!D8
        carrot: formatCurrency(getCellValue('E8', sheetData) || 0),     // CARROT: PANEL!E8
        totalIncome: formatCurrency(getCellValue('F8', sheetData) || 0), // TOTAL UANG MASUK: PANEL!F8
      },
      warehouse: {
        masuk: {
          onion: formatCurrency(getCellValue('B14', sheetData) || 0),   // Plant MASUK Onion: PANEL!B14
          corn: formatCurrency(getCellValue('C14', sheetData) || 0),    // Plant MASUK CORN: PANEL!C14
          potato: formatCurrency(getCellValue('D14', sheetData) || 0),  // Plant MASUK POTATO: PANEL!D14
          carrot: formatCurrency(getCellValue('E14', sheetData) || 0),  // Plant MASUK CARROT: PANEL!E14
          total: formatCurrency(getCellValue('F14', sheetData) || 0),   // TOTAL MASUK: PANEL!F14
        },
        keluar: {
          onion: formatCurrency(getCellValue('B18', sheetData) || 0),   // Plant Keluar Onion: PANEL!B18
          corn: formatCurrency(getCellValue('C18', sheetData) || 0),    // Plant Keluar CORN: PANEL!C18
          potato: formatCurrency(getCellValue('D18', sheetData) || 0),  // Plant Keluar POTATO: PANEL!D18
          carrot: formatCurrency(getCellValue('E18', sheetData) || 0),  // Plant Keluar CARROT: PANEL!E18
          total: formatCurrency(getCellValue('G14', sheetData) || 0),   // TOTAL KELUAR: PANEL!G14 (diperbaiki dari G18 ke G14)
        },
        sisa: formatCurrency(getCellValue('H14', sheetData) || 0),      // SISA: PANEL!H14 (diperbaiki dari H18 ke H14)
      }
    };

    return panelData;
  } catch (error) {
    console.error('Error parsing PANEL sheet:', error);
    throw error;
  }
}

/**
 * Parse EMPLOYEE Sheet
 * Reads: Employee details (NAME, SHIFT, SEEDS, INFRACTION, SSRP, PLANT, SALARY)
 */
export async function parseEmployeeSheet() {
  try {
    const sheetData = await readFromSheet('EMPLOYEE', 'A1:G50');

    const employees = [];
    const shiftNames = ['Pagi (06:00 - 12:00)', 'Siang (12:00 - 18:00)', 'Sore (18:00 - 00:00)', 'Malam (00:00 - 06:00)'];
    
    // Always read all 4 employees from rows 4-7 (including vacant positions)
    for (let row = 4; row <= 7; row++) {
      const rowIndex = row - 4; // 0-3
      const employee = {
        name: sheetData[row - 1]?.[0] || '',
        shift: sheetData[row - 1]?.[1] || shiftNames[rowIndex],
        seeds: formatCurrency(sheetData[row - 1]?.[2] || 0),
        infractionPoint: formatCurrency(sheetData[row - 1]?.[3] || 0),
        ssrp: sheetData[row - 1]?.[4] || '',
        totalPlants: formatCurrency(sheetData[row - 1]?.[5] || 0),
        salary: formatCurrency(sheetData[row - 1]?.[6] || 0),
        workerIndex: rowIndex + 1, // 1-4
        isVacant: !sheetData[row - 1]?.[0] // vacant if no name
      };

      // Always push all 4 workers (including vacant)
      employees.push(employee);
    }

    return {
      employees,
      plantRecords: await parseEmployeePlantRecords(sheetData),
    };
  } catch (error) {
    console.error('Error parsing EMPLOYEE sheet:', error);
    throw error;
  }
}

/**
 * Parse EMPLOYEE Plant Records
 * Reads: Daily seeds data for each employee
 */
async function parseEmployeePlantRecords(sheetData) {
  try {
    // Get employee plant records
    const employeeRecords = [];
    const employeeNames = ['Name1', 'Name2', 'Name3', 'Name4'];
    const columnIndices = [1, 2, 3, 4]; // Columns B, C, D, E
    
    for (let i = 0; i < 4; i++) {
      const colIndex = columnIndices[i];
      const employeeName = sheetData[13]?.[colIndex] || employeeNames[i]; // Row 14 has name

      // For plant records we want plain numeric values (no $),
      // so downstream UI can format them however it wants.
      const seedsRaw = sheetData[14]?.[colIndex] || 0; // Row 15 has seeds
      const totalSeedsRaw = sheetData[15]?.[colIndex] || 0; // Row 16 has total

      const seeds = parseNumericString(seedsRaw) ?? 0;
      const totalSeeds = parseNumericString(totalSeedsRaw) ?? 0;

      const dailyRecords = [];
      for (let row = 17; row <= 46; row++) {
        const dateCell = sheetData[row - 1]?.[0] || '';
        const value = sheetData[row - 1]?.[colIndex];
        dailyRecords.push({
          date: dateCell,
          seeds: parseNumericString(value) ?? 0,
        });
      }

      employeeRecords.push({
        name: employeeName,
        seeds,
        totalSeeds,
        dailyRecords,
      });
    }
    
    return employeeRecords;
  } catch (error) {
    console.error('Error parsing plant records:', error);
    return [];
  }
}

/**
 * Parse CASH Sheet
 * Reads: Cash flow transactions (Pengeluaran/Expense tracking)
 * Structure:
 *   A: Date (CASH!A4 - CASH!A*)
 *   B: Category (CASH!B4 - CASH!B*)
 *   C: Description (CASH!C4 - CASH!C*)
 *   D: Expense (Pengeluaran) (CASH!D4 - CASH!D*)
 *   E: Total (Total Pengeluaran) (CASH!E4)
 */
export async function parseCashSheet() {
  try {
    const sheetData = await readFromSheet('CASH', 'A1:E100');

    const transactions = [];

    // Read all rows starting from row 4 (which is index 3 in 0-based array)
    // sheetData[0] = Row 1, sheetData[1] = Row 2, sheetData[2] = Row 3, sheetData[3] = Row 4, etc
    for (let i = 3; i < sheetData.length; i++) {
      const row = sheetData[i];
      if (!row || !row[0]) continue; // Skip empty rows

      const date = row[0];           // Column A - DATE: CASH!A4 - CASH!A*
      const category = row[1] || '';  // Column B - CATEGORY: CASH!B4 - CASH!B*
      const description = row[2] || ''; // Column C - DESCRIPTION: CASH!C4 - CASH!C*
      const expenseRaw = row[3];     // Column D - EXPENSE: CASH!D4 - CASH!D*

      // IMPORTANT:
      // Datanya jangan dikurangi/ditambahi -> ambil persis dari kolom EXPENSE (D)
      // tanpa fallback atau perhitungan tambahan dengan kolom TOTAL (E).
      // Hanya tambahkan simbol $ di depan angka tersebut.

      const transaction = {
        date,
        category,
        description,
        // Langsung format nilai EXPENSE dari kolom D dengan simbol $
        expense: formatCurrency(expenseRaw || 0),
      };
      transactions.push(transaction);
    }

    // TOTAL: CASH!E4 (jika dibutuhkan sebagai ringkasan keseluruhan expense)
    const totalExpenseCell = sheetData[3]?.[4]; // Row 4 (index 3), Column E (index 4)

    return {
      transactions,
      cashFlowData: transactions,
      totalExpense: formatCurrency(totalExpenseCell || 0),
    };
  } catch (error) {
    console.error('Error parsing CASH sheet:', error);
    throw error;
  }
}

/**
 * Parse LOAD Sheet
 * Reads: Inbound warehouse (Plant masuk)
 */
export async function parseLoadSheet() {
  try {
    const sheetData = await readFromSheet('LOAD', 'A1:P10');
    
    const loadData = {
      onion: [],
      corn: [],
      potato: [],
      carrot: [],
      totals: {
        // Totals untuk plant in adalah JUMLAH TANAMAN (bukan currency)
        onion: parseNumericString(getCellValue('M6', sheetData) || 0) || 0,
        corn: parseNumericString(getCellValue('N6', sheetData) || 0) || 0,
        potato: parseNumericString(getCellValue('O6', sheetData) || 0) || 0,
        carrot: parseNumericString(getCellValue('P6', sheetData) || 0) || 0,
      }
    };

    // Parse Onion (A:B)
    for (let row = 4; row < sheetData.length; row++) {
      if (sheetData[row]?.[0]) {
        loadData.onion.push({
          date: sheetData[row][0],
          // Plant In = jumlah tanaman (angka biasa)
          quantity: parseNumericString(sheetData[row][1] || 0) || 0,
        });
      }
    }

    // Parse Corn (D:E)
    for (let row = 4; row < sheetData.length; row++) {
      if (sheetData[row]?.[3]) {
        loadData.corn.push({
          date: sheetData[row][3],
          quantity: parseNumericString(sheetData[row][4] || 0) || 0,
        });
      }
    }

    // Parse Potato (G:H)
    for (let row = 4; row < sheetData.length; row++) {
      if (sheetData[row]?.[6]) {
        loadData.potato.push({
          date: sheetData[row][6],
          quantity: parseNumericString(sheetData[row][7] || 0) || 0,
        });
      }
    }

    // Parse Carrot (J:K)
    for (let row = 4; row < sheetData.length; row++) {
      if (sheetData[row]?.[9]) {
        loadData.carrot.push({
          date: sheetData[row][9],
          quantity: parseNumericString(sheetData[row][10] || 0) || 0,
        });
      }
    }
    
    return loadData;
  } catch (error) {
    console.error('Error parsing LOAD sheet:', error);
    throw error;
  }
}

/**
 * Parse UNLOAD Sheet
 * Reads: Outbound warehouse (Plant keluar)
 */
export async function parseUnloadSheet() {
  try {
    const sheetData = await readFromSheet('UNLOAD', 'A1:Q10');
    
    const unloadData = {
      onion: [],
      corn: [],
      potato: [],
      carrot: [],
      totals: {
        // Totals untuk plant out adalah JUMLAH TANAMAN (bukan currency)
        onion: parseNumericString(getCellValue('N6', sheetData) || 0) || 0,
        corn: parseNumericString(getCellValue('O6', sheetData) || 0) || 0,
        potato: parseNumericString(getCellValue('P6', sheetData) || 0) || 0,
        carrot: parseNumericString(getCellValue('Q6', sheetData) || 0) || 0,
      }
    };

    // Parse Onion (A:B)
    for (let row = 4; row < sheetData.length; row++) {
      if (sheetData[row]?.[0]) {
        unloadData.onion.push({
          date: sheetData[row][0],
          // Plant Out = jumlah tanaman (angka biasa)
          quantity: parseNumericString(sheetData[row][1] || 0) || 0,
        });
      }
    }

    // Parse Corn (D:E)
    for (let row = 4; row < sheetData.length; row++) {
      if (sheetData[row]?.[3]) {
        unloadData.corn.push({
          date: sheetData[row][3],
          quantity: parseNumericString(sheetData[row][4] || 0) || 0,
        });
      }
    }

    // Parse Potato (G:H)
    for (let row = 4; row < sheetData.length; row++) {
      if (sheetData[row]?.[6]) {
        unloadData.potato.push({
          date: sheetData[row][6],
          quantity: parseNumericString(sheetData[row][7] || 0) || 0,
        });
      }
    }

    // Parse Carrot (J:K)
    for (let row = 4; row < sheetData.length; row++) {
      if (sheetData[row]?.[9]) {
        unloadData.carrot.push({
          date: sheetData[row][9],
          quantity: parseNumericString(sheetData[row][10] || 0) || 0,
        });
      }
    }
    
    return unloadData;
  } catch (error) {
    console.error('Error parsing UNLOAD sheet:', error);
    throw error;
  }
}

/**
 * Parse all sheets and return combined data
 */
export async function parseAllSheets() {
  try {
    const [panelData, employeeData, cashData, loadData, unloadData] = await Promise.all([
      parsePanelSheet(),
      parseEmployeeSheet(),
      parseCashSheet(),
      parseLoadSheet(),
      parseUnloadSheet(),
    ]);
    
    return {
      panel: panelData,
      employee: employeeData,
      cash: cashData,
      load: loadData,
      unload: unloadData,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Error parsing all sheets:', error);
    throw error;
  }
}

export default {
  parsePanelSheet,
  parseEmployeeSheet,
  parseCashSheet,
  parseLoadSheet,
  parseUnloadSheet,
  parseAllSheets,
};
