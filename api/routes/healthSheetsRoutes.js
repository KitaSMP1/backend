import express from 'express';
import { google } from 'googleapis';

const router = express.Router();

// Validate Google Sheets configuration
async function validateGoogleSheetsConfig() {
  const errors = [];

  // Clean environment variables by removing potential surrounding quotes
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.replace(/^"|"$/g, '');
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.replace(/^"|"$/g, '');
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/^"|"$/g, '');

  if (!spreadsheetId) {
    errors.push('GOOGLE_SHEETS_SPREADSHEET_ID not configured');
  }
  if (!serviceAccountEmail) {
    errors.push('GOOGLE_SERVICE_ACCOUNT_EMAIL not configured');
  }
  if (!privateKey) {
    errors.push('GOOGLE_PRIVATE_KEY not configured');
  }

  return {
    configured: errors.length === 0,
    errors,
    spreadsheetId: spreadsheetId, // Return the cleaned value
  };
}

// Test Google Sheets connection
async function testGoogleSheetsConnection() {
  try {
    // Get cleaned spreadsheet ID
    const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.replace(/^"|"$/g, '');

    const privateKey = process.env.GOOGLE_PRIVATE_KEY
      ? process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n').trim()
      : '';

    // Remove quotes from environment variables if they exist
    const cleanEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim().replace(/^"|"$/g, '');
    const cleanPrivateKey = privateKey.replace(/^"|"$/g, '');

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

    const sheets = google.sheets({ version: 'v4', auth });

    // Try to get spreadsheet metadata (lightweight check)
    const response = await sheets.spreadsheets.get({
      spreadsheetId: spreadsheetId,
    });

    return {
      connected: true,
      spreadsheetId: spreadsheetId,
      spreadsheetTitle: response.data.properties?.title,
    };
  } catch (error) {
    return {
      connected: false,
      error: error.message,
    };
  }
}

// GET /api/health/sheets - Check Google Sheets connection status
router.get('/', async (req, res) => {
  try {
    const configStatus = await validateGoogleSheetsConfig();

    if (!configStatus.configured) {
      return res.json({
        configured: false,
        spreadsheetId: undefined,
        error: configStatus.errors.join('; '),
      });
    }

    const connectionStatus = await testGoogleSheetsConnection();

    res.json({
      configured: configStatus.configured,
      connected: connectionStatus.connected,
      spreadsheetId: configStatus.spreadsheetId, // Use the cleaned spreadsheet ID from configStatus
      spreadsheetTitle: connectionStatus.spreadsheetTitle,
      error: connectionStatus.error,
    });
  } catch (error) {
    res.status(500).json({
      configured: false,
      connected: false,
      error: error.message,
    });
  }
});

export default router;
