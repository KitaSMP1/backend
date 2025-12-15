#!/usr/bin/env node

/**
 * Backend API Test Suite
 * Jalankan dengan: node server/tests/testEndpoints.js
 * Pastikan backend server sudah berjalan sebelumnya
 */

const http = require('http');

const BASE_URL = 'http://localhost:3001/api';
const FARM_ID = 'default-farm';

// Color output untuk terminal
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m',
};

function log(color, message) {
  console.log(`${color}${message}${colors.reset}`);
}

function makeRequest(method, endpoint, queryParams = {}) {
  return new Promise((resolve, reject) => {
    const query = new URLSearchParams(queryParams).toString();
    const url = new URL(query ? `${BASE_URL}${endpoint}?${query}` : `${BASE_URL}${endpoint}`);
    
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      timeout: 5000,
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: JSON.parse(data),
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: data,
          });
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    req.end();
  });
}

async function testEndpoint(name, method, endpoint, queryParams = {}) {
  try {
    log(colors.blue, `\n📝 Testing: ${name}`);
    log(colors.blue, `   ${method} ${endpoint}${Object.keys(queryParams).length > 0 ? '?...' : ''}`);
    
    const response = await makeRequest(method, endpoint, queryParams);
    
    if (response.status >= 200 && response.status < 300) {
      log(colors.green, `   ✓ Status ${response.status} OK`);
      
      if (response.body.success || response.body.status) {
        log(colors.green, `   ✓ Response valid`);
        if (response.body.data) {
          log(colors.green, `   ✓ Data received: ${JSON.stringify(response.body.data).substring(0, 100)}...`);
        }
      }
      return true;
    } else {
      log(colors.red, `   ✗ Status ${response.status} Error`);
      log(colors.red, `   ${JSON.stringify(response.body).substring(0, 100)}...`);
      return false;
    }
  } catch (error) {
    log(colors.red, `   ✗ Error: ${error.message}`);
    return false;
  }
}

async function runTests() {
  log(colors.yellow, '\n╔════════════════════════════════════════╗');
  log(colors.yellow, '║   Backend API Endpoint Test Suite      ║');
  log(colors.yellow, '║   Testing: http://localhost:3001/api   ║');
  log(colors.yellow, '╚════════════════════════════════════════╝\n');

  const results = {};

  // 1. Health Checks
  log(colors.blue, '\n=== 1. HEALTH CHECKS ===');
  results.health = await testEndpoint(
    'Health Check - Server & MySQL',
    'GET',
    '/health'
  );

  results.healthSheets = await testEndpoint(
    'Health Check - Google Sheets',
    'GET',
    '/health/sheets'
  );

  // 2. Finance Data
  log(colors.blue, '\n=== 2. FINANCE DATA ===');
  results.panel = await testEndpoint(
    'Panel Data (Bank Summary)',
    'GET',
    '/panel',
    { farm_id: FARM_ID }
  );

  results.cashFlow = await testEndpoint(
    'Cash Flow (Transactions)',
    'GET',
    '/cash-flow/default-farm'
  );

  // 3. Warehouse Inventory
  log(colors.blue, '\n=== 3. WAREHOUSE INVENTORY ===');
  results.load = await testEndpoint(
    'Load Records (Inbound)',
    'GET',
    '/load',
    { farm_id: FARM_ID }
  );

  results.loadSummary = await testEndpoint(
    'Load Summary by Plant Type',
    'GET',
    '/load/summary',
    { farm_id: FARM_ID }
  );

  results.unload = await testEndpoint(
    'Unload Records (Outbound)',
    'GET',
    '/unload',
    { farm_id: FARM_ID }
  );

  results.unloadSummary = await testEndpoint(
    'Unload Summary by Plant Type',
    'GET',
    '/unload/summary',
    { farm_id: FARM_ID }
  );

  // Summary
  log(colors.yellow, '\n╔════════════════════════════════════════╗');
  log(colors.yellow, '║              TEST SUMMARY               ║');
  log(colors.yellow, '╚════════════════════════════════════════╝');

  const passed = Object.values(results).filter(r => r === true).length;
  const failed = Object.values(results).filter(r => r === false).length;
  const total = Object.keys(results).length;

  log(colors.green, `\n✓ Passed: ${passed}/${total}`);
  if (failed > 0) {
    log(colors.red, `✗ Failed: ${failed}/${total}`);
  }

  log(colors.yellow, '\n📊 Endpoint Status:');
  Object.entries(results).forEach(([name, result]) => {
    const status = result ? '✓' : '✗';
    const color = result ? colors.green : colors.red;
    log(color, `   ${status} ${name}`);
  });

  log(colors.yellow, '\n🎯 Next Steps:');
  if (passed === total) {
    log(colors.green, '   ✓ All endpoints working!');
    log(colors.green, '   ✓ Frontend can now display live data');
    log(colors.green, '   ✓ Admin Panel should show "Connected" status');
  } else {
    log(colors.yellow, '   ⚠ Some endpoints failed');
    log(colors.yellow, '   ⚠ Check server logs for errors');
    log(colors.yellow, '   ⚠ Verify database tables were created');
    log(colors.yellow, '   ⚠ Ensure .env.local has correct values');
  }

  log(colors.blue, '\n');
}

runTests().catch(err => {
  log(colors.red, `\n❌ Test Suite Error: ${err.message}`);
  log(colors.yellow, '\nMake sure backend server is running:');
  log(colors.yellow, '  npm run server\n');
});
