const API_BASE = '/api';

const state = {
	config: null,
	products: [],
	importing: false,
	kusumbaProducts: [],
	kusumbaOverrides: {},
};

async function api(method, path, body) {
	const opts = {
		method,
		headers: { 'Content-Type': 'application/json' },
	};
	if (body) opts.body = JSON.stringify(body);
	const res = await fetch(`${API_BASE}${path}`, opts);
	const data = await res.json();
	if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
	return data;
}

function $(sel) {
	return document.querySelector(sel);
}
function $$(sel) {
	return document.querySelectorAll(sel);
}

function el(tag, attrs, ...children) {
	const e = document.createElement(tag);
	if (attrs) {
		for (const [k, v] of Object.entries(attrs)) {
			if (k === 'className') e.className = v;
			else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
			else if (k === 'dataset') Object.assign(e.dataset, v);
			else e.setAttribute(k, v);
		}
	}
	for (const c of children) {
		if (typeof c === 'string') e.appendChild(document.createTextNode(c));
		else if (c) e.appendChild(c);
	}
	return e;
}

function formatPrice(price, currency) {
	const num = parseFloat(price);
	if (isNaN(num)) return price || '—';
	const sym =
		currency === 'USD'
			? '$'
			: currency === 'EUR'
				? '€'
				: currency === 'BRL'
					? 'R$'
					: currency || '$';
	return `${sym}${num.toFixed(2)}`;
}

function parseCurrencySym(currency) {
	const map = { USD: '$', EUR: '€', BRL: 'R$', GBP: '£', JPY: '¥', CNY: '¥' };
	return map[currency] || '$';
}

function discountPct(original, current) {
	const o = parseFloat(original);
	const c = parseFloat(current);
	if (!o || !c || o <= c) return null;
	const pct = Math.round((1 - c / o) * 100);
	return `-${pct}%`;
}

function truncate(str, n) {
	if (!str) return '';
	return str.length > n ? str.slice(0, n) + '…' : str;
}

function escapeHTML(str) {
	const d = document.createElement('div');
	d.textContent = str;
	return d.innerHTML;
}

function toast(msg, type) {
	const t = el('div', { className: `toast ${type || ''}` }, msg);
	document.body.appendChild(t);
	setTimeout(() => {
		t.remove();
	}, 3500);
}

function parseImages(imgStr) {
	try {
		const parsed = JSON.parse(imgStr);
		return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
	} catch {
		return [];
	}
}

function parseSpecs(specStr) {
	try {
		const parsed = JSON.parse(specStr);
		return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
	} catch {
		return [];
	}
}

/* ====== PRODUCT CARD ====== */

