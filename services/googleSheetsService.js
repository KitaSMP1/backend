import { google } from 'googleapis';

// The environment variables are loaded via server.js
// We will clean the values on usage to handle possible surrounding quotes

function validateGoogleCredentials() {
  // Clean environment variables to remove potential surrounding quotes
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.replace(/^"|"$/g, '');
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.replace(/^"|"$/g, '');
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/^"|"$/g, '');

  const requiredEnvVars = [
    { name: 'GOOGLE_SHEETS_SPREADSHEET_ID', value: spreadsheetId },
    { name: 'GOOGLE_SERVICE_ACCOUNT_EMAIL', value: serviceAccountEmail },
    { name: 'GOOGLE_PRIVATE_KEY', value: privateKey }
  ];

  const missing = requiredEnvVars
    .filter(v => !v.value)
    .map(v => v.name);

  if (missing.length > 0) {
    throw new Error(`Missing Google Sheets credentials: ${missing.join(', ')}`);
  }
}

function getGoogleSheetsClient() {
  try {
    validateGoogleCredentials();

    // Clean and properly handle the private key - replace literal \n strings with actual newlines
    const rawPrivateKey = process.env.GOOGLE_PRIVATE_KEY;
    const cleanPrivateKey = rawPrivateKey ? rawPrivateKey.replace(/^"|"$/g, '').replace(/\\n/g, '\n').trim() : '';

    // Clean email
    const cleanEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ? process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL.replace(/^"|"$/g, '').trim() : '';

    const auth = new google.auth.GoogleAuth({
      credentials: {
        type: 'service_account',
        client_email: cleanEmail,
        private_key: cleanPrivateKey,
      },
      scopes: [
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/drive'
      ],
    });

    return google.sheets({ version: 'v4', auth });
  } catch (error) {
    console.error('Error creating Google Sheets client:', error.message);
    throw new Error(`Google Sheets authentication failed: ${error.message}`);
  }
}

export async function readFromSheet(sheetName, range = 'A:Z') {
  try {
    // Clean SPREADSHEET_ID from environment variable
    const cleanSpreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.replace(/^"|"$/g, '');
    const sheets = getGoogleSheetsClient();

    if (!cleanSpreadsheetId) {
      throw new Error('GOOGLE_SHEETS_SPREADSHEET_ID is not set');
    }

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: cleanSpreadsheetId,
      range: `${sheetName}!${range}`,
      valueRenderOption: 'FORMATTED_VALUE', // Get calculated values instead of formulas
    });

    const values = response.data.values || [];

    if (values.length === 0) {
      console.warn(`Sheet "${sheetName}" is empty or range "${range}" has no data`);
    }

    return values;
  } catch (error) {
    console.error(`Error reading from sheet "${sheetName}":`, {
      message: error.message,
      code: error.code,
      status: error.status,
    });
    throw new Error(`Failed to read from Google Sheet "${sheetName}": ${error.message}`);
  }
}

