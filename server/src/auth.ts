import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { HttpError } from "./util.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function createAuth(secret: string) {
  function signToken(userId: string) {
    return jwt.sign({ sub: userId }, secret, { expiresIn: "60d" });
  }

  function requireAuth(req: Request, _res: Response, next: NextFunction) {
    const header = req.header("authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token) return next(new HttpError(401, "Sign in to continue."));
    try {
      const payload = jwt.verify(token, secret) as jwt.JwtPayload;
      if (!payload.sub) throw new Error("no subject");
      req.userId = payload.sub;
      next();
    } catch {
      next(new HttpError(401, "Your session expired. Sign in again."));
    }
  }

  return { signToken, requireAuth };
}

export function uid(req: Request): string {
  if (!req.userId) throw new HttpError(401, "Sign in to continue.");
  return req.userId;
}