function renderProductCard(product) {
	const images = parseImages(product.image_urls);
	const specs = parseSpecs(product.specifications);
	const imgSrc =
		images[0] ||
		'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="200" height="200" fill="%232a2a32"%3E%3Crect width="200" height="200"/%3E%3Ctext x="50%25" y="50%25" fill="%23555566" font-family="monospace" font-size="12" text-anchor="middle" dy=".3em"%3ESem imagem%3C/text%3E%3C/svg%3E';
	const pct = discountPct(product.original_price, product.discount_price);

	return el(
		'div',
		{ className: 'product-card', dataset: { id: product.id } },
		el(
			'div',
			{ className: 'product-card-inner' },
			el(
				'div',
				{ className: 'product-card-image' },
				el('img', { src: imgSrc, alt: product.title, loading: 'lazy' })
			),
			el(
				'div',
				{ className: 'product-card-body' },
				el(
					'div',
					{ className: 'product-card-title' },
					escapeHTML(product.title || 'Sem título')
				),
				el(
					'div',
					{ className: 'product-card-meta' },
					product.rating > 0
						? el(
								'span',
								{ className: 'product-card-rating' },
								`★ ${parseFloat(product.rating).toFixed(1)}`
							)
						: null,
					product.sold_count > 0
						? el(
								'span',
								{ className: 'product-card-sold' },
								`${parseInt(product.sold_count).toLocaleString()} vendidos`
							)
						: null,
					product.store_name
						? el(
								'span',
								{ className: 'product-card-store' },
								`🏪 ${escapeHTML(product.store_name)}`
							)
						: null
				),
				el(
					'div',
					{ className: 'product-card-pricing' },
					el(
						'span',
						{ className: 'product-card-price' },
						el('span', { className: 'currency' }, parseCurrencySym(product.currency)),
						parseFloat(product.discount_price).toFixed(2)
					),
					parseFloat(product.original_price) > parseFloat(product.discount_price)
						? el(
								'span',
								{ className: 'product-card-original' },
								formatPrice(product.original_price, product.currency)
							)
						: null,
					pct ? el('span', { className: 'product-card-discount' }, pct) : null
				),
				specs.length > 0
					? el(
							'div',
							{ className: 'product-card-specs' },
							...specs.map((s) => {
								const label = s.name || s.attrName || s.key || '';
								const val = s.value || s.attrValue || '';
								return el('span', { className: 'spec-tag' }, `${label}: ${val}`);
							})
						)
					: null,
				el(
					'div',
					{ className: 'product-card-actions' },
					el(
						'button',
						{
							className: 'btn-small',
							onClick: () => copyProductData(product),
						},
						'📋 Copiar'
					),
					el(
						'button',
						{
							className: 'btn-small danger',
							onClick: () => deleteProduct(product.id),
						},
						'🗑️ Remover'
					)
				)
			)
		)
	);
}

function renderProductError(input, errMsg) {
	return el(
		'div',
		{ className: 'product-card-error' },
		el('span', { className: 'error-icon' }, '⚠️'),
		el(
			'span',
			{ className: 'error-text' },
			`Erro ao importar "${escapeHTML(input)}": ${escapeHTML(errMsg)}`
		)
	);
}

/* ====== HISTORY ITEM ====== */

function renderHistoryItem(product) {
	const images = parseImages(product.image_urls);
	const imgSrc = images[0] || '';
	const price = formatPrice(product.discount_price, product.currency);

	return el(
		'div',
		{
			className: 'history-item',
			onClick: () => scrollToProduct(product.id),
		},
		imgSrc
			? el('img', {
					className: 'history-item-thumb',
					src: imgSrc,
					alt: product.title,
					loading: 'lazy',
				})
			: el('div', { className: 'history-item-thumb' }),
		el(
			'div',
			{ className: 'history-item-info' },
			el('div', { className: 'history-item-title' }, escapeHTML(truncate(product.title, 50))),
			el('div', { className: 'history-item-sub' }, product.store_name || product.product_id)
		),
		el('span', { className: 'history-item-price' }, price)
	);
}

/* ====== ACTIONS ====== */

async function importProduct() {
	const inputField = $('#productInput');
	const input = inputField.value.trim();
	if (!input) return;

	if (state.importing) return;
	state.importing = true;

	const importBtn = $('#importBtn');
	importBtn.disabled = true;
	importBtn.innerHTML = '⏳ A importar...';

	showStatus('🔍 A analisar identificador...');

	try {
		const result = await api('POST', '/import', { input });

		hideStatus();

		const container = $('#productCards');
		const emptyState = $('#emptyState');
		if (emptyState) emptyState.style.display = 'none';
		container.style.display = 'flex';

		for (const product of result.products) {
			const card = renderProductCard(product);
			container.prepend(card);
			await new Promise((r) => setTimeout(r, 100));
		}

		toast(`✅ ${result.products.length} produto(s) importado(s)`, 'success');
		inputField.value = '';
		await loadHistory();
	} catch (err) {
		hideStatus();
		const container = $('#productCards');
		container.style.display = 'flex';
		container.prepend(renderProductError(input, err.message));
		toast(`❌ ${err.message}`, 'error');
	} finally {
		state.importing = false;
		importBtn.disabled = false;
		importBtn.innerHTML = '<span class="btn-icon">🔍</span> Importar Produto';
	}
}