export async function writeToSheet(sheetName, range, values) {
  try {
    // Clean SPREADSHEET_ID from environment variable
    const cleanSpreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.replace(/^"|"$/g, '');
    const sheets = getGoogleSheetsClient();

    if (!cleanSpreadsheetId) {
      throw new Error('GOOGLE_SHEETS_SPREADSHEET_ID is not set');
    }

    const response = await sheets.spreadsheets.values.update({
      spreadsheetId: cleanSpreadsheetId,
      range: `${sheetName}!${range}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values,
      },
    });

    console.log(`Successfully wrote ${values.length} rows to "${sheetName}" at range "${range}"`);
    return response.data;
  } catch (error) {
    console.error(`Error writing to sheet "${sheetName}":`, {
      message: error.message,
      code: error.code,
      status: error.status,
    });
    throw new Error(`Failed to write to Google Sheet "${sheetName}": ${error.message}`);
  }
}

export async function appendToSheet(sheetName, values) {
  try {
    // Clean SPREADSHEET_ID from environment variable
    const cleanSpreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.replace(/^"|"$/g, '');
    const sheets = getGoogleSheetsClient();

    if (!cleanSpreadsheetId) {
      throw new Error('GOOGLE_SHEETS_SPREADSHEET_ID is not set');
    }

    const response = await sheets.spreadsheets.values.append({
      spreadsheetId: cleanSpreadsheetId,
      range: `${sheetName}!A:Z`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values,
      },
    });

    console.log(`Successfully appended ${values.length} rows to "${sheetName}"`);
    return response.data;
  } catch (error) {
    console.error(`Error appending to sheet "${sheetName}":`, {
      message: error.message,
      code: error.code,
      status: error.status,
    });
    throw new Error(`Failed to append to Google Sheet "${sheetName}": ${error.message}`);
  }
}

export async function clearSheet(sheetName, range = 'A2:Z') {
  try {
    // Clean SPREADSHEET_ID from environment variable
    const cleanSpreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.replace(/^"|"$/g, '');
    const sheets = getGoogleSheetsClient();

    if (!cleanSpreadsheetId) {
      throw new Error('GOOGLE_SHEETS_SPREADSHEET_ID is not set');
    }

    const response = await sheets.spreadsheets.values.clear({
      spreadsheetId: cleanSpreadsheetId,
      range: `${sheetName}!${range}`,
    });

    console.log(`Successfully cleared range "${range}" in sheet "${sheetName}"`);
    return response.data;
  } catch (error) {
    console.error(`Error clearing sheet "${sheetName}":`, {
      message: error.message,
      code: error.code,
      status: error.status,
    });
    throw new Error(`Failed to clear Google Sheet "${sheetName}": ${error.message}`);
  }
}

export async function syncToGoogleSheets(entityType, data) {
  let sheetName = '';
  let rows = [];

  switch (entityType) {
    case 'users':
      sheetName = 'Users';
      rows = data.map((user) => [
        user.id,
        user.username,
        user.email,
        user.discord_id || '',
        user.ucp_name || '',
        user.role,
        user.about || '',
        user.created_at,
      ]);
      break;

    case 'employees':
      sheetName = 'Employees';
      rows = data.map((emp) => [
        emp.id,
        emp.name,
        emp.role,
        emp.status,
        emp.email || '',
        emp.phone || '',
        emp.join_date || '',
        emp.salary || 0,
        emp.performance_score || 0,
      ]);
      break;

    case 'vacancies':
      sheetName = 'Vacancies';
      rows = data.map((vac) => [
        vac.id,
        vac.job,
        vac.location,
        vac.quota,
        vac.filled,
        vac.status,
        vac.description || '',
        vac.salary_range || '',
      ]);
      break;

    case 'applications':
      sheetName = 'Applications';
      rows = data.map((app) => [
        app.id,
        app.vacancy_id,
        app.applicant_name,
        app.applicant_email,
        app.status,
        app.applied_date,
        app.notes || '',
      ]);
      break;

    case 'panel':
      sheetName = 'Panel';
      if (data.length > 0) {
        const panel = data[0];
        await writeToSheet('Panel', 'B4:G4', [[
          panel.pemasukan || 0,
          panel.pengeluaran || 0,
          panel.bersih || 0,
          panel.pendapatan_owner || 0,
          '',
          panel.pendapatan_manager || 0,
        ]]);
        return { success: true, rowsWritten: 1 };
      }
      break;

    case 'employee_details':
      sheetName = 'Employee';
      rows = data.map((emp) => [
        emp.name || '',
        emp.shift || '',
        emp.seeds || 0,
        emp.infraction_point || 0,
        emp.ssrp_completed ? 'Yes' : 'No',
        emp.total_plants || 0,
        emp.salary || 0,
      ]);
      if (rows.length > 0) {
        await writeToSheet('Employee', 'A4:G' + (3 + rows.length), rows);
        return { success: true, rowsWritten: rows.length };
      }
      break;

    case 'cash_flow':
      sheetName = 'Cash';
      rows = data.map((cf) => [
        cf.transaction_date,
        cf.category || '',
        cf.description || '',
        cf.expense || 0,
        cf.income || 0,
      ]);
      if (rows.length > 0) {
        await clearSheet('Cash', 'A4:E1000');
        await writeToSheet('Cash', 'A4', rows);
        return { success: true, rowsWritten: rows.length };
      }
      break;

    case 'load':
      sheetName = 'Load';
      const loadByType = {
        Onion: [],
        Corn: [],
        Potato: [],
        Carrot: [],
      };
      
      data.forEach(item => {
        if (loadByType[item.plant_type]) {
          loadByType[item.plant_type].push([item.load_date, item.quantity]);
        }
      });

      if (loadByType.Onion.length > 0) await writeToSheet('Load', 'A4', loadByType.Onion);
      if (loadByType.Corn.length > 0) await writeToSheet('Load', 'D4', loadByType.Corn);
      if (loadByType.Potato.length > 0) await writeToSheet('Load', 'G4', loadByType.Potato);
      if (loadByType.Carrot.length > 0) await writeToSheet('Load', 'J4', loadByType.Carrot);
      
      return { success: true, rowsWritten: data.length };

    case 'unload':
      sheetName = 'Unload';
      const unloadByType = {
        Onion: [],
        Corn: [],
        Potato: [],
        Carrot: [],
      };
      
      data.forEach(item => {
        if (unloadByType[item.plant_type]) {
          unloadByType[item.plant_type].push([item.unload_date, item.quantity]);
        }
      });

      if (unloadByType.Onion.length > 0) await writeToSheet('Unload', 'A4', unloadByType.Onion);
      if (unloadByType.Corn.length > 0) await writeToSheet('Unload', 'D4', unloadByType.Corn);
      if (unloadByType.Potato.length > 0) await writeToSheet('Unload', 'G4', unloadByType.Potato);
      if (unloadByType.Carrot.length > 0) await writeToSheet('Unload', 'J4', unloadByType.Carrot);
      
      return { success: true, rowsWritten: data.length };
  }

  if (rows.length > 0 && sheetName && !['Panel', 'Employee', 'Cash', 'Load', 'Unload'].includes(sheetName)) {
    await clearSheet(sheetName);
    await appendToSheet(sheetName, rows);
  }

  return { success: true, rowsWritten: rows.length };
}

export async function syncFromGoogleSheets(entityType) {
  const sheetName = entityType.charAt(0).toUpperCase() + entityType.slice(1);
  const values = await readFromSheet(sheetName);
  const data = values.slice(1);
  return data;
}

export default {
  readFromSheet,
  writeToSheet,
  appendToSheet,
  clearSheet,
  syncToGoogleSheets,
  syncFromGoogleSheets,
};
