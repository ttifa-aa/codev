
import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";

// Extend Express Request to store authenticated user information
declare global {
    namespace Express {
        interface Request {
            user?: {
                userId: number | string;
                email: string;
            };
        }
    }
}

// JWT Authentication Middleware
export const authenticateToken = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        // Get token from Authorization header
        const authHeader = req.headers.authorization;

        const token = authHeader && authHeader.split(" ")[1];

        // Check whether token exists
        if (!token) {
            return res.status(401).json({
                message: "Access denied. No token provided."
            });
        }

        // Verify JWT token
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET as string
        );

        // Check decoded token data
        if (
            typeof decoded === "string" ||
            !("userId" in decoded) ||
            !("email" in decoded)
        ) {
            return res.status(403).json({
                message: "Invalid token."
            });
        }

        // Attach user information to request
        req.user = {
            userId: decoded.userId as number | string,
            email: decoded.email as string
        };

        // Allow request to continue
        next();

    } catch (error) {
        return res.status(403).json({
            message: "Invalid or expired token."
        });
    }
};
