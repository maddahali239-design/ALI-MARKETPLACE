import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError } from '../http.js';

export const countryCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);

export function marketCurrencyRates(countries, usdToPkrRate) {
  const rates = new Map([['USD', 1]]);
  for (const country of countries) {
    const rate = Number(country.usdExchangeRate);
    if (Number.isFinite(rate) && rate > 0) rates.set(country.currencyCode, rate);
  }
  if (Number.isFinite(usdToPkrRate) && usdToPkrRate > 0) rates.set('PKR', usdToPkrRate / 100);
  return rates;
}

export function convertCurrencyCents(amountCents, sourceCurrency, targetCurrency, rates) {
  if (sourceCurrency === targetCurrency) return Math.round(amountCents);
  const sourceRate = rates.get(sourceCurrency);
  const targetRate = rates.get(targetCurrency);
  if (!Number.isFinite(sourceRate) || sourceRate <= 0 || !Number.isFinite(targetRate) || targetRate <= 0) {
    throw new AppError(400, `A valid exchange rate is required to convert ${sourceCurrency} to ${targetCurrency}`);
  }
  return Math.round(amountCents * targetRate / sourceRate);
}

export async function activeMarkets() {
  return prisma.marketCountry.findMany({
    where: { active: true, usdExchangeRate: { gt: 0 } },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { code: true, name: true, currencyCode: true, usdExchangeRate: true }
  });
}

export async function resolveMarketCountry(code) {
  const markets = await activeMarkets();
  if (!markets.length) throw new AppError(503, 'No shopping markets are currently available');
  const requestedCode = code ? countryCodeSchema.parse(code) : 'PK';
  const country = markets.find((market) => market.code === requestedCode);
  if (!country) {
    if (!code && markets[0]) return markets[0];
    throw new AppError(400, 'Choose a country that is currently available');
  }
  return country;
}
