const { chromium } = require('playwright');
const { normalizeProduct } = require('../parser');

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
];

function randomUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

async function scrapeProduct(url, proxyConfig = {}) {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-web-security',
      '--disable-features=IsolateOrigins,site-per-process'
    ],
    proxy: proxyConfig.enabled && proxyConfig.url
      ? { server: proxyConfig.url }
      : undefined
  });

  const context = await browser.newContext({
    userAgent: randomUA(),
    viewport: { width: 1920, height: 1080 },
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    extraHTTPHeaders: {
      'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7'
    }
  });

  const page = await context.newPage();

  try {
    await page.goto(url, {
      waitUntil: 'networkidle',
      timeout: 30000
    });

    await page.waitForTimeout(2000);

    const data = await page.evaluate(() => {
      const result = {};

      try {
        const ldScript = document.querySelector('script[type="application/ld+json"]');
        if (ldScript) {
          const parsed = JSON.parse(ldScript.textContent);
          if (Array.isArray(parsed)) {
            parsed.forEach(item => { Object.assign(result, item); });
          } else {
            Object.assign(result, parsed);
          }
        }
      } catch (e) {}

      try {
        const runParams = document.querySelector('script#ali-prefetch-data');
        if (runParams) {
          const parsed = JSON.parse(runParams.textContent);
          Object.assign(result, parsed);
        }
      } catch (e) {}

      try {
        const dataScripts = document.querySelectorAll('script');
        for (const script of dataScripts) {
          const text = script.textContent || '';
          if (text.includes('window.runParams') || text.includes('window._dscache')) {
            const match = text.match(/(?:window\.runParams|window\._dscache|data|__INITIAL_STATE__)\s*=\s*({.*?});/s);
            if (match) {
              const parsed = JSON.parse(match[1]);
              Object.assign(result, parsed);
            }
          }
        }
      } catch (e) {}

      return result;
    });

    const domData = await page.evaluate(() => {
      const d = {};

      const titleEl = document.querySelector('[class*="product-title"]') ||
        document.querySelector('h1') ||
        document.querySelector('[data-pl="product-title"]');
      d.title = titleEl?.textContent?.trim() || document.title?.replace(' - AliExpress', '').trim() || '';

      const priceEl = document.querySelector('[class*="product-price"]') ||
        document.querySelector('[class*="price-current"]') ||
        document.querySelector('.uniform-banner-box-price');
      d.price = priceEl?.textContent?.replace(/[^0-9.,]/g, '').trim() || '';

      const discountEl = document.querySelector('[class*="price-original"]') ||
        document.querySelector('[class*="product-price-original"]');
      d.originalPrice = discountEl?.textContent?.replace(/[^0-9.,]/g, '').trim() || '';

      const ratingEl = document.querySelector('[class*="rating"]') ||
        document.querySelector('[class*="evaluate"]');
      d.rating = ratingEl?.textContent?.match(/[\d.]+/)?.[0] || '';

      const storeEl = document.querySelector('[class*="store-name"]') ||
        document.querySelector('[class*="shop-name"]') ||
        document.querySelector('[class*="seller-name"]');
      d.storeName = storeEl?.textContent?.trim() || '';

      const soldEl = document.querySelector('[class*="sold"]') ||
        document.querySelector('[class*="order-number"]') ||
        document.querySelector('[class*="trade-count"]');
      d.soldCount = soldEl?.textContent?.replace(/[^0-9]/g, '') || '0';

      const imgEls = document.querySelectorAll('[class*="image-gallery"] img, [class*="product-image"] img, .pic img');
      d.images = Array.from(imgEls).slice(0, 10).map(img => img.src || img.getAttribute('data-src')).filter(Boolean);

      return d;
    });

    const productId = url.match(/(\d{9,20})/)?.[1] || '';
    const title = data.name || data.title || domData.title || '';

    const raw = {
      product_id: productId,
      title: title,
      original_price: data.offers?.price || data.originalPrice || domData.originalPrice || domData.price || '0',
      discount_price: data.offers?.price || data.salePrice || domData.price || '0',
      currency: data.offers?.priceCurrency || 'USD',
      image_urls: domData.images.length > 0
        ? domData.images
        : (data.image || data.image_urls || []),
      rating: domData.rating || data.aggregateRating?.ratingValue || 0,
      sold_count: domData.soldCount || data.interactionStatistic?.userInteractionCount || 0,
      store_name: domData.storeName || '',
      store_url: '',
      specifications: data.specs || [],
      sku_list: data.skuList || data.skus || [],
      description_excerpt: data.description || '',
      url: url,
      source: 'playwright'
    };

    return normalizeProduct(raw);

  } catch (err) {
    throw new Error(`Scraping failed: ${err.message}`);
  } finally {
    await browser.close();
  }
}

module.exports = { scrapeProduct };
