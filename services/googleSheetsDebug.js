import { google } from 'googleapis';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

/**
 * Debug utility for Google Sheets API connection
 */

export async function testGoogleSheetsConnection() {
  console.log('\n🔍 Testing Google Sheets Connection...\n');

  // Check environment variables
  console.log('1️⃣  Checking Environment Variables:');
  const requiredVars = [
    'GOOGLE_SHEETS_SPREADSHEET_ID',
    'GOOGLE_SERVICE_ACCOUNT_EMAIL',
    'GOOGLE_PRIVATE_KEY'
  ];

  const envStatus = {};
  for (const varName of requiredVars) {
    const value = process.env[varName];
    envStatus[varName] = value ? '✅ SET' : '❌ MISSING';
    if (varName === 'GOOGLE_PRIVATE_KEY' && value) {
      console.log(`   • ${varName}: ✅ SET (length: ${value.length} chars)`);
    } else {
      console.log(`   • ${varName}: ${envStatus[varName]}`);
    }
  }

  // Check private key format
  if (process.env.GOOGLE_PRIVATE_KEY) {
    console.log('\n2️⃣  Validating Private Key Format:');
    const privateKey = process.env.GOOGLE_PRIVATE_KEY;
    
    if (privateKey.includes('BEGIN PRIVATE KEY')) {
      console.log('   ✅ Begins with "BEGIN PRIVATE KEY"');
    } else {
      console.log('   ❌ Missing "BEGIN PRIVATE KEY"');
    }
    
    if (privateKey.includes('END PRIVATE KEY')) {
      console.log('   ✅ Ends with "END PRIVATE KEY"');
    } else {
      console.log('   ❌ Missing "END PRIVATE KEY"');
    }

    // Check for escaped vs real newlines
    const hasEscapedNewlines = privateKey.includes('\\n');
    const hasRealNewlines = privateKey.includes('\n');
    
    console.log(`   • Contains escaped newlines (\\n): ${hasEscapedNewlines ? '✅' : '❌'}`);
    console.log(`   • Contains real newlines: ${hasRealNewlines ? '✅' : '❌'}`);
  }

  // Try to authenticate
  console.log('\n3️⃣  Testing Authentication:');
  try {
    const privateKey = process.env.GOOGLE_PRIVATE_KEY
      .replace(/\\n/g, '\n')
      .trim();

    const auth = new google.auth.GoogleAuth({
      credentials: {
        type: 'service_account',
        client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim(),
        private_key: privateKey,
      },
      scopes: [
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/drive'
      ],
    });

    const authToken = await auth.getAccessToken();
    console.log('   ✅ Authentication successful!');
    const tokenPreview = authToken?.token?.substring(0, 20) || 'N/A';
    console.log(`   • Token type: ${tokenPreview}...`);
  } catch (error) {
    console.log('   ❌ Authentication failed!');
    console.log(`   • Error: ${error.message}`);
    return false;
  }

  // Try to access spreadsheet metadata
  console.log('\n4️⃣  Testing Spreadsheet Access:');
  try {
    const privateKey = process.env.GOOGLE_PRIVATE_KEY
      .replace(/\\n/g, '\n')
      .trim();

    const auth = new google.auth.GoogleAuth({
      credentials: {
        type: 'service_account',
        client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim(),
        private_key: privateKey,
      },
      scopes: [
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/drive'
      ],
    });

    const sheets = google.sheets({ version: 'v4', auth });
    const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;

    const response = await sheets.spreadsheets.get({
      spreadsheetId,
    });

    console.log('   ✅ Spreadsheet found!');
    console.log(`   • Title: ${response.data.properties.title}`);
    console.log(`   • Sheets available: ${response.data.sheets.length}`);
    
    console.log('\n   Sheet names:');
    response.data.sheets.forEach(sheet => {
      console.log(`     - ${sheet.properties.title}`);
    });

    return true;
  } catch (error) {
    console.log('   ❌ Failed to access spreadsheet!');
    console.log(`   • Error: ${error.message}`);
    if (error.status) {
      console.log(`   • Status code: ${error.status}`);
    }
    return false;
  }
}

export async function testReadFromSheet(sheetName) {
  console.log(`\n5️⃣  Testing Read from Sheet: "${sheetName}"`);
  try {
    const privateKey = process.env.GOOGLE_PRIVATE_KEY
      .replace(/\\n/g, '\n')
      .trim();

    const auth = new google.auth.GoogleAuth({
      credentials: {
        type: 'service_account',
        client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim(),
        private_key: privateKey,
      },
      scopes: [
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/drive'
      ],
    });

    const sheets = google.sheets({ version: 'v4', auth });
    const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A1:Z10`,
    });

    console.log(`   ✅ Successfully read from "${sheetName}"!`);
    console.log(`   • Rows found: ${response.data.values?.length || 0}`);
    
    if (response.data.values) {
      console.log('   • Preview (first 3 rows):');
      response.data.values.slice(0, 3).forEach((row, idx) => {
        console.log(`     Row ${idx + 1}: ${row.slice(0, 5).join(' | ')}`);
      });
    }

    return true;
  } catch (error) {
    console.log(`   ❌ Failed to read from "${sheetName}"!`);
    console.log(`   • Error: ${error.message}`);
    if (error.status) {
      console.log(`   • Status code: ${error.status}`);
    }
    return false;
  }
}

// Run all tests
export async function runAllTests() {
  const connection = await testGoogleSheetsConnection();
  
  if (connection) {
    await testReadFromSheet('Panel');
    await testReadFromSheet('Employee');
  }

  console.log('\n✨ Debug test complete!\n');
}
