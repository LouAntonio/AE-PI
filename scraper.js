const config = require('./config');
const { parseIdentifier } = require('./parser');
const apiScraper = require('./scrapers/apiScraper');
const playwrightScraper = require('./scrapers/playwrightScraper');
const db = require('./db');

async function importProduct(input) {
  const parsed = parseIdentifier(input);
  if (!parsed) {
    throw new Error('Could not identify product. Use a valid AliExpress URL or product ID.');
  }

  const cfg = config.load();
  const url = parsed.url;

  let products;
  if (cfg.mode === 'api') {
    products = await apiScraper.getProductDetail(parsed.productId, cfg);
  } else {
    const product = await playwrightScraper.scrapeProduct(url, cfg.proxy);
    products = [product];
  }

  const saved = [];
  for (const p of products) {
    const inserted = db.insertProduct(p);
    saved.push(inserted);
  }

  return { products: saved, identifier: parsed };
}

module.exports = { importProduct };
