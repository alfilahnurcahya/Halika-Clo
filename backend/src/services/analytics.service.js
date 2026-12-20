import * as analyticsRepository from '../repositories/analytics.repository.js';
import { AppError } from '../utils/app-error.js';

const LOW_STOCK_THRESHOLD = 5;
const ALLOWED_PERIODS = [7, 30, 90];
const JAKARTA_TIME_ZONE = 'Asia/Jakarta';

function getJakartaDateKey(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));

  return `${values.year}-${values.month}-${values.day}`;
}

function addCalendarDays(dateKey, amount) {
  const [year, month, day] = dateKey.split('-').map(Number);

  const date = new Date(Date.UTC(year, month - 1, day + amount));

  const nextYear = date.getUTCFullYear();
  const nextMonth = String(date.getUTCMonth() + 1).padStart(2, '0');
  const nextDay = String(date.getUTCDate()).padStart(2, '0');

  return `${nextYear}-${nextMonth}-${nextDay}`;
}

function jakartaMidnight(dateKey) {
  return new Date(`${dateKey}T00:00:00+07:00`);
}

function buildChatsPerDay(chartSessions, chartStartDate, today) {
  const counts = new Map();

  // Buat tujuh tanggal kalender, termasuk hari ini.
  for (let index = 0; index < 7; index += 1) {
    const day = addCalendarDays(chartStartDate, index);
    counts.set(day, 0);
  }

  // Hitung sesi berdasarkan tanggal Asia/Jakarta.
  for (const session of chartSessions) {
    const day = getJakartaDateKey(session.createdAt);

    if (counts.has(day)) {
      counts.set(day, counts.get(day) + 1);
    }
  }

  return [...counts.entries()].map(([day, count]) => ({ day, count })).filter((item) => item.day <= today);
}

function buildRestockPriority(lowStock, topAsked) {
  const askCountByProduct = new Map(topAsked.map((item) => [item.productId, item.askCount]));

  const productPriority = new Map();

  for (const variant of lowStock) {
    const current = productPriority.get(variant.productId);

    if (!current) {
      productPriority.set(variant.productId, {
        productId: variant.productId,
        name: variant.name,
        variantCount: 1,
        lowestStock: variant.stock,
      });
      continue;
    }

    current.variantCount += 1;
    current.lowestStock = Math.min(current.lowestStock, variant.stock);
  }

  return [...productPriority.values()]
    .map((item) => {
      const askCount = askCountByProduct.get(item.productId) ?? 0;

      const askReason = askCount > 0 ? `Ditanyakan ${askCount} kali` : 'Belum ada pertanyaan tercatat';

      return {
        productId: item.productId,
        name: item.name,
        askCount,
        lowestStock: item.lowestStock,
        reason: `${askReason}; ${item.variantCount} varian stok menipis/habis (stok terendah ${item.lowestStock} pcs).`,
      };
    })
    .sort((a, b) => b.askCount - a.askCount || a.lowestStock - b.lowestStock || a.name.localeCompare(b.name, 'id'))
    .slice(0, 5)
    .map(({ productId, name, reason }) => ({
      productId,
      name,
      reason,
    }));
}

export async function getAnalyticsSummary({ days = 30 } = {}) {
  if (!ALLOWED_PERIODS.includes(days)) {
    throw new AppError('days must be one of 7, 30, or 90.', 400);
  }

  // Semua periode menggunakan tanggal kalender Asia/Jakarta.
  const today = getJakartaDateKey(new Date());

  const periodStartDate = addCalendarDays(today, -(days - 1));

  const chartStartDate = addCalendarDays(today, -6);
  const tomorrow = addCalendarDays(today, 1);

  const startDate = jakartaMidnight(periodStartDate);
  const endDate = jakartaMidnight(tomorrow);

  const chartStart = jakartaMidnight(chartStartDate);
  const chartEnd = jakartaMidnight(tomorrow);

  const result = await analyticsRepository.getAnalyticsData({
    startDate,
    endDate,
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    chartStartDate: chartStart,
    chartEndDate: chartEnd,
  });

  const chatsPerDay = buildChatsPerDay(result.chartSessions, chartStartDate, today);

  const restockPriority = buildRestockPriority(result.lowStock, result.topAsked);

  return {
    periodDays: days,
    lowStockThreshold: LOW_STOCK_THRESHOLD,

    stock: result.stock,
    chat: result.chat,

    restockPriority,

    topAsked: result.topAsked.slice(0, 5),

    intents: result.intents,
    lowStock: result.lowStock,
    chatsPerDay,

    insights: null,
  };
}
