import dotenv from 'dotenv';

dotenv.config();

const segredoJwt = process.env.JWT_SECRET?.trim();

if (!segredoJwt) {
  throw new Error('JWT_SECRET não configurado no ambiente (.env).');
}

export function obterSegredoJwt() {
  return segredoJwt;
}