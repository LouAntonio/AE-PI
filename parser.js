function parseIdentifier(input) {
  input = input.trim();

  if (!input) return null;

  if (/^\d{9,20}$/.test(input)) {
    return { type: 'id', productId: input, url: `https://www.aliexpress.com/item/${input}.html` };
  }

  const patterns = [
    { regex: /aliexpress\.com\/item\/(\d+)/i, group: 1 },
    { regex: /aliexpress\.com\/i\/(\d+)/i, group: 1 },
    { regex: /aliexpress\.com\/p\/[^/]+\/(\d+)/i, group: 1 },
    { regex: /a\.aliexpress\.com\/_([a-zA-Z0-9]+)/i, group: 1, short: true },
    { regex: /aliexpress\.us\/item\/(\d+)/i, group: 1 },
  ];

  for (const p of patterns) {
    const match = input.match(p.regex);
    if (match) {
      const id = match[p.group];
      return {
        type: p.short ? 'shortlink' : 'url',
        productId: p.short ? id : id,
        url: p.short
          ? input.match(/https?:\/\/[^\s]+/)?.[0] || input
          : `https://www.aliexpress.com/item/${id}.html`,
        originalUrl: input.match(/https?:\/\/[^\s]+/)?.[0] || (p.short ? input : null)
      };
    }
  }

  return null;
}

function normalizeProduct(raw) {
  return {
    product_id: raw.product_id || raw.productId || '',
    title: raw.title || raw.subject || '',
    original_price: parseFloat(raw.original_price || raw.originalPrice || raw.price || 0),
    discount_price: parseFloat(raw.discount_price || raw.discountPrice || raw.salePrice || raw.offerPrice || raw.original_price || raw.price || 0),
    currency: raw.currency || raw.currencyCode || 'USD',
    image_urls: JSON.stringify(
      (raw.image_urls || raw.imageUrls || raw.images || [])
        .filter(Boolean)
        .slice(0, 10)
    ),
    rating: parseFloat(raw.rating || raw.evaluateRate || raw.avgRating || 0),
    sold_count: parseInt(raw.sold_count || raw.soldCount || raw.tradeCount || raw.orderQuantity || 0, 10),
    store_name: raw.store_name || raw.storeName || raw.shopName || raw.shopUrl || '',
    store_url: raw.store_url || raw.storeUrl || raw.shopUrl || '',
    specifications: JSON.stringify(raw.specifications || raw.specs || raw.productSpecs || []),
    sku_list: JSON.stringify(raw.sku_list || raw.skuList || raw.skus || raw.skuInfos || []),
    description_excerpt: raw.description_excerpt || raw.descriptionExcerpt || raw.description
      ? (raw.description || '').replace(/<[^>]*>/g, '').slice(0, 500)
      : '',
    category_name: raw.category_name || raw.categoryName || raw.category || '',
    url: raw.url || raw.productUrl || raw.product_detail_url || '',
    source: raw.source || 'api'
  };
}

module.exports = { parseIdentifier, normalizeProduct };
