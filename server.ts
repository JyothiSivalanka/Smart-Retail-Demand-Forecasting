import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database("retail_forecast.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS sales_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_name TEXT NOT NULL,
    sale_date TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    is_promotion BOOLEAN NOT NULL,
    season_event TEXT
  );

  CREATE TABLE IF NOT EXISTS forecast_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prediction_date TEXT DEFAULT CURRENT_TIMESTAMP,
    forecast_period TEXT NOT NULL,
    results_json TEXT NOT NULL
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/sales", (req, res) => {
    const sales = db.prepare("SELECT * FROM sales_data ORDER BY sale_date DESC").all();
    res.json(sales);
  });

  app.post("/api/sales", (req, res) => {
    const { product_name, sale_date, quantity, is_promotion, season_event } = req.body;
    const stmt = db.prepare(`
      INSERT INTO sales_data (product_name, sale_date, quantity, is_promotion, season_event)
      VALUES (?, ?, ?, ?, ?)
    `);
    const info = stmt.run(product_name, sale_date, quantity, is_promotion ? 1 : 0, season_event);
    res.json({ id: info.lastInsertRowid });
  });

  app.post("/api/sales/bulk", (req, res) => {
    const sales = req.body;
    const insert = db.prepare(`
      INSERT INTO sales_data (product_name, sale_date, quantity, is_promotion, season_event)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertMany = db.transaction((data) => {
      for (const item of data) {
        insert.run(item.product_name, item.sale_date, item.quantity, item.is_promotion ? 1 : 0, item.season_event);
      }
    });
    insertMany(sales);
    res.json({ success: true });
  });

  app.get("/api/forecasts", (req, res) => {
    const forecasts = db.prepare("SELECT * FROM forecast_history ORDER BY prediction_date DESC").all();
    res.json(forecasts.map(f => ({ ...f, results: JSON.parse(f.results_json) })));
  });

  app.post("/api/forecasts", (req, res) => {
    const { forecast_period, results } = req.body;
    const stmt = db.prepare(`
      INSERT INTO forecast_history (forecast_period, results_json)
      VALUES (?, ?)
    `);
    const info = stmt.run(forecast_period, JSON.stringify(results));
    res.json({ id: info.lastInsertRowid });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
