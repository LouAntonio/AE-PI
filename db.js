const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'aei.db');
let db;

async function init() {
	const SQL = await initSqlJs();
	if (fs.existsSync(DB_PATH)) {
		db = new SQL.Database(fs.readFileSync(DB_PATH));
	} else {
		db = new SQL.Database();
	}

	db.run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT NOT NULL UNIQUE,
    title TEXT,
    original_price REAL,
    discount_price REAL,
    currency TEXT DEFAULT 'USD',
    image_urls TEXT,
    rating REAL,
    sold_count INTEGER,
    store_name TEXT,
    store_url TEXT,
    specifications TEXT,
    sku_list TEXT,
    description_excerpt TEXT,
    category_name TEXT,
    url TEXT,
    source TEXT DEFAULT 'playwright',
    imported_at TEXT DEFAULT (datetime('now'))
  )`);
	save();
}

function save() {
	fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function all(sql, params = []) {
	const stmt = db.prepare(sql);
	if (params.length) stmt.bind(params);
	const rows = [];
	while (stmt.step()) rows.push(stmt.getAsObject());
	stmt.free();
	return rows;
}

function get(sql, params = []) {
	return all(sql, params)[0] || null;
}

function exec(sql, params = []) {
	db.run(sql, params);
	save();
}

function insertProduct(data) {
	exec(
		`INSERT OR REPLACE INTO products
    (product_id, title, original_price, discount_price, currency,
     image_urls, rating, sold_count, store_name, store_url,
     specifications, sku_list, description_excerpt, category_name, url, source, imported_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, datetime('now'))`,
		[
			data.product_id,
			data.title,
			data.original_price,
			data.discount_price,
			data.currency,
			data.image_urls,
			data.rating,
			data.sold_count,
			data.store_name,
			data.store_url,
			data.specifications,
			data.sku_list,
			data.description_excerpt,
			data.category_name,
			data.url,
			data.source,
		]
	);
	return getProductByProductId(data.product_id);
}

function getProductByProductId(productId) {
	return get('SELECT * FROM products WHERE product_id = ?', [productId]);
}

function getAllProducts() {
	return all('SELECT * FROM products ORDER BY imported_at DESC');
}

function getProductById(id) {
	return get('SELECT * FROM products WHERE id = ?', [id]);
}

function deleteProduct(id) {
	exec('DELETE FROM products WHERE id = ?', [id]);
	return { changes: 1 };
}

function getStats() {
	const r = get(`SELECT COUNT(*) as total, COALESCE(SUM(sold_count),0) as total_sold,
    COALESCE(AVG(rating),0) as avg_rating, COUNT(DISTINCT store_name) as stores FROM products`);
	return r || { total: 0, total_sold: 0, avg_rating: 0, stores: 0 };
}

module.exports = {
	init,
	insertProduct,
	getProductByProductId,
	getAllProducts,
	getProductById,
	deleteProduct,
	getStats,
};
