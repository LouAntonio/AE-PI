const fs = require('fs');
const path = require('path');

const CONFIG_PATH = path.join(__dirname, 'config.json');

const DEFAULTS = {
	mode: 'playwright',
	credentials: {
		appKey: '',
		appSecret: '',
		token: '',
	},
	proxy: {
		enabled: false,
		url: '',
	},
	trackingId: '',
	kusumba: {
		storeId: '',
		usdToAoaRate: 850,
		marginPercent: 30,
		defaultStock: 10,
		categoryMap: {},
	},
};

function load() {
	try {
		if (fs.existsSync(CONFIG_PATH)) {
			const data = fs.readFileSync(CONFIG_PATH, 'utf-8');
			return { ...DEFAULTS, ...JSON.parse(data) };
		}
	} catch (err) {
		console.error('Erro ao carregar config:', err.message);
	}
	return { ...DEFAULTS };
}

function save(config) {
	const merged = { ...DEFAULTS, ...config };
	fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf-8');
	return merged;
}

function sanitize(config) {
	return {
		...config,
		credentials: {
			appKey: config.credentials?.appKey
				? config.credentials.appKey.slice(0, 6) + '****'
				: '',
			appSecret: config.credentials?.appSecret ? '****' : '',
			token: config.credentials?.token ? config.credentials.token.slice(0, 6) + '****' : '',
		},
	};
}

module.exports = { load, save, sanitize };
