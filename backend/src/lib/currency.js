export function convertPriceCents(amountCents, sourceCurrency, targetCurrency, usdToPkrRate) {
  if (sourceCurrency === targetCurrency) return amountCents;
  const pkrPerUsd = usdToPkrRate / 100;
  if (!Number.isFinite(pkrPerUsd) || pkrPerUsd <= 0) {
    throw new Error('The USD to PKR exchange rate must be greater than zero');
  }
  return sourceCurrency === 'USD'
    ? Math.round(amountCents * pkrPerUsd)
    : Math.round(amountCents / pkrPerUsd);
}
