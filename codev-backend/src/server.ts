
import express from "express";
import cors from "cors";
import { pool } from "./config/db";
import authRoutes from "./routes/authRoutes";

const app = express();

// Middleware
app.use(cors({
    origin: "http://localhost:5173"
}));

app.use(express.json());

// Authentication routes
app.use("/api/auth", authRoutes);

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
    try {
        await pool.query("SELECT 1");
        console.log("PostgreSQL connection successful!");

        app.listen(PORT, () => {
            console.log(`CoDev backend running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Database connection failed:", error);
        process.exit(1);
    }
}

startServer();
