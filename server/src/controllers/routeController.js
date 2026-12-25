import { findRoutes, normalizeRouteCity } from '../utils/routePlanner.js';
import { enrichWithLiveBusFares } from '../services/abhiBusService.js';
import { ROUTE_CITIES } from '../data/routeGraph.js';

export function getRouteCities(req, res) {
  return res.json({ success: true, data: { cities: ROUTE_CITIES } });
}

export async function getRoutes(req, res) {
  const { from, to, date } = req.query;
  if (!from || !to) {
    return res.status(400).json({ success: false, message: 'from and to are required' });
  }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ success: false, message: 'date must be YYYY-MM-DD' });
  }
  const fromCity = normalizeRouteCity(from);
  const toCity = normalizeRouteCity(to);
  if (!fromCity || !toCity) {
    return res.status(404).json({
      success: false,
      message: `Route suggestions are not available for ${!fromCity ? from : to} yet`,
      cities: ROUTE_CITIES,
    });
  }
  const result = findRoutes(fromCity, toCity, { date });
  const options = await enrichWithLiveBusFares(result.options, date);
  return res.json({
    success: true,
    data: { from: result.from, to: result.to, date: date || null, options, cities: ROUTE_CITIES },
  });
}