/* ====== STATUS BAR ====== */

function showStatus(text) {
	const bar = $('#statusBar');
	const textEl = $('#statusText');
	bar.style.display = 'block';
	textEl.textContent = text;
}

function hideStatus() {
	const bar = $('#statusBar');
	bar.style.display = 'none';
}

/* ====== HISTORY ====== */

async function loadHistory() {
	try {
		const { products, stats } = await api('GET', '/products');
		state.products = products;

		updateStats(stats);

		const grid = $('#historyGrid');
		grid.innerHTML = '';

		if (products.length === 0) {
			grid.innerHTML = '<div class="history-empty">Nenhum produto importado ainda.</div>';
			return;
		}

		for (const p of products) {
			grid.appendChild(renderHistoryItem(p));
		}
	} catch (err) {
		console.error('Failed to load history:', err);
	}
}

function updateStats(stats) {
	if (!stats) return;
	$('#statTotal').textContent = `${stats.total} produto${stats.total !== 1 ? 's' : ''}`;
	$('#statStores').textContent = `${stats.stores} loja${stats.stores !== 1 ? 's' : ''}`;
	$('#statRating').textContent = `★ ${parseFloat(stats.avg_rating).toFixed(1)}`;
}

function scrollToProduct(id) {
	const card = document.querySelector(`[data-id="${id}"]`);
	if (card) {
		card.scrollIntoView({ behavior: 'smooth', block: 'center' });
		card.style.borderColor = '#f59e0b';
		setTimeout(() => {
			card.style.borderColor = '';
		}, 2000);
	}
}

async function deleteProduct(id) {
	try {
		await api('DELETE', `/products/${id}`);
		const card = document.querySelector(`[data-id="${id}"]`);
		if (card) {
			card.style.opacity = '0';
			card.style.transform = 'translateX(20px)';
			setTimeout(() => {
				card.remove();
				const container = $('#productCards');
				if (container && container.children.length === 0) {
					container.style.display = 'none';
					const emptyState = $('#emptyState');
					if (emptyState) emptyState.style.display = 'block';
				}
			}, 300);
		}
		toast('🗑️ Produto removido', 'success');
		await loadHistory();
	} catch (err) {
		toast(`❌ ${err.message}`, 'error');
	}
}

function copyProductData(product) {
	const data = {
		id: product.product_id,
		title: product.title,
		price: product.discount_price,
		original_price: product.original_price,
		currency: product.currency,
		rating: product.rating,
		sold: product.sold_count,
		store: product.store_name,
		url: product.url,
	};
	navigator.clipboard
		.writeText(JSON.stringify(data, null, 2))
		.then(() => {
			toast('📋 Dados copiados', 'success');
		})
		.catch(() => {
			toast('❌ Erro ao copiar', 'error');
		});
}

/* ====== CONFIG ====== */

async function loadConfig() {
	try {
		state.config = await api('GET', '/config');
		applyConfigToUI(state.config);
	} catch (err) {
		console.error('Failed to load config:', err);
	}
}

function applyConfigToUI(cfg) {
	const mode = cfg.mode || 'playwright';

	const modeRadios = $$('input[name="mode"]');
	for (const r of modeRadios) {
		r.checked = r.value === mode;
	}

	if (cfg.credentials) {
		$('#apiAppKey').value =
			cfg.credentials.appKey && !cfg.credentials.appKey.includes('****')
				? cfg.credentials.appKey
				: '';
		$('#apiToken').value =
			cfg.credentials.token && !cfg.credentials.token.includes('****')
				? cfg.credentials.token
				: '';
	}

	if (cfg.proxy) {
		$('#proxyEnabled').checked = cfg.proxy.enabled || false;
		$('#proxyUrl').value = cfg.proxy.url || '';
		$('#proxyUrl').disabled = !cfg.proxy.enabled;
	}

	const k = cfg.kusumba || {};
	$('#kusumbaStoreId').value = k.storeId || '';
	$('#usdToAoaRate').value = k.usdToAoaRate || 850;
	$('#marginPercent').value = k.marginPercent || 30;
	$('#defaultStock').value = k.defaultStock || 10;

	updateModeBadge(mode);
	toggleModeFields(mode);
}

