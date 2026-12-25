import { pool } from '../config/db.js';
import { serializeListing } from '../utils/serializers.js';
import {
  explainTripFit,
  extractTripNeeds,
  parseTripDescriptionFallback,
  scoreListing,
} from '../services/tripFitService.js';
import { buildContextQuery, resolveTripContext } from '../utils/tripContext.js';
import { HOST_STATS_COLUMNS, hostStatsJoins } from '../utils/hostStats.js';
import { transcribeVoice } from '../services/voiceTranscriptionService.js';

export const transcribeTripFitVoice = async (req, res) => {
  try {
    const text = await transcribeVoice(req.file);
    return res.json({ success: true, data: { text } });
  } catch (error) {
    const status = Number(error.status) || 500;
    if (status >= 500 && !error.expose) {
      console.error('Trip Fit voice transcription failed:', error.message);
    }
    return res.status(status).json({
      success: false,
      message: error.expose
        ? error.message
        : 'Voice transcription is unavailable right now. Please try typing.',
    });
  }
};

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
    // includeContext: the homepage hero wants the full understood trip
    // (place, guests, budget, needs) as editable chips, without scoring
    // listings server-side; ranking happens client-side.
    const includeContext = req.body.includeContext === true;
    const preferenceOnly = needsOnly && !includeContext;
    // Groq degradation: extraction failure falls back to the
    // deterministic parser instead of failing the whole search.
    let needs;
    try {
      needs = await extractTripNeeds(description, { preferenceOnly });
    } catch (extractError) {
      console.warn('Trip Fit extraction fell back to local parser:', extractError.message);
      needs = parseTripDescriptionFallback(description);
      if (preferenceOnly) {
        needs = {
          ...needs,
          tripDurationDays: null,
          guestCount: null,
          location: null,
          checkIn: null,
          checkOut: null,
        };
      }
    }
    if (needsOnly) {
      return res.json({
        success: true,
        data: {
          needs: includeContext
            ? needs
            : {
              requirements: needs.requirements,
              budgetPerNight: needs.budgetPerNight,
            },
        },
      });
    }

    const context = resolveTripContext(req.body, needs);
    const { where, values } = buildContextQuery(context);
    const activeWhere = where
      ? `${where} AND l.deleted_at IS NULL`
      : 'WHERE l.deleted_at IS NULL';
    const { rows } = await pool.query(
      `SELECT l.*, u.name AS host_name, u.email AS host_email, u.avatar AS host_avatar, u.host_verified AS host_verified,
              u.created_at AS host_created_at, u.bio AS host_bio,
              ${HOST_STATS_COLUMNS}
       FROM listings l JOIN users u ON u.id = l.host_id
       ${hostStatsJoins()}
       ${activeWhere}
       ORDER BY l.created_at DESC
       LIMIT 200`,
      values,
    );
    const allScored = rows.map((row) => {
      const fit = scoreListing(row, needs);
      return { row, fit };
    });
    // Beachfront/hills are place intents: if any stay has beach/hill
    // evidence, other stays cannot occupy Best-fits slots on
    // pool/wifi/budget alone (Delhi/Gurugram for a hills workation).
    let placeFiltered = allScored;
    for (const key of ['beachfront', 'hills']) {
      const required = needs.requirements.some((need) => need.key === key);
      if (!required) continue;
      const matches = placeFiltered.filter(
        ({ fit }) => fit.matchedRequirementKeys.includes(key),
      );
      if (matches.length) placeFiltered = matches;
    }
    const scored = placeFiltered
      .sort((left, right) => right.fit.score - left.fit.score)
      .slice(0, 5)
      .map(({ row, fit }) => ({ listing: row, fit }));
    // Explanation failure degrades to template explanations built
    // from the scored facts, never a 502 for the whole search.
    let explanations;
    try {
      explanations = await explainTripFit(needs, scored);
    } catch (explainError) {
      console.warn('Trip Fit explanations fell back to templates:', explainError.message);
      explanations = scored.map(({ listing, fit }) => ({
        ...fit,
        listing,
        explanation: fit.matchedRequirements.length
          ? `Matches ${fit.matchedRequirements.join(', ')}${fit.missingRequirements.length ? `; does not mention ${fit.missingRequirements.join(', ')}` : ''}.`
          : `A possible fit in ${listing.city}${fit.missingRequirements.length ? `; does not mention ${fit.missingRequirements.join(', ')}` : ''}.`,
      }));
    }
    res.json({
      success: true,
      data: {
        needs,
        context,
        results: explanations.map((result) => ({
          ...result,
          listing: serializeListing(result.listing),
        })),
      },
    });
  } catch (error) {
    console.error('Trip Fit request failed:', error.message);
    res.status(error.status || 500).json({
      success: false,
      message: error.message || 'Unable to calculate Trip Fit right now.',
    });
  }
};
