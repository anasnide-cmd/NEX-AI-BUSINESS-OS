import React from 'react';

export interface NichePreset {
  id: string;
  name: string;
  iconName: string;
  description: string;
  primaryColor: string;
  themeMode: 'light' | 'dark' | 'cream';
  fontFamily: 'sans' | 'serif' | 'mono';
  borderRadius: 'sharp' | 'rounded' | 'pill';
  layoutStyle?: 'modern' | 'minimal' | 'bold' | 'boutique' | 'bento';
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaText: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementBg: string;
  badgesEnabled: boolean;
  badges: { icon: string; title: string; desc: string }[];
  promoEnabled: boolean;
  promoHeadline: string;
  promoSubheadline: string;
  promoCode: string;
  promoEndsInHours: number;
  testimonialsEnabled: boolean;
  testimonials: { name: string; role: string; text: string; rating: number }[];
  faqEnabled: boolean;
  faqs: { question: string; answer: string }[];
  hoursEnabled: boolean;
  businessHours: string;
  address: string;
  whatsappPhone: string;
  aiWidgetEnabled: boolean;
}

export const NICHE_PRESETS: Record<string, NichePreset> = {
  fashion: {
    id: 'fashion',
    name: 'Retail & Fashion',
    iconName: 'Shirt',
    description: 'Minimalist high-fashion look with sleek typography & luxury dark accents',
    primaryColor: '#09090b',
    themeMode: 'light',
    fontFamily: 'sans',
    borderRadius: 'rounded',
    layoutStyle: 'minimal',
    heroHeadline: 'Elevate Your Style Every Day',
    heroSubheadline: 'Explore our curated collection of premium apparel, modern accessories, and seasonal footwear.',
    heroCtaText: 'Shop New Arrivals',
    announcementEnabled: true,
    announcementText: '✨ Free Express Delivery on orders above RM 150! Use code: FREESHIP',
    announcementBg: '#09090b',
    badgesEnabled: true,
    badges: [
      { icon: 'Award', title: '100% Authentic', desc: 'Guaranteed genuine quality & premium fabrics' },
      { icon: 'RefreshCw', title: '30-Day Easy Returns', desc: 'Hassle-free size exchange & returns' },
      { icon: 'Zap', title: 'Express Delivery', desc: 'Ships within 24 hours nationwide' }
    ],
    promoEnabled: true,
    promoHeadline: 'Mid-Season Fashion Drop',
    promoSubheadline: 'Enjoy 20% OFF on all modern streetwear & accessories this week.',
    promoCode: 'STYLE20',
    promoEndsInHours: 48,
    testimonialsEnabled: true,
    testimonials: [
      { name: 'Siti Sarah', role: 'Verified Shopper', text: 'The fabric texture and fit exceed expectations. Arrived in a beautiful box!', rating: 5 },
      { name: 'Alex Wong', role: 'Regular Customer', text: 'Fast delivery to KL and super easy size exchange process.', rating: 5 }
    ],
    faqEnabled: true,
    faqs: [
      { question: 'What is your size exchange policy?', answer: 'We offer free size exchanges within 30 days of purchase for unworn items with tags attached.' },
      { question: 'Do you ship internationally?', answer: 'Yes! We ship across Southeast Asia with live tracking updates.' }
    ],
    hoursEnabled: true,
    businessHours: 'Mon - Sun: 10:00 AM - 9:00 PM',
    address: 'Mid Valley Megamall, Lot G-042, Kuala Lumpur',
    whatsappPhone: '+60123456789',
    aiWidgetEnabled: true
  },
  fnb: {
    id: 'fnb',
    name: 'Food & Beverage / Dining',
    iconName: 'Utensils',
    description: 'Warm appetizing aesthetic with instant order links, dietary badges & opening hours',
    primaryColor: '#ea580c',
    themeMode: 'cream',
    fontFamily: 'sans',
    borderRadius: 'rounded',
    layoutStyle: 'boutique',
    heroHeadline: 'Delicious Flavors Crafted Fresh Daily',
    heroSubheadline: 'Order online for quick takeaway, direct doorstep delivery, or table reservation.',
    heroCtaText: 'Explore Menu & Order',
    announcementEnabled: true,
    announcementText: '🍱 Kitchen Open Daily! Free Delivery within 5km on orders over RM 50.',
    announcementBg: '#c2410c',
    badgesEnabled: true,
    badges: [
      { icon: 'CheckCircle2', title: 'Halal Certified', desc: '100% Halal ingredients & clean preparation' },
      { icon: 'Zap', title: 'Fresh & Hot', desc: 'Prepared fresh upon order confirmation' },
      { icon: 'Clock', title: 'Under 30-Min Delivery', desc: 'Fast hot-thermal insulated dispatch' }
    ],
    promoEnabled: true,
    promoHeadline: 'Chef Special Combo Feast',
    promoSubheadline: 'Save RM 15 on our best-selling Signature Family Platter!',
    promoCode: 'FEAST15',
    promoEndsInHours: 24,
    testimonialsEnabled: true,
    testimonials: [
      { name: 'Ahmad Daniel', role: 'Foodie', text: 'The Sambal is unmatched! Always hot and fresh when delivered.', rating: 5 },
      { name: 'Michelle Lee', role: 'Local Guide', text: 'Super easy WhatsApp ordering system and generous portion sizes.', rating: 5 }
    ],
    faqEnabled: true,
    faqs: [
      { question: 'Do you accept corporate & party catering orders?', answer: 'Yes! We cater for office lunches and private events. Please message us 24h in advance.' },
      { question: 'Are all meats Halal certified?', answer: 'Yes, 100% Halal certified supplier sources with strict hygiene standards.' }
    ],
    hoursEnabled: true,
    businessHours: 'Open Daily: 11:00 AM - 10:30 PM',
    address: 'No. 18, Jalan Telawi 3, Bangsar, 59100 Kuala Lumpur',
    whatsappPhone: '+60198765432',
    aiWidgetEnabled: true
  },
  tech: {
    id: 'tech',
    name: 'Technology & Gadgets',
    iconName: 'Laptop',
    description: 'High-tech dark cyber aesthetic with specs highlights, warranty badges & live AI support',
    primaryColor: '#2563eb',
    themeMode: 'dark',
    fontFamily: 'mono',
    borderRadius: 'sharp',
    layoutStyle: 'bento',
    heroHeadline: 'Next-Gen Tech & Smart Gear',
    heroSubheadline: 'Discover cutting-edge audio, smart wearables, and high-performance computing accessories.',
    heroCtaText: 'Explore Tech Deals',
    announcementEnabled: true,
    announcementText: '⚡ Official 1-Year Local Warranty & Same-Day Klang Valley Dispatch',
    announcementBg: '#1e3a8a',
    badgesEnabled: true,
    badges: [
      { icon: 'ShieldCheck', title: '1-Year Local Warranty', desc: '1-to-1 immediate swap replacement guarantee' },
      { icon: 'Zap', title: 'Same-Day Dispatch', desc: 'Orders placed before 2PM ship the same day' },
      { icon: 'Award', title: '100% Genuine Tech', desc: 'Authorized distributor with original serials' }
    ],
    promoEnabled: true,
    promoHeadline: 'Cyber Flash Tech Drop',
    promoSubheadline: 'Claim an instant RM 100 voucher on noise-canceling headphones & smartwatches.',
    promoCode: 'CYBER100',
    promoEndsInHours: 12,
    testimonialsEnabled: true,
    testimonials: [
      { name: 'Kevin Tan', role: 'Software Engineer', text: 'Original product verified with official warranty card. Unbeatable speed!', rating: 5 },
      { name: 'Priya Nair', role: 'Tech Enthusiast', text: 'AI assistant helped me choose the correct charger voltage for my laptop.', rating: 5 }
    ],
    faqEnabled: true,
    faqs: [
      { question: 'How do I register product warranty?', answer: 'Your digital invoice serves as proof of warranty. Just save your order number!' },
      { question: 'Can I request a tax invoice for business claims?', answer: 'Yes, official SST tax invoices are generated automatically upon purchase.' }
    ],
    hoursEnabled: true,
    businessHours: 'Mon - Sat: 9:00 AM - 7:00 PM',
    address: 'Plaza Low Yat, Level 2-015, Bukit Bintang, Kuala Lumpur',
    whatsappPhone: '+601122334455',
    aiWidgetEnabled: true
  },
  beauty: {
    id: 'beauty',
    name: 'Beauty & Wellness',
    iconName: 'HeartHandshake',
    description: 'Soft elegant rose gold aesthetic with organic ingredient highlights & consultation booking',
    primaryColor: '#db2777',
    themeMode: 'cream',
    fontFamily: 'serif',
    borderRadius: 'pill',
    layoutStyle: 'boutique',
    heroHeadline: 'Nourish Your Natural Radiance',
    heroSubheadline: 'Clean skincare, botanical spa essentials, and dermatologist-crafted beauty rituals.',
    heroCtaText: 'Discover Skincare',
    announcementEnabled: true,
    announcementText: '🌸 Free Hydration Sheet Mask with every skincare bundle order!',
    announcementBg: '#831843',
    badgesEnabled: true,
    badges: [
      { icon: 'CheckCircle2', title: '100% Organic & Vegan', desc: 'Cruelty-free formulas without harsh chemicals' },
      { icon: 'Award', title: 'Dermatologist Tested', desc: 'Hypoallergenic & clinically verified safe' },
      { icon: 'Sparkles', title: 'Eco Recyclable', desc: 'Sustainable glass packaging & refill pods' }
    ],
    promoEnabled: true,
    promoHeadline: 'Glow & Hydrate Routine Set',
    promoSubheadline: 'Save 30% on our 3-step serum and moisturizer glow combo.',
    promoCode: 'GLOW30',
    promoEndsInHours: 72,
    testimonialsEnabled: true,
    testimonials: [
      { name: 'Farah Nadia', role: 'Skincare Blogger', text: 'My skin tone cleared up in just 10 days! Absolutely obsessed with the serum.', rating: 5 },
      { name: 'Chloe Lim', role: 'Verified Buyer', text: 'Smells heavenly and feels so calming on sensitive skin.', rating: 5 }
    ],
    faqEnabled: true,
    faqs: [
      { question: 'Are these products safe for sensitive eczema-prone skin?', answer: 'Yes! All products are 100% fragrance-free, paraben-free, and tested on sensitive skin.' },
      { question: 'How long does shipping take?', answer: 'Standard delivery takes 1-3 business days with eco-friendly bubble padding.' }
    ],
    hoursEnabled: true,
    businessHours: 'Mon - Sun: 10:00 AM - 8:00 PM',
    address: 'Mont Kiara Shoppes, Lot 12-A, Kuala Lumpur',
    whatsappPhone: '+60133445566',
    aiWidgetEnabled: true
  },
  services: {
    id: 'services',
    name: 'Professional Services & Consulting',
    iconName: 'Briefcase',
    description: 'Corporate sapphire aesthetic with service feature highlights, NDA badges & consultation booking',
    primaryColor: '#0284c7',
    themeMode: 'light',
    fontFamily: 'sans',
    borderRadius: 'rounded',
    layoutStyle: 'modern',
    heroHeadline: 'Empowering Your Enterprise Growth',
    heroSubheadline: 'Strategic consulting, tax compliance, digital transformation, and corporate advisory services.',
    heroCtaText: 'Book Free Discovery Call',
    announcementEnabled: true,
    announcementText: '💼 Free 30-Minute Business Strategy Audit for new corporate clients',
    announcementBg: '#0369a1',
    badgesEnabled: true,
    badges: [
      { icon: 'Award', title: 'Certified Experts', desc: 'Licensed charter advisors & strategists' },
      { icon: 'ShieldCheck', title: 'Strict NDA Guaranteed', desc: '100% data security & confidentiality' },
      { icon: 'Zap', title: 'Proven ROI Results', desc: 'Over 150+ corporate transformations delivered' }
    ],
    promoEnabled: true,
    promoHeadline: 'Q3 Growth Transformation Retainer',
    promoSubheadline: 'Receive 15% off your first 3 months of comprehensive advisory.',
    promoCode: 'ADVISE15',
    promoEndsInHours: 120,
    testimonialsEnabled: true,
    testimonials: [
      { name: 'Dato’ Ramesh', role: 'Managing Director', text: 'Their financial restructuring audit saved our company over RM 250,000 annually.', rating: 5 },
      { name: 'Grace Ooi', role: 'Founder, Tech startup', text: 'Extremely professional team that delivered ahead of target milestones.', rating: 5 }
    ],
    faqEnabled: true,
    faqs: [
      { question: 'How do we initiate an engagement?', answer: 'Click "Book Free Discovery Call" or message us on WhatsApp to set up a consultation.' },
      { question: 'Do you work with startups as well as SMEs?', answer: 'Yes! We tailor custom growth packages based on company size and operational needs.' }
    ],
    hoursEnabled: true,
    businessHours: 'Mon - Fri: 8:30 AM - 6:00 PM',
    address: 'KLCC Tower 2, Level 34, Persiaran Petronas, Kuala Lumpur',
    whatsappPhone: '+60177889900',
    aiWidgetEnabled: true
  },
  handmade: {
    id: 'handmade',
    name: 'Handmade & Artisanal Crafts',
    iconName: 'Box',
    description: 'Warm earthy clay aesthetic with bespoke artisan highlights & custom order inquiry',
    primaryColor: '#d97706',
    themeMode: 'cream',
    fontFamily: 'serif',
    borderRadius: 'rounded',
    layoutStyle: 'minimal',
    heroHeadline: 'Handcrafted with Love & Soul',
    heroSubheadline: 'Unique hand-poured candles, ceramic pottery, and custom bespoke gifts crafted in small batches.',
    heroCtaText: 'Explore Artisan Collection',
    announcementEnabled: true,
    announcementText: '🎨 Complimentary Hand-Written Gift Card with every artisan gift set',
    announcementBg: '#b45309',
    badgesEnabled: true,
    badges: [
      { icon: 'Sparkles', title: '100% Hand-Poured', desc: 'Made in small artisanal batches with attention' },
      { icon: 'Award', title: 'Eco Soy Wax & Clay', desc: 'All natural non-toxic sustainable materials' },
      { icon: 'HeartHandshake', title: 'Custom Personalization', desc: 'Name engraving & gift box wrapping available' }
    ],
    promoEnabled: true,
    promoHeadline: 'Artisan Collector Release',
    promoSubheadline: 'Limited edition ceramic vase series now open for pre-order.',
    promoCode: 'CRAFT10',
    promoEndsInHours: 36,
    testimonialsEnabled: true,
    testimonials: [
      { name: 'Aisha Rosli', role: 'Interior Stylist', text: 'The candle scent fills the entire living room! So therapeutic and gorgeous packaging.', rating: 5 },
      { name: 'David Miller', role: 'Art Collector', text: 'You can feel the human touch in every curve of the ceramic mug.', rating: 5 }
    ],
    faqEnabled: true,
    faqs: [
      { question: 'Can I order a customized gift box for weddings?', answer: 'Yes! We love custom commissions. Send us your requirements on WhatsApp.' },
      { question: 'How are fragile ceramics packaged for shipping?', answer: 'We use double-walled honeycomb paper and bio-degradable air cushions to guarantee safe arrival.' }
    ],
    hoursEnabled: true,
    businessHours: 'Tue - Sun: 10:00 AM - 7:00 PM',
    address: 'Publika Shopping Gallery, Lot 18-B, Solaris Dutamas, Kuala Lumpur',
    whatsappPhone: '+60166778899',
    aiWidgetEnabled: true
  },
  wholesale: {
    id: 'wholesale',
    name: 'Wholesale & B2B Supplies',
    iconName: 'Package',
    description: 'High-density slate industrial look with MOQ tiers, catalog download & direct quotation form',
    primaryColor: '#475569',
    themeMode: 'light',
    fontFamily: 'sans',
    borderRadius: 'sharp',
    layoutStyle: 'bold',
    heroHeadline: 'Direct Wholesale & Industrial Supplies',
    heroSubheadline: 'High-volume supply catalog, tier pricing discounts, and direct factory distribution.',
    heroCtaText: 'Request Bulk Quote',
    announcementEnabled: true,
    announcementText: '📦 Factory Direct Pricing • Bulk Pallet Freight Waiver on Orders over RM 5,000',
    announcementBg: '#334155',
    badgesEnabled: true,
    badges: [
      { icon: 'ShieldCheck', title: 'ISO 9001 Certified', desc: 'Strict industrial quality control standards' },
      { icon: 'Package', title: 'MOQ Bulk Discounts', desc: 'Volume price breaks starting at 50 units' },
      { icon: 'Clock', title: '30-Day Credit Terms', desc: 'Flexible payment options for verified B2B buyers' }
    ],
    promoEnabled: true,
    promoHeadline: 'Q3 Bulk Freight Subsidy',
    promoSubheadline: 'Free nationwide container transport on orders exceeding 200 cartons.',
    promoCode: 'BULKFREIGHT',
    promoEndsInHours: 168,
    testimonialsEnabled: true,
    testimonials: [
      { name: 'Steven Leong', role: 'Supply Chain Manager', text: 'Consistent monthly deliveries without stockouts. Their B2B credit terms helped our cash flow.', rating: 5 },
      { name: 'Zainab Abdullah', role: 'Procurement Officer', text: 'Prompt quotation responses and official spec sheets provided on demand.', rating: 5 }
    ],
    faqEnabled: true,
    faqs: [
      { question: 'What is the Minimum Order Quantity (MOQ)?', answer: 'MOQs depend on SKU category; standard carton boxes start at 50 pieces.' },
      { question: 'How can I apply for 30-day B2B credit payment terms?', answer: 'Submit your business SSM registration via WhatsApp or email for instant credit vetting.' }
    ],
    hoursEnabled: true,
    businessHours: 'Mon - Fri: 8:00 AM - 5:30 PM',
    address: 'Shah Alam Industrial Park, Section 16, 40200 Shah Alam, Selangor',
    whatsappPhone: '+60144556677',
    aiWidgetEnabled: true
  }
};
