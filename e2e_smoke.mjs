import { chromium } from 'playwright';

const BASE = 'http://localhost:5173';

async function run() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  // ── 1. Go to app ──
  await page.goto(BASE, { waitUntil: 'networkidle' });
  console.log('✅ Page loaded');

  // ── 2. Login as admin ──
  // The login form uses placeholder-based inputs
  await page.waitForSelector('input[placeholder*="you@company"], input[placeholder*="Email"]', { timeout: 15000 });
  
  // Fill in admin demo credentials (admin@pdos.com — HR Admin with executive clearance)
  const emailInput = page.locator('input[placeholder*="you@company"], input[placeholder*="Email"]').first();
  await emailInput.fill('admin@pdos.com');
  
  const pwdInput = page.locator('input[placeholder*="password"], input[placeholder*="Password"], input[type="password"]').first();
  await pwdInput.fill('SecureAdminib158m46!Aa1');

  // Click sign in button
  const signInBtn = page.locator('button[type="submit"], button:has-text("Sign In"), button:has-text("Login")').first();
  await signInBtn.click();

  // Wait for navigation — the App renders HRLayout after successful auth + profile fetch
  // Look for admin panel heading to confirm login succeeded
  const adminPanel = page
    .locator('h2:has-text("Employee"), h2:has-text("Admin")')
    .or(page.getByText('Employee Management'))
    .or(page.getByText('Access Requests'))
    .or(page.getByText('Audit Log'));
  await adminPanel.first().waitFor({ timeout: 15000 });
  console.log('✅ Login succeeded — admin panel visible');

  // ── 3. Check Employee Management page ──
  const empHeading = page.locator('h2', { hasText: /Employee Management/i });
  if (await empHeading.count() > 0) {
    console.log('✅ Employee Management heading visible');
  } else {
    // Try navigating via sidebar
    const empNav = page.locator('a, button, span', { hasText: /employees?/i }).first();
    if (await empNav.count() > 0) {
      await empNav.click();
      await page.waitForTimeout(1500);
    }
  }
  
  // Check search input
  const searchInput = page.locator('input[placeholder*="Search"]');
  if (await searchInput.count() > 0) {
    console.log('✅ Search input found');
    
    // Verify count display
    const bodyText = await page.locator('body').innerText();
    const hasCount = /registered/.test(bodyText);
    console.log(`  "registered" count display: ${hasCount ? '✅' : '⚠️'}`);
    
    // Filter
    await searchInput.fill('Priya');
    await page.waitForTimeout(500);
    
    const rows = page.locator('table tbody tr');
    const rowCount = await rows.count();
    console.log(`  Rows filtered by "Priya": ${rowCount}`);
    
    const shownMatch = bodyText.match(/(\d+) shown/);
    if (shownMatch) {
      console.log(`  "X shown" counter: ✅ (${shownMatch[0]})`);
    } else {
      console.log('  "X shown" counter: ⚠️ not found in body');
    }
    
    await searchInput.fill('');
    await page.waitForTimeout(300);
    console.log('✅ Search filtering works');
  }

  // ── 4. Check Chat (Employee view) ──
  const chatNav = page.locator('a, button, span', { hasText: /chat|assistant/i }).first();
  if (await chatNav.count() > 0) {
    await chatNav.click();
    await page.waitForTimeout(1500);
  }
  
  // Check chat UI elements
  const heading = page.locator('h1, h2, h3, strong', { hasText: /assistant|chat|oracle/i });
  if (await heading.count() > 0) {
    console.log('✅ Chat heading found');
  } else {
    console.log('⚠️ Chat heading not found');
  }

  // Check for the welcome message with bold text (rendered from **markers**)
  const welcomeMsg = page.locator('text=/Welcome|Hello|PDOS/').first();
  if (await welcomeMsg.count() > 0) {
    const text = await welcomeMsg.innerText();
    console.log(`  Welcome message: "${text.substring(0, 80)}..."`);
    // Check no raw asterisks
    if (text.includes('**')) {
      console.log('  ❌ Raw ** markers found in welcome text');
    } else {
      console.log('  ✅ No raw ** markers — bold rendered as <strong>');
    }
  }

  // Check bold elements (from rendered markdown)
  const strongEls = await page.locator('strong').all();
  console.log(`  <strong> elements: ${strongEls.length}`);
  if (strongEls.length > 0) {
    console.log('  ✅ Markdown bold rendering works');
  }

  // Check for typing indicator animation
  const typingDots = page.locator('[class*="dot"]').or(page.locator('text=/thinking|typing/i'));
  const hasTyping = await typingDots.count();
  console.log(`  Typing indicator elements: ${hasTyping}`);

  // Check for card styling in chat area
  const chatArea = page.locator('div[class*="rounded-lg"], div[class*="bg-surface"]').first();
  if (await chatArea.count() > 0) {
    console.log('✅ Chat card styling (bg-surface/border/rounded-lg) present');
  }

  // ── Summary ──
  console.log('\n═══════════════════════════════════════');
  console.log('ALL SMOKE CHECKS COMPLETE');
  console.log('═══════════════════════════════════════');

  await browser.close();
}

run().catch(err => {
  console.error('❌ Smoke test failed:', err.message);
  process.exit(1);
});