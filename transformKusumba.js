const DEFAULT_CATEGORY_MAP = {
	Eletrônicos: '709d05c7-63df-4fab-8c96-5331aa793e22',
	Eletrónicos: '709d05c7-63df-4fab-8c96-5331aa793e22',
	Electronics: '709d05c7-63df-4fab-8c96-5331aa793e22',
	Moda: '57652056-498f-401c-a9fa-95ecfe7a6078',
	Fashion: '57652056-498f-401c-a9fa-95ecfe7a6078',
	Roupas: '88fee3dd-9f97-4989-8be4-04a067bb1f71',
	Clothes: '88fee3dd-9f97-4989-8be4-04a067bb1f71',
	'Acessórios': '61335788-3c2e-47fa-b69b-a8eacb6dc7cc',
	Accessories: '61335788-3c2e-47fa-b69b-a8eacb6dc7cc',
	Bijuterias: 'a2e075a1-4022-4fab-b586-006fd6a0fec1',
	Bijuteria: 'a2e075a1-4022-4fab-b586-006fd6a0fec1',
};

const DEFAULT_ID = '019e6443-fb95-7b3d-a044-497842e2e3ae';

function parseImages(imageUrlsRaw) {
	try {
		const parsed = JSON.parse(imageUrlsRaw);
		return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
	} catch {
		return [];
	}
}

function parseSpecs(specsRaw) {
	try {
		const parsed = JSON.parse(specsRaw);
		if (Array.isArray(parsed)) {
			const obj = {};
			for (const s of parsed) {
				const key = s.name || s.attrName || s.key || '';
				const val = s.value || s.attrValue || '';
				if (key) obj[key] = val;
			}
			return Object.keys(obj).length > 0 ? obj : null;
		}
		if (typeof parsed === 'object' && parsed !== null) return parsed;
		return null;
	} catch {
		return null;
	}
}

function roundToNearest100(val) {
	return Math.round(val / 100) * 100;
}

function resolveCategoryId(categoryName, categoryMap) {
	if (!categoryName) return [DEFAULT_ID];
	const name = categoryName.trim();
	const map = { ...DEFAULT_CATEGORY_MAP, ...categoryMap };
	for (const [key, uuid] of Object.entries(map)) {
		if (key === 'default') continue;
		if (name.toLowerCase().includes(key.toLowerCase())) return [uuid];
	}
	return [categoryMap?.default || DEFAULT_ID];
}

function transformToKusumba(product, config = {}) {
	const {
		usdToAoaRate = 850,
		marginPercent = 30,
		defaultStock = 10,
		categoryMap = {},
		storeId = null,
	} = config;

	const images = parseImages(product.image_urls);
	const specs = parseSpecs(product.specifications);
	const originalPrice = parseFloat(product.original_price) || 0;
	const discountPrice = parseFloat(product.discount_price) || 0;

	const priceAOA = roundToNearest100(
		originalPrice * usdToAoaRate * (1 + marginPercent / 100)
	);

	const hasPromotion =
		discountPrice > 0 && discountPrice < originalPrice;
	const promotionalPriceAOA = hasPromotion
		? roundToNearest100(
				discountPrice * usdToAoaRate * (1 + marginPercent / 100)
			)
		: null;

	const characteristics = {
		...specs,
		aliexpress_id: product.product_id || '',
		aliexpress_url: product.url || '',
		aliexpress_store: product.store_name || '',
		sold_on_aliexpress: parseInt(product.sold_count, 10) || 0,
		rating_on_aliexpress: parseFloat(product.rating) || 0,
	};

	const categoryIds = resolveCategoryId(product.category_name, categoryMap);

	const result = {
		name: product.title || 'Sem título',
		description: product.description_excerpt
			? product.description_excerpt.replace(/<[^>]*>/g, '').trim().slice(0, 2000)
			: null,
		price: priceAOA,
		promotionalPrice: promotionalPriceAOA,
		promotionalEndDate: null,
		stock: defaultStock,
		image: images[0] || null,
		gallery: images,
		characteristics,
		rating: parseFloat(product.rating) || 0,
		categoryIds,
	};

	if (storeId) {
		result.storeId = storeId;
	}

	return result;
}

module.exports = { transformToKusumba, DEFAULT_CATEGORY_MAP };
