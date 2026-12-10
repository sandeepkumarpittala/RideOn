
import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';

export const generateToken = (userId: string): string => {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 64) {
    throw new Error('JWT_SECRET is missing or too short');
  }

  const expiresIn = (
    process.env.JWT_EXPIRES_IN || '7d'
  ) as SignOptions['expiresIn'];

  return jwt.sign(
    { userId },
    secret,
    {
      expiresIn,
      algorithm: 'HS256',
    }
  );
};
