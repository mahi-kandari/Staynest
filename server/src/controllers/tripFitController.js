import { pool } from '../config/db.js';
import { serializeListing } from '../utils/serializers.js';
import { explainTripFit, extractTripNeeds, scoreListing } from '../services/tripFitService.js';

export const findTripFits = async (req, res) => {
  try {
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    if (description.length < 8 || description.length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Describe your trip in 8 to 1,000 characters.',
      });
    }

    const needsOnly = req.body.needsOnly === true;
    const needs = await extractTripNeeds(description, { preferenceOnly: needsOnly });
    if (needsOnly) {
      return res.json({
        success: true,
        data: {
          needs: {
            requirements: needs.requirements,
            budgetPerNight: needs.budgetPerNight,
          },
        },
      });
    }

    const { rows } = await pool.query(
      `SELECT l.*, u.name AS host_name, u.email AS host_email, u.avatar AS host_avatar
       FROM listings l JOIN users u ON u.id = l.host_id`
    );
    const scored = rows
      .map((row) => {
        const fit = scoreListing(row, needs);
        return { row, fit };
      })
      .sort((left, right) => right.fit.score - left.fit.score)
      .slice(0, 5)
      .map(({ row, fit }) => ({ listing: row, fit }));
    const explanations = await explainTripFit(needs, scored);
    res.json({
      success: true,
      data: {
        needs,
        results: explanations.map((result) => ({
          ...result,
          listing: serializeListing(result.listing),
        })),
      },
    });
  } catch (error) {
    console.error('Trip Fit request failed:', error.message);
    res.status(error.status || 502).json({
      success: false,
      message: error.message || 'Unable to calculate Trip Fit right now.',
    });
  }
};
