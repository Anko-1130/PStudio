import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = process.env.PSTUDIO_TEST_URL || "http://127.0.0.1:5000/";
const rates = [
  { date: "2026-12-10", base: "JPY", quote: "USD", rate: 0.01 },
  { date: "2026-12-10", base: "JPY", quote: "CNY", rate: 0.05 },
  { date: "2026-12-10", base: "JPY", quote: "EUR", rate: 0.006 },
  { date: "2026-12-10", base: "JPY", quote: "KRW", rate: 9 }
];

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  await page.route("https://api.frankfurter.dev/**", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(rates)
  }));

  await page.goto(new URL("/plans", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await page.locator("#page-plans").waitFor();
  await page.locator("#pricing-donation-amount").waitFor();

  const donation = page.locator(".pricing-donation");
  assert.equal(await donation.evaluate(element => element.closest(".pricing-grid")), null,
    "one-time support must not participate in the subscription grid");
  assert.ok(await donation.evaluate(element => element.getBoundingClientRect().height < 400),
    "one-time support card should use content height rather than stretching to the grid row");

  const select = page.locator("#pricing-donation-amount");
  assert.equal(await select.locator("option").count(), 100, "donation selector must contain 100 fixed JPY steps");
  assert.equal(await select.locator("option").first().getAttribute("value"), "100");
  assert.equal(await select.locator("option").last().getAttribute("value"), "10000");
  assert.equal(await select.inputValue(), "1000");

  const chevrons = await page.locator(
    ".project-backup-trigger .ui-chevron path, .language-picker-trigger .ui-chevron path, .pricing-donation-select-wrap .ui-chevron path"
  ).evaluateAll(paths => paths.map(path => path.getAttribute("d")));
  assert.equal(chevrons.length, 3);
  assert.equal(new Set(chevrons).size, 1, "Backup, language, and donation dropdown chevrons must match");
  assert.equal(
    await select.evaluate(element => getComputedStyle(element).appearance),
    "none",
    "native dropdown arrows must be replaced with the shared PStudio chevron"
  );

  async function chooseLanguage(language) {
    await page.locator("#language-picker-trigger").click();
    await page.locator('#language-picker-menu [data-language="' + language + '"]').click();
  }
  async function waitCurrency(currency) {
    await page.waitForFunction(expected => document.querySelector("#page-plans")?.dataset.currency === expected, currency);
  }
  const locales = [
    ["ja", "JPY", "単発支援", "¥"],
    ["en", "USD", "One-Time Support", "$"],
    ["zh", "CNY", "单次支持", "¥"],
    ["es", "EUR", "Apoyo puntual", "€"],
    ["fr", "EUR", "Soutien ponctuel", "€"],
    ["ko", "KRW", "일회성 후원", "₩"]
  ];

  for (const [language, currency, title, symbol] of locales) {
    await chooseLanguage(language);
    await waitCurrency(currency);
    assert.equal((await page.locator("#pricing-donation-title").innerText()).trim(), title,
      language + " one-time support heading must be localized");
    assert.ok((await page.locator(".pricing-donation-range").innerText()).includes(symbol),
      language + " donation range must use the locale currency symbol");
    assert.equal(await select.inputValue(), "1000", "selection must retain its JPY base value when locale changes");
    assert.equal(await select.locator("option").count(), 100);
    assert.ok((await page.locator("#page-plans .pricing-grid .pricing-card").nth(1).locator(".pricing-price-value").innerText()).includes(symbol),
      language + " subscription price must use the same currency");
    const accountRules = (await page.locator('#page-plans [data-pricing-key="pageDescription"]').innerText()).trim();
    assert.ok(accountRules.length > 70, language + " guest and account rules must be visible");
    assert.match(accountRules, /Cloud|cloud|クラウド|云|nube|Cloud|클라우드/i,
      language + " must explain Cloud account requirements");

  }

  await chooseLanguage("en");
  await waitCurrency("USD");
  const proPrice = page.locator("#page-plans .pricing-grid .pricing-card").nth(1).locator(".pricing-price-value");
  assert.equal((await proPrice.innerText()).trim(), "$10.00");
  assert.match(await page.locator('[data-pricing-key="donationSeparationNote"]').innerText(), /separate.*recurring/i);

  await page.locator('[data-billing-period="annual"]').click();
  assert.equal((await proPrice.innerText()).trim(), "$120.00");
  assert.match(await page.locator('[data-pricing-key="billingDescription"]').innerText(), /annual/i);
  await page.locator('[data-billing-period="monthly"]').click();
  assert.equal((await proPrice.innerText()).trim(), "$10.00");

  await chooseLanguage("ja");
  await waitCurrency("JPY");
  assert.match(await page.locator('[data-pricing-key="donationSeparationNote"]').innerText(), /Creator Supportとは別/);
  assert.match(await page.locator('[data-pricing-key="donationCurrencyNote"]').innerText(), /日本円/);
} finally {
  await browser.close();
}
