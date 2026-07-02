const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const db = require('./db');
const scraper = require('./scraper');
const apiScraper = require('./scrapers/apiScraper');
const { transformToKusumba } = require('./transformKusumba');

const app = express();
const PORT = process.env.PORT || 3113;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

db.init()
	.then(() => {
		app.listen(PORT, () => {
			console.log(`⚡ AEI server running at http://localhost:${PORT}`);
		});
	})
	.catch((err) => {
		console.error('Failed to initialize database:', err);
		process.exit(1);
	});

app.post('/api/import', async (req, res) => {
	try {
		const { input } = req.body;
		if (!input) {
			return res.status(400).json({ error: 'Input is required' });
		}

		const result = await scraper.importProduct(input);
		res.json(result);
	} catch (err) {
		res.status(422).json({ error: err.message });
	}
});

app.get('/api/products', (req, res) => {
	const products = db.getAllProducts();
	const stats = db.getStats();
	res.json({ products, stats });
});

app.get('/api/products/:id', (req, res) => {
	const product = db.getProductById(req.params.id);
	if (!product) {
		return res.status(404).json({ error: 'Product not found' });
	}
	res.json(product);
});

app.delete('/api/products/:id', (req, res) => {
	const result = db.deleteProduct(req.params.id);
	res.json({ deleted: result.changes > 0 });
});

app.get('/api/config', (req, res) => {
	const cfg = config.load();
	res.json(config.sanitize(cfg));
});

app.put('/api/config', (req, res) => {
	const cfg = config.save(req.body);
	res.json(config.sanitize(cfg));
});

app.post('/api/config/test', async (req, res) => {
	const result = await apiScraper.testConnection(req.body);
	res.json(result);
});

app.get('/api/export', (req, res) => {
	const products = db.getAllProducts();
	const format = req.query.format || 'json';

	if (format === 'csv') {
		const headers = [
			'product_id',
			'title',
			'discount_price',
			'original_price',
			'currency',
			'rating',
			'sold_count',
			'store_name',
			'imported_at',
		];
		const csvRows = [headers.join(',')];
		for (const p of products) {
			csvRows.push(
				headers
					.map((h) => {
						const val = p[h] || '';
						return `"${String(val).replace(/"/g, '""')}"`;
					})
					.join(',')
			);
		}
		res.setHeader('Content-Type', 'text/csv');
		res.setHeader('Content-Disposition', 'attachment; filename=aei-export.csv');
		return res.send(csvRows.join('\n'));
	}

	res.json(products);
});

app.get('/api/export/kusumba', (req, res) => {
	try {
		const products = db.getAllProducts();
		const cfg = config.load();
		const kConfig = cfg.kusumba || {};
		const format = req.query.format || 'json';

		const transformed = products
			.filter((p) => p.title)
			.map((p) => transformToKusumba(p, kConfig));

		if (format === 'csv') {
			const headers = [
				'name',
				'price',
				'promotionalPrice',
				'stock',
				'image',
				'categoryIds',
				'description',
			];
			const csvRows = [headers.join(',')];
			for (const p of transformed) {
				csvRows.push(
					headers
						.map((h) => {
							const val = p[h];
							const str =
								val === null || val === undefined
									? ''
									: Array.isArray(val)
										? val.join(';')
										: typeof val === 'object'
											? JSON.stringify(val)
											: String(val);
							return `"${str.replace(/"/g, '""')}"`;
						})
						.join(',')
				);
			}
			res.setHeader('Content-Type', 'text/csv');
			res.setHeader(
				'Content-Disposition',
				'attachment; filename=kusumba-export.csv'
			);
			return res.send(csvRows.join('\n'));
		}

		res.json({
			success: true,
			data: {
				products: transformed,
				count: transformed.length,
				config: {
					usdToAoaRate: kConfig.usdToAoaRate,
					marginPercent: kConfig.marginPercent,
					defaultStock: kConfig.defaultStock,
				},
			},
		});
	} catch (err) {
		res.status(500).json({ success: false, error: err.message });
	}
});

app.get('*', (req, res) => {
	res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