function updateModeBadge(mode) {
	const badge = $('#modeBadge');
	const dot = badge.querySelector('.mode-dot');
	const label = badge.querySelector('.mode-label');
	dot.className = `mode-dot ${mode === 'api' ? 'api' : ''}`;
	label.textContent = mode === 'api' ? 'API Oficial' : 'Playwright';
}

function toggleModeFields(mode) {
	const apiGroup = $('#apiCredentialsGroup');
	const proxyGroup = $('#proxyGroup');
	if (mode === 'api') {
		apiGroup.style.display = 'flex';
		proxyGroup.style.display = 'none';
	} else {
		apiGroup.style.display = 'none';
		proxyGroup.style.display = 'flex';
	}
}

async function saveConfig() {
	const mode = document.querySelector('input[name="mode"]:checked')?.value || 'playwright';
	const cfg = {
		mode,
		credentials: {
			appKey: $('#apiAppKey').value.trim(),
			appSecret: $('#apiAppSecret').value.trim(),
			token: $('#apiToken').value.trim(),
		},
		proxy: {
			enabled: $('#proxyEnabled').checked,
			url: $('#proxyUrl').value.trim(),
		},
		kusumba: {
			storeId: $('#kusumbaStoreId').value.trim(),
			usdToAoaRate: parseFloat($('#usdToAoaRate').value) || 850,
			marginPercent: parseFloat($('#marginPercent').value) || 30,
			defaultStock: parseInt($('#defaultStock').value, 10) || 10,
		},
	};

	try {
		state.config = await api('PUT', '/config', cfg);
		applyConfigToUI(state.config);
		closeModal('settingsModal');
		toast('⚙️ Configurações salvas', 'success');
	} catch (err) {
		toast(`❌ ${err.message}`, 'error');
	}
}

async function testApiConnection() {
	const testResult = $('#apiTestResult');
	testResult.className = 'test-result loading';
	testResult.textContent = '⏳ A testar conexão...';
	testResult.style.display = 'block';

	const cfg = {
		credentials: {
			appKey: $('#apiAppKey').value.trim(),
			appSecret: $('#apiAppSecret').value.trim(),
			token: $('#apiToken').value.trim(),
		},
	};

	try {
		const result = await api('POST', '/config/test', cfg);
		testResult.className = `test-result ${result.success ? 'success' : 'error'}`;
		testResult.textContent = result.success ? '✅ ' + result.message : '❌ ' + result.message;
	} catch (err) {
		testResult.className = 'test-result error';
		testResult.textContent = `❌ ${err.message}`;
	}
}

/* ====== EXPORT ====== */

