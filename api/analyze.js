function scoreCompany(profile, ratios, metrics, income, balance, cashflow) {
  let scores = {
    understanding: 3,
    quality: 3,
    financialStrength: 3,
    valuation: 3,
    marginOfSafety: 3,
    portfolioFit: 3
  };

  const pe = ratios?.priceEarningsRatio;
  const pb = ratios?.priceToBookRatio;
  const debtToEquity = ratios?.debtEquityRatio;
  const roe = ratios?.returnOnEquity;
  const currentRatio = ratios?.currentRatio;
  const netIncome = income?.netIncome;
  const revenue = income?.revenue;
  const freeCashFlow = cashflow?.freeCashFlow;

  // Quality
  if (roe && roe > 0.15) scores.quality += 1;
  if (netIncome && netIncome > 0) scores.quality += 1;
  if (freeCashFlow && freeCashFlow > 0) scores.quality += 1;

  // Financial strength
  if (debtToEquity && debtToEquity < 1) scores.financialStrength += 1;
  if (currentRatio && currentRatio > 1.2) scores.financialStrength += 1;
  if (freeCashFlow && freeCashFlow > 0) scores.financialStrength += 1;

  // Valuation
  if (pe && pe > 0 && pe < 25) scores.valuation += 1;
  if (pb && pb > 0 && pb < 5) scores.valuation += 1;
  if (pe && pe > 40) scores.valuation -= 1;

  // Margin of safety estimate
  if (pe && pe < 20) scores.marginOfSafety += 1;
  if (debtToEquity && debtToEquity > 2) scores.marginOfSafety -= 1;

  // Portfolio fit
  if (profile?.mktCap && profile.mktCap > 10000000000) scores.portfolioFit += 1;

  // Keep scores between 1 and 5
  Object.keys(scores).forEach(key => {
    scores[key] = Math.max(1, Math.min(5, scores[key]));
  });

  const totalScore =
    scores.understanding +
    scores.quality +
    scores.financialStrength +
    scores.valuation +
    scores.marginOfSafety +
    scores.portfolioFit;

  let recommendation = "Avoid / high caution";

  if (totalScore >= 25) {
    recommendation = "Strong candidate";
  } else if (totalScore >= 20) {
    recommendation = "Watchlist / investigate further";
  } else if (totalScore >= 15) {
    recommendation = "Mixed / only small position if any";
  }

  const hardStops = [];

  if (scores.financialStrength < 3) {
    hardStops.push("Weak financial strength");
  }

  if (scores.valuation < 3) {
    hardStops.push("Valuation concern");
  }

  if (!freeCashFlow || freeCashFlow < 0) {
    hardStops.push("Negative or unavailable free cash flow");
  }

  return {
    scores,
    totalScore,
    recommendation,
    hardStops,
    keyMetrics: {
      peRatio: pe || null,
      pbRatio: pb || null,
      debtToEquity: debtToEquity || null,
      roe: roe || null,
      currentRatio: currentRatio || null,
      revenue: revenue || null,
      netIncome: netIncome || null,
      freeCashFlow: freeCashFlow || null
    }
  };
}

export default async function handler(req, res) {
  const { symbol } = req.query;

  if (!symbol) {
    return res.status(400).json({ error: "Missing stock symbol" });
  }

  const apiKey = process.env.FMP_API_KEY;

  try {
    const [
      profileResponse,
      ratiosResponse,
      metricsResponse,
      incomeResponse,
      balanceResponse,
      cashflowResponse
    ] = await Promise.all([
      fetch(`https://financialmodelingprep.com/api/v3/profile/${symbol}?apikey=${apiKey}`),
      fetch(`https://financialmodelingprep.com/api/v3/ratios-ttm/${symbol}?apikey=${apiKey}`),
      fetch(`https://financialmodelingprep.com/api/v3/key-metrics-ttm/${symbol}?apikey=${apiKey}`),
      fetch(`https://financialmodelingprep.com/api/v3/income-statement/${symbol}?limit=1&apikey=${apiKey}`),
      fetch(`https://financialmodelingprep.com/api/v3/balance-sheet-statement/${symbol}?limit=1&apikey=${apiKey}`),
      fetch(`https://financialmodelingprep.com/api/v3/cash-flow-statement/${symbol}?limit=1&apikey=${apiKey}`)
    ]);

    const profileData = await profileResponse.json();
    const ratiosData = await ratiosResponse.json();
    const metricsData = await metricsResponse.json();
    const incomeData = await incomeResponse.json();
    const balanceData = await balanceResponse.json();
    const cashflowData = await cashflowResponse.json();

    const profile = profileData?.[0] || {};
    const ratios = ratiosData?.[0] || {};
    const metrics = metricsData?.[0] || {};
    const income = incomeData?.[0] || {};
    const balance = balanceData?.[0] || {};
    const cashflow = cashflowData?.[0] || {};

    const analysis = scoreCompany(
      profile,
      ratios,
      metrics,
      income,
      balance,
      cashflow
    );

    return res.status(200).json({
      symbol,
      profile,
      analysis
    });
  } catch (error) {
    return res.status(500).json({
      error: "Analysis failed",
      details: error.message
    });
  }
}
