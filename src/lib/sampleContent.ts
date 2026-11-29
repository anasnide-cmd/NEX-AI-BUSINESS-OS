/**
 * Made-up customer reviews that older versions filled into storefronts from the niche
 * presets. Showing them as real reviews misleads shoppers, so storefronts hide any review
 * whose text matches one of these. Sellers can still add their own real reviews.
 */
const SAMPLE_REVIEW_TEXTS = new Set<string>([
  'AI assistant helped me choose the correct charger voltage for my laptop.',
  'Consistent monthly deliveries without stockouts. Their B2B credit terms helped our cash flow.',
  'Excellent service and super fast shipping!',
  'Extremely professional team that delivered ahead of target milestones.',
  'Fast delivery to KL and super easy size exchange process.',
  'Great products and incredible service!',
  'My skin tone cleared up in just 10 days! Absolutely obsessed with the serum.',
  'Original product verified with official warranty card. Unbeatable speed!',
  'Prompt quotation responses and official spec sheets provided on demand.',
  'Smells heavenly and feels so calming on sensitive skin.',
  'Super easy WhatsApp ordering system and generous portion sizes.',
  'The Sambal is unmatched! Always hot and fresh when delivered.',
  'The candle scent fills the entire living room! So therapeutic and gorgeous packaging.',
  'The fabric texture and fit exceed expectations. Arrived in a beautiful box!',
  'Their financial restructuring audit saved our company over RM 250,000 annually.',
  'Top notch product quality. Will definitely order again!',
  'You can feel the human touch in every curve of the ceramic mug.'
]);

export function isSampleReview(t: { text?: string } | null | undefined): boolean {
  return Boolean(t?.text && SAMPLE_REVIEW_TEXTS.has(t.text));
}
