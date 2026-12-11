// // Keep in sync with evezon-app/src/data/constants.js
// module.exports = {
//   CROPS: ['Tomato', 'Onion', 'Potato', 'Banana', 'Mango', 'Chilli', 'Brinjal', 'Okra', 'Cabbage', 'Cauliflower', 'Turmeric', 'Maize', 'Paddy', 'Groundnut', 'Cotton', 'Sugarcane'],
//   STAGES: ['Sowing', 'Growing', 'Flowering', 'Harvest Ready', 'Harvested'],
//   SOILS: ['Red soil', 'Black soil', 'Sandy loam', 'Alluvial', 'Clay'],
//   IRRIGATION: ['Drip', 'Canal', 'Borewell', 'Rain-fed'],
//   GRADES: ['A', 'B', 'C'],
//   PAY_MODES: ['Cash', 'UPI', 'Bank Transfer', 'Cheque'],
//   COMPANIES: ['Reliance Fresh', 'Reliance Smart', 'FreshMart', 'DMart', 'BigBasket', 'More Retail', 'Spencer’s', 'Other'],
//   SALE_STATUS: ['Confirmed', 'Dispatched', 'Delivered', 'Cancelled'],
//   PAY_STATUS: ['Unpaid', 'Partial', 'Paid'],
// };

// Workflow statuses: the database ENUMs and stock/payment logic depend on these exact words, so they are fixed.
// Everything else (crops, soils, ...) lives in the master_items table and is edited by the admin in the app.
const SYSTEM = {
  STAGES: ['Sowing', 'Growing', 'Flowering', 'Harvest Ready', 'Harvested'],
  SALE_STATUS: ['Confirmed', 'Dispatched', 'Delivered', 'Cancelled'],
  PAY_STATUS: ['Unpaid', 'Partial', 'Paid'],
};

// Editable lists: key = category stored in master_items. `defaults` are inserted once, when the list is empty.
const CATEGORIES = {
  crop: { label: 'Crops', single: 'crop', emoji: true, defaults: [['Tomato', '🍅'], ['Onion', '🧅'], ['Potato', '🥔'], ['Banana', '🍌'], ['Mango', '🥭'], ['Chilli', '🌶️'], ['Brinjal', '🍆'], ['Okra', '🌿'], ['Cabbage', '🥬'], ['Cauliflower', '🥦'], ['Turmeric', '🟡'], ['Maize', '🌽'], ['Paddy', '🌾'], ['Groundnut', '🥜'], ['Cotton', '☁️'], ['Sugarcane', '🎋']] },
  soil: { label: 'Soil types', single: 'soil type', defaults: ['Red soil', 'Black soil', 'Sandy loam', 'Alluvial', 'Clay'] },
  irrigation: { label: 'Irrigation', single: 'irrigation type', defaults: ['Drip', 'Canal', 'Borewell', 'Rain-fed'] },
  grade: { label: 'Quality grades', single: 'grade', defaults: ['A', 'B', 'C'] },
  pay_mode: { label: 'Payment modes', single: 'payment mode', defaults: ['Cash', 'UPI', 'Bank Transfer', 'Cheque'] },
  state: { label: 'States', single: 'state', defaults: ['Andhra Pradesh', 'Telangana', 'Karnataka', 'Tamil Nadu', 'Maharashtra', 'Odisha'] },
  company: { label: 'Buyer companies', single: 'company', defaults: ['Reliance Fresh', 'Reliance Smart', 'FreshMart', 'DMart', 'BigBasket', 'More Retail', 'Spencer’s', 'Other'] },
};

module.exports = { ...SYSTEM, SYSTEM, CATEGORIES };