async function exportData() {
	try {
		const res = await fetch(`${API_BASE}/export?format=json`);
		const data = await res.json();
		const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `aei-export-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
		toast('📥 Exportado com sucesso', 'success');
	} catch (err) {
		toast(`❌ ${err.message}`, 'error');
	}
}

/* ====== KUSUMBA MODE ====== */

function roundKPrice(val) {
	return Math.round(val / 100) * 100;
}

function calcPrice(usd, rate, margin) {
	return roundKPrice(usd * rate * (1 + margin / 100));
}

async function openKusumbaMode() {
	$('#kusumbaMode').classList.add('open');
	$('#kusumbaBody').innerHTML = '<div class="kusumba-loading">A carregar produtos...</div>';

	const k = state.config?.kusumba || {};
	$('#kRate').value = k.usdToAoaRate || 850;
	$('#kMargin').value = k.marginPercent || 30;
	$('#kStock').value = k.defaultStock || 10;
	$('#kStoreId').value = k.storeId || '';

	state.kusumbaOverrides = {};

	try {
		const res = await fetch(`${API_BASE}/export/kusumba`);
		const json = await res.json();
		if (!json.success) throw new Error(json.error);

		state.kusumbaProducts = json.data.products;
		renderKusumbaProducts();
	} catch (err) {
		$('#kusumbaBody').innerHTML =
			`<div class="kusumba-error">❌ ${escapeHTML(err.message)}</div>`;
		toast('❌ Erro ao carregar produtos', 'error');
	}
}

function closeKusumbaMode() {
	$('#kusumbaMode').classList.remove('open');
}

function renderKusumbaProducts() {
	const products = state.kusumbaProducts;
	const body = $('#kusumbaBody');

	if (!products || products.length === 0) {
		body.innerHTML =
			'<div class="kusumba-empty">Nenhum produto importado. Importe produtos primeiro.</div>';
		$('#kusumbaCount').textContent = '0 produtos';
		return;
	}

	$('#kusumbaSubtitle').textContent =
		`${products.length} produto(s) — clique nos campos para editar`;

	let html =
		'<div class="kusumba-table-header">' +
		'<span class="kcol-img"></span>' +
		'<span class="kcol-name">Nome</span>' +
		'<span class="kcol-usd">USD</span>' +
		'<span class="kcol-calc">Calculado</span>' +
		'<span class="kcol-price">Preço Final (Kz)</span>' +
		'<span class="kcol-promo">Promocional (Kz)</span>' +
		'<span class="kcol-stock">Stock</span>' +
		'<span class="kcol-cat">Categoria</span>' +
		'<span class="kcol-actions"></span>' +
		'</div>';

	html += '<div class="kusumba-table-body">';

	for (const p of products) {
		const preview = p._preview || {};
		const pid = preview.product_id || '';
		const imgSrc = preview.image_urls?.[0] || '';
		const catName = preview.category_name || p.categoryIds?.[0]?.slice(0, 8) || '—';

		html += `<div class="kusumba-row" data-pid="${escapeHTML(pid)}">
			<span class="kcol-img">${imgSrc ? `<img src="${escapeHTML(imgSrc)}" alt="" />` : '<div class="kimg-placeholder"></div>'}</span>
			<span class="kcol-name">
				<input type="text" class="kinput-name" value="${escapeHTML(p.name)}" data-field="name" />
			</span>
			<span class="kcol-usd"><span class="kprice-usd">${preview.original_price_usd?.toFixed(2) || '0.00'}</span></span>
			<span class="kcol-calc"><span class="kprice-calc">${(preview.calculated_price || 0).toLocaleString()}</span></span>
			<span class="kcol-price"><input type="number" class="kinput-price" value="${p.price}" data-field="price" step="100" min="0" /></span>
			<span class="kcol-promo"><input type="number" class="kinput-promo" value="${p.promotionalPrice !== null && p.promotionalPrice !== undefined ? p.promotionalPrice : ''}" data-field="promotionalPrice" step="100" min="0" placeholder="—" /></span>
			<span class="kcol-stock"><input type="number" class="kinput-stock" value="${p.stock}" data-field="stock" step="1" min="0" /></span>
			<span class="kcol-cat"><span class="kcat-name">${escapeHTML(catName)}</span></span>
			<span class="kcol-actions"><button class="kbtn-reset" title="Restaurar valor calculado">↺</button></span>
		</div>`;
	}

	html += '</div>';
	body.innerHTML = html;

	$('#kusumbaCount').textContent = `${products.length} produto(s)`;

	// Bind input events
	body.querySelectorAll('.kusumba-row').forEach((row) => {
		const pid = row.dataset.pid;
		const inputs = row.querySelectorAll('input');
		for (const inp of inputs) {
			inp.addEventListener('change', () => trackOverride(pid, row));
			inp.addEventListener('input', () => trackOverride(pid, row));
		}
		const resetBtn = row.querySelector('.kbtn-reset');
		if (resetBtn) {
			resetBtn.addEventListener('click', () => resetRowToCalculated(pid, row));
		}
	});
}

function getOverrideForRow(pid, row) {
	const o = {};
	const nameInput = row.querySelector('.kinput-name');
	const priceInput = row.querySelector('.kinput-price');
	const promoInput = row.querySelector('.kinput-promo');
	const stockInput = row.querySelector('.kinput-stock');

	const newName = nameInput?.value?.trim();
	if (newName) o.name = newName;

	const newPrice = parseFloat(priceInput?.value);
	if (!isNaN(newPrice) && newPrice >= 0) o.price = newPrice;

	const newPromo = promoInput?.value;
	if (newPromo !== undefined && newPromo !== null && newPromo !== '') {
		const np = parseFloat(newPromo);
		if (!isNaN(np) && np >= 0) o.promotionalPrice = np;
		else o.promotionalPrice = null;
	} else {
		o.promotionalPrice = null;
	}

	const newStock = parseInt(stockInput?.value, 10);
	if (!isNaN(newStock) && newStock >= 0) o.stock = newStock;

	return o;
}

function trackOverride(pid, row) {
	if (!pid) return;
	const o = getOverrideForRow(pid, row);

	const original = state.kusumbaProducts.find((p) => p._preview?.product_id === pid);
	if (!original) return;

	const defaults = {
		name: original.name,
		price: original.price,
		promotionalPrice: original.promotionalPrice,
		stock: original.stock,
	};

	const hasChanges = Object.keys(o).some((k) => String(o[k]) !== String(defaults[k]));
	if (hasChanges) {
		state.kusumbaOverrides[pid] = { ...state.kusumbaOverrides[pid], ...o };
	} else {
		delete state.kusumbaOverrides[pid];
	}

	row.classList.toggle('modified', hasChanges);
}

function resetRowToCalculated(pid, row) {
	if (!pid) return;
	const original = state.kusumbaProducts.find((p) => p._preview?.product_id === pid);
	if (!original) return;
	const preview = original._preview || {};

	row.querySelector('.kinput-price').value = preview.calculated_price || 0;
	row.querySelector('.kinput-promo').value =
		preview.calculated_promotional_price !== null &&
		preview.calculated_promotional_price !== undefined
			? preview.calculated_promotional_price
			: '';
	row.querySelector('.kinput-stock').value = parseInt($('#kStock').value) || 10;

	delete state.kusumbaOverrides[pid];
	row.classList.remove('modified');
}

function recalculateAll() {
	const rate = parseFloat($('#kRate').value) || 850;
	const margin = parseFloat($('#kMargin').value) || 30;
	const stock = parseInt($('#kStock').value) || 10;
	const storeId = $('#kStoreId').value.trim();

	$('#kusumbaSubtitle').textContent =
		`Taxa: 1 USD = ${rate} AOA | Margem: ${margin}% | Stock: ${stock}`;

	const body = $('#kusumbaBody');
	const rows = body.querySelectorAll('.kusumba-row');

	for (const row of rows) {
		const pid = row.dataset.pid;
		const original = state.kusumbaProducts.find((p) => p._preview?.product_id === pid);
		if (!original) continue;
		const preview = original._preview || {};
		const usd = preview.original_price_usd || 0;

		const newCalc = calcPrice(usd, rate, margin);
		const newPromo = preview.discount_price_usd
			? calcPrice(preview.discount_price_usd, rate, margin)
			: null;

		row.querySelector('.kprice-calc').textContent = newCalc.toLocaleString();
		row.querySelector('.kcol-stock input').value = stock;

		// Only update price input if it hasn't been manually overridden
		if (!state.kusumbaOverrides[pid] || state.kusumbaOverrides[pid].price === undefined) {
			row.querySelector('.kinput-price').value = newCalc;
		}
		if (
			!state.kusumbaOverrides[pid] ||
			state.kusumbaOverrides[pid].promotionalPrice === undefined
		) {
			row.querySelector('.kinput-promo').value = newPromo !== null ? newPromo : '';
		}
	}

	// Re-sync overrides after recalc
	for (const row of rows) {
		const pid = row.dataset.pid;
		if (pid && state.kusumbaOverrides[pid]) {
			const o = state.kusumbaOverrides[pid];
			if (o.price !== undefined) row.querySelector('.kinput-price').value = o.price;
			if (o.promotionalPrice !== undefined)
				row.querySelector('.kinput-promo').value =
					o.promotionalPrice !== null ? o.promotionalPrice : '';
		}
	}
}

async function exportKusumbaFinal() {
	const rate = parseFloat($('#kRate').value) || 850;
	const margin = parseFloat($('#kMargin').value) || 30;
	const stock = parseInt($('#kStock').value) || 10;
	const storeId = $('#kStoreId').value.trim();

	// Collect overrides from all visible rows
	const body = $('#kusumbaBody');
	const rows = body.querySelectorAll('.kusumba-row');
	for (const row of rows) {
		const pid = row.dataset.pid;
		if (pid) trackOverride(pid, row);
	}

	const config = {
		usdToAoaRate: rate,
		marginPercent: margin,
		defaultStock: stock,
	};
	if (storeId) config.storeId = storeId;

	try {
		const json = await api('POST', '/export/kusumba', {
			config,
			overrides: state.kusumbaOverrides,
		});

		if (!json.success) throw new Error(json.error || 'Erro ao exportar');

		const blob = new Blob([JSON.stringify(json.data, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `kusumba-export-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
		toast(`📥 ${json.data.count} produto(s) exportados para Kusumba`, 'success');
	} catch (err) {
		toast(`❌ ${err.message}`, 'error');
	}
}

