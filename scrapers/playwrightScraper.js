const { chromium } = require('playwright');
const { normalizeProduct } = require('../parser');

const USER_AGENTS = [
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
	'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
];

function randomUA() {
	return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function extractBlob(data, depth = 0) {
	if (depth > 5 || typeof data !== 'object' || data === null) return {};
	const result = {};

	for (const [key, val] of Object.entries(data)) {
		const lowKey = key.toLowerCase();

		if (typeof val === 'string' || typeof val === 'number') {
			if (lowKey.includes('title') || lowKey === 'subject') {
				if (!result.title) result.title = String(val);
			}
			if (lowKey.includes('price') || lowKey.includes('sale') || lowKey === 'price') {
				if (!result.price) result.price = val;
			}
			if (
				lowKey.includes('rating') ||
				lowKey.includes('evaluate') ||
				lowKey.includes('star')
			) {
				if (!result.rating) result.rating = val;
			}
			if (lowKey.includes('store') || lowKey.includes('shop') || lowKey.includes('seller')) {
				if (!result.storeName) result.storeName = String(val);
			}
			if (lowKey.includes('currency') || lowKey.includes('cur')) {
				if (!result.currency) result.currency = String(val);
			}
			if (
				lowKey.includes('sold') ||
				lowKey.includes('order') ||
				lowKey.includes('trade') ||
				(lowKey.includes('sale') && lowKey !== 'saleprice')
			) {
				if (!result.soldCount) {
					const n = parseInt(String(val).replace(/[^0-9]/g, ''), 10);
					if (!isNaN(n) && n > 0) result.soldCount = n;
				}
			}
		}

		if (typeof val === 'object' && val !== null) {
			if (Array.isArray(val)) {
				for (const item of val) {
					const sub = extractBlob(item, depth + 1);
					for (const [k, v] of Object.entries(sub)) {
						if (!result[k]) result[k] = v;
					}
				}
			} else {
				const sub = extractBlob(val, depth + 1);
				for (const [k, v] of Object.entries(sub)) {
					if (!result[k]) result[k] = v;
				}
			}
		}
	}

	return result;
}

async function scrapeProduct(url, proxyConfig = {}) {
	const browser = await chromium.launch({
		headless: true,
		args: [
			'--no-sandbox',
			'--disable-setuid-sandbox',
			'--disable-web-security',
			'--disable-features=IsolateOrigins,site-per-process',
			'--disable-blink-features=AutomationControlled',
		],
		proxy: proxyConfig.enabled && proxyConfig.url ? { server: proxyConfig.url } : undefined,
	});

	const context = await browser.newContext({
		userAgent: randomUA(),
		viewport: { width: 1920, height: 1080 },
		locale: 'pt-BR',
		timezoneId: 'America/Sao_Paulo',
		extraHTTPHeaders: {
			'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
		},
	});

	const page = await context.newPage();

	try {
		await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
		await page.waitForTimeout(4000);

		const isChallenge = await page.evaluate(() => {
			return (
				document.title.includes('captcha') ||
				document.title.includes('Challenge') ||
				document.body.innerHTML.includes('cf-browser-verification') ||
				document.body.innerHTML.includes('Just a moment')
			);
		});

		if (isChallenge) {
			throw new Error(
				'AliExpress challenge page detected (captcha/cloudflare). Try again or use a proxy.'
			);
		}

		const productId = url.match(/(\d{9,20})/)?.[1] || '';

		// --- Layer 1: JSON-LD ---
		const jsonld = await page.evaluate(() => {
			try {
				const script = document.querySelector('script[type="application/ld+json"]');
				if (!script) return {};
				const data = JSON.parse(script.textContent);
				const item = Array.isArray(data)
					? data.find((d) => d['@type'] === 'Product')
					: data;
				if (!item || item['@type'] !== 'Product') return {};
				return {
					title: item.name,
					price: item.offers?.price,
					currency: item.offers?.priceCurrency,
					image: item.image,
					rating: item.aggregateRating?.ratingValue,
					soldCount: item.interactionStatistic?.userInteractionCount,
					description: item.description,
				};
			} catch {
				return {};
			}
		});

		// --- Layer 2: Meta tags ---
		const meta = await page.evaluate(() => {
			const get = (prop, fallback) =>
				document.querySelector(`meta[property="${prop}"]`)?.content ||
				document.querySelector(`meta[name="${prop}"]`)?.content ||
				fallback;
			return {
				title: get('og:title', ''),
				description: get('og:description', ''),
				image: get('og:image', ''),
				price: get('product:price:amount', ''),
				currency: get('product:price:currency', ''),
			};
		});

		// --- Layer 3: __INITIAL_STATE__ / embedded data ---
		const embedded = await page.evaluate(() => {
			const result = {};
			const patterns = [
				/__INITIAL_STATE__\s*=\s*(\{.+?\});/s,
				/window\._dscache\s*=\s*(\{.+?\});/s,
				/window\.runParams\s*=\s*(\{.+?\});/s,
				/window\.data\s*=\s*(\{.+?\});/s,
				/window\.g_config\s*=\s*(\{.+?\});/s,
				/data\s*:\s*(\{.+?\})/s,
			];

			const scripts = document.querySelectorAll('script:not([src])');
			for (const script of scripts) {
				const text = script.textContent || '';
				for (const pattern of patterns) {
					const match = text.match(pattern);
					if (match) {
						try {
							const parsed = JSON.parse(match[1]);
							Object.assign(result, parsed);
						} catch {
							continue;
						}
					}
				}

				if (
					text.includes('skuInfos') ||
					text.includes('productDetail') ||
					text.includes('globalData')
				) {
					const varMatch = text.match(/(?:window\.)?(\w+)\s*=\s*(\{.+?\});/s);
					if (varMatch) {
						try {
							const parsed = JSON.parse(varMatch[2]);
							Object.assign(result, parsed);
						} catch {}
					}
				}
			}
			return result;
		});

		const blob = extractBlob(embedded);

		// --- Layer 4: DOM extraction with robust selectors ---
		const dom = await page.evaluate(() => {
			const d = {};

			d.pageTitle = document.title?.replace(/ - AliExpress.*$/, '').trim() || '';

			const h1 = document.querySelector('h1');
			d.title = h1?.textContent?.trim() || '';

			const titleAttr = document.querySelector('[data-pl="product-title"]');
			if (titleAttr) d.title = titleAttr.textContent?.trim() || d.title;

			const allTexts = document.body.innerText;

			const pricePattern = /([\$\€\£\R\S\¥])\s*([\d,]+\.?\d*)/;
			const prices = [];
			const walker = document.createTreeWalker(
				document.body,
				NodeFilter.SHOW_TEXT,
				null,
				false
			);
			let node;
			while ((node = walker.nextNode())) {
				const text = node.textContent?.trim();
				if (!text) continue;
				const match = text.match(pricePattern);
				if (match) {
					const val = parseFloat(match[2].replace(/,/g, ''));
					if (!isNaN(val) && val > 0) prices.push(val);
				}
			}
			if (prices.length > 0) {
				prices.sort((a, b) => a - b);
				d.price = prices[0];
				if (prices.length > 1) d.originalPrice = prices[prices.length - 1];
			}

			const ratingMatch =
				allTexts.match(/([\d.]+)\s*(?:de\s*5|out\s*of\s*5|★|estrela)/i) ||
				allTexts.match(/(?:★|rating|avaliação|avaliacao)\s*([\d.]+)/i);
			if (ratingMatch) d.rating = ratingMatch[1];

			const storeLinks = document.querySelectorAll('a[href*="/store/"], a[href*="store="]');
			for (const link of storeLinks) {
				const name = link.textContent?.trim();
				if (name && name.length > 0 && name.length < 100 && !name.includes('aliexpress')) {
					d.storeName = name;
					d.storeUrl = link.href;
					break;
				}
			}

			if (!d.storeName) {
				const storeEls = document.querySelectorAll(
					'[class*="store"], [class*="shop"], [class*="seller"], [class*="store-name"]'
				);
				for (const el of storeEls) {
					const text = el.textContent?.trim();
					if (
						text &&
						text.length > 0 &&
						text.length < 60 &&
						!text.toLowerCase().includes('aliexpress')
					) {
						d.storeName = text;
						break;
					}
				}
			}

			const soldMatch =
				allTexts.match(/([\d,.]+)\s*(?:vendidos?|sold|pedidos?)/i) ||
				allTexts.match(/(?:vendidos?|sold)\s*[:\s]*([\d,.]+)/i);
			if (soldMatch) {
				d.soldCount = parseInt(soldMatch[1].replace(/[.,]/g, ''), 10);
			}

			const imgs = [];
			const gallery =
				document.querySelector('[class*="gallery"]') ||
				document.querySelector('[class*="image-view"]') ||
				document.querySelector('[class*="slider"]');
			if (gallery) {
				gallery.querySelectorAll('img').forEach((img) => {
					const src = img.src || img.getAttribute('data-src') || '';
					if (src && !src.includes('data:image')) imgs.push(src);
				});
			}
			if (imgs.length === 0) {
				document.querySelectorAll('img').forEach((img) => {
					const src = img.src || '';
					if (
						src &&
						!src.includes('data:image') &&
						!src.includes('icon') &&
						src.includes('alicdn')
					) {
						imgs.push(src);
					}
				});
			}
			d.images = [...new Set(imgs)].slice(0, 10);

			return d;
		});

		// --- Merge layers (priority: jsonld > meta > embedded > dom) ---
		const title = jsonld.title || meta.title || blob.title || dom.title || dom.pageTitle || '';

		const priceVal = parseFloat(jsonld.price || meta.price || blob.price || dom.price || 0);
		const originalPriceVal = parseFloat(
			blob.originalPrice || dom.originalPrice || priceVal || 0
		);

		const raw = {
			product_id: productId,
			title,
			original_price: Math.max(priceVal, originalPriceVal),
			discount_price: Math.min(priceVal, originalPriceVal) || priceVal,
			currency: jsonld.currency || meta.currency || blob.currency || 'USD',
			image_urls: [
				...new Set([
					...(Array.isArray(meta.image) ? meta.image : meta.image ? [meta.image] : []),
					...(Array.isArray(jsonld.image)
						? jsonld.image
						: jsonld.image
							? [jsonld.image]
							: []),
					...dom.images,
				]),
			]
				.filter(Boolean)
				.slice(0, 10),
			rating: parseFloat(jsonld.rating || blob.rating || dom.rating || 0),
			sold_count: parseInt(jsonld.soldCount || blob.soldCount || dom.soldCount || 0, 10),
			store_name: blob.storeName || dom.storeName || '',
			store_url: dom.storeUrl || '',
			specifications: [],
			sku_list: [],
			description_excerpt: jsonld.description || meta.description || '',
			url,
			source: 'playwright',
		};

		return normalizeProduct(raw);
	} catch (err) {
		throw new Error(`${err.message}`);
	} finally {
		await browser.close();
	}
}

module.exports = { scrapeProduct };
