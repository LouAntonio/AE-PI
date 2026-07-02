const axios = require('axios');
const crypto = require('crypto');
const config = require('../config');
const { normalizeProduct } = require('../parser');

const API_URL = 'http://gw.api.taobao.com/router/rest';

function sign(params, secret, method = 'md5') {
  const keys = Object.keys(params).sort();
  const sorted = keys.map(k => `${k}${params[k]}`).join('');

  if (method === 'hmac') {
    const hmac = crypto.createHmac('md5', secret);
    hmac.update(sorted);
    return hmac.digest('base64');
  }

  const md5 = crypto.createHash('md5');
  md5.update(secret + sorted + secret);
  return md5.digest('hex').toUpperCase();
}

function buildParams(method, appKey, extra = {}) {
  const params = {
    method,
    app_key: appKey,
    timestamp: new Date().toISOString().replace(/\.\d{3}Z/, '+08:00').replace(/T/, ' '),
    format: 'json',
    v: '2.0',
    sign_method: 'md5',
    ...extra
  };
  return params;
}

async function getProductDetail(productIds, cfg) {
  const { appKey, appSecret } = cfg.credentials;
  if (!appKey || !appSecret) {
    throw new Error('API credentials not configured. Set App Key and App Secret in settings.');
  }

  const ids = Array.isArray(productIds) ? productIds.join(',') : productIds;

  const params = buildParams('aliexpress.affiliate.productdetail.get', appKey, {
    product_ids: ids,
    target_currency: 'USD',
    target_language: 'EN',
    country: cfg.country || 'BR',
    fields: 'product_title,product_id,sale_price,original_price,currency_code,product_main_image_url,product_image_url_list,evaluate_rate,order_quantity,shop_name,shop_url,product_detail_url,sku_info_list,subject,category_name,description'
  });

  const signature = sign(params, appSecret, 'md5');
  params.sign = signature;

  try {
    const response = await axios.post(API_URL, null, { params });
    const body = response.data;

    const result = body?.aliexpress_affiliate_productdetail_get_response;
    const products = result?.result?.products?.product;

    if (!products || products.length === 0) {
      throw new Error(result?.result?.msg || 'No products found or API returned empty result');
    }

    const rawList = Array.isArray(products) ? products : [products];
    return rawList.map(p => normalizeProduct({
      product_id: p.product_id,
      title: p.product_title || p.subject,
      original_price: parseFloat(p.original_price || p.sale_price || 0),
      discount_price: parseFloat(p.sale_price || p.original_price || 0),
      currency: p.currency_code,
      image_urls: p.product_image_url_list?.string || [p.product_main_image_url].filter(Boolean),
      rating: parseFloat(p.evaluate_rate || 0),
      sold_count: parseInt(p.order_quantity || 0, 10),
      store_name: p.shop_name || p.shop_url,
      store_url: p.shop_url,
      sku_list: p.sku_info_list?.aeop_sku_info_dtos?.aeop_sku_info || [],
      url: p.product_detail_url,
      category_name: p.category_name,
      source: 'api'
    }));
  } catch (err) {
    if (err.response?.data) {
      throw new Error(`API Error: ${JSON.stringify(err.response.data)}`);
    }
    throw err;
  }
}

async function testConnection(cfg) {
  const { appKey, appSecret } = cfg.credentials;
  if (!appKey || !appSecret) {
    return { success: false, message: 'App Key and App Secret are required' };
  }

  try {
    const params = buildParams('aliexpress.affiliate.productdetail.get', appKey, {
      product_ids: '1005000000000000',
      fields: 'product_id'
    });
    params.sign = sign(params, appSecret, 'md5');

    const response = await axios.post(API_URL, null, { params, timeout: 15000 });
    const body = response.data;

    if (body?.error_response) {
      return { success: false, message: body.error_response.msg || 'API connection failed' };
    }

    return { success: true, message: 'API connection successful' };
  } catch (err) {
    const msg = err.response?.data?.error_response?.msg || err.message;
    return { success: false, message: `Connection failed: ${msg}` };
  }
}

module.exports = { getProductDetail, testConnection };