/* ====== MODAL ====== */

function openModal(id) {
	const overlay = document.getElementById(id);
	overlay.classList.add('open');
}

function closeModal(id) {
	const overlay = document.getElementById(id);
	overlay.classList.remove('open');
}

/* ====== KEYBOARD ====== */

function setupKeyboard() {
	$('#productInput').addEventListener('keydown', (e) => {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			importProduct();
		}
	});

	document.addEventListener('keydown', (e) => {
		if (e.key === 'Escape') {
			const openModal = document.querySelector('.modal-overlay.open');
			if (openModal) openModal.classList.remove('open');
			const kMode = $('#kusumbaMode');
			if (kMode.classList.contains('open')) kMode.classList.remove('open');
		}
		if (e.key === 'Enter' && e.ctrlKey) {
			importProduct();
		}
	});
}

/* ====== EVENTS ====== */

function initEvents() {
	$('#importBtn').addEventListener('click', importProduct);
	$('#settingsBtn').addEventListener('click', () => {
		loadConfig().then(() => openModal('settingsModal'));
	});
	$('#closeSettings').addEventListener('click', () => closeModal('settingsModal'));
	$('#settingsModal').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) closeModal('settingsModal');
	});
	$('#saveConfig').addEventListener('click', saveConfig);
	$('#testApiBtn').addEventListener('click', testApiConnection);
	$('#exportBtn').addEventListener('click', exportData);
	$('#exportKusumbaBtn').addEventListener('click', () => {
		loadConfig().then(() => openKusumbaMode());
	});

	$('#modeBadge').addEventListener('click', () => {
		loadConfig().then(() => openModal('settingsModal'));
	});

	$('#proxyEnabled').addEventListener('change', () => {
		$('#proxyUrl').disabled = !$('#proxyEnabled').checked;
	});

	$$('input[name="mode"]').forEach((r) => {
		r.addEventListener('change', () => {
			toggleModeFields(r.value);
		});
	});

	// Kusumba mode events
	$('#kusumbaClose').addEventListener('click', closeKusumbaMode);
	$('#kusumbaMode').addEventListener('click', (e) => {
		if (e.target === e.currentTarget) closeKusumbaMode();
	});
	$('#kRecalc').addEventListener('click', recalculateAll);
	$('#kusumbaExportBtn').addEventListener('click', exportKusumbaFinal);
}

/* ====== INIT ====== */

async function init() {
	initEvents();
	setupKeyboard();
	await loadConfig();
	await loadHistory();
}

document.addEventListener('DOMContentLoaded', init);
