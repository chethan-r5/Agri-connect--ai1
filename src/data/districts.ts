export interface District {
  id: string;
  name: string;
  state: string;
  mandi: string;
  lat: number;
  lng: number;
  region:
    | 'South India'
    | 'North India'
    | 'West India'
    | 'East India'
    | 'Central India'
    | 'North-East India';
  specialties: string[];
}

export const DISTRICTS: District[] = [
  // Andhra Pradesh
  { id: 'guntur', name: 'Guntur', state: 'Andhra Pradesh', mandi: 'Guntur Mirchi Yard', lat: 16.3067, lng: 80.4365, region: 'South India', specialties: ['chilli', 'cotton', 'turmeric', 'blackgram'] },
  { id: 'kurnool', name: 'Kurnool', state: 'Andhra Pradesh', mandi: 'Kurnool APMC', lat: 15.8281, lng: 78.0373, region: 'South India', specialties: ['onion', 'groundnut', 'cotton', 'jowar'] },
  { id: 'vijayawada', name: 'Vijayawada (Krishna)', state: 'Andhra Pradesh', mandi: 'Nunna Mango & APMC', lat: 16.5062, lng: 80.6480, region: 'South India', specialties: ['mango', 'rice', 'banana', 'sugarcane'] },

  // Arunachal Pradesh
  { id: 'papum-pare', name: 'Papum Pare (Itanagar)', state: 'Arunachal Pradesh', mandi: 'Naharlagun APMC', lat: 27.1025, lng: 93.6920, region: 'North-East India', specialties: ['ginger', 'cardamom', 'rice', 'maize'] },

  // Assam
  { id: 'kamrup', name: 'Kamrup (Guwahati)', state: 'Assam', mandi: 'Pamohi Wholesale Mandi', lat: 26.1445, lng: 91.7362, region: 'North-East India', specialties: ['rice', 'ginger', 'banana', 'mustard'] },
  { id: 'dibrugarh', name: 'Dibrugarh', state: 'Assam', mandi: 'Dibrugarh Agri Market', lat: 27.4728, lng: 94.9120, region: 'North-East India', specialties: ['rice', 'arecanut', 'ginger', 'turmeric'] },

  // Bihar
  { id: 'patna', name: 'Patna', state: 'Bihar', mandi: 'Musallahpur Mandi', lat: 25.5941, lng: 85.1376, region: 'East India', specialties: ['potato', 'onion', 'rice', 'wheat'] },
  { id: 'muzaffarpur', name: 'Muzaffarpur', state: 'Bihar', mandi: 'Ahiyapur APMC', lat: 26.1209, lng: 85.3647, region: 'East India', specialties: ['maize', 'wheat', 'mango', 'banana'] },
  { id: 'purnia', name: 'Purnia', state: 'Bihar', mandi: 'Gulabbagh Maize Mandi', lat: 25.7771, lng: 87.4753, region: 'East India', specialties: ['maize', 'rice', 'potato', 'banana'] },

  // Chhattisgarh
  { id: 'raipur', name: 'Raipur', state: 'Chhattisgarh', mandi: 'Pandri & Dumartarai Mandi', lat: 21.2514, lng: 81.6296, region: 'Central India', specialties: ['rice', 'chickpea', 'tomato', 'brinjal'] },
  { id: 'dhamtari', name: 'Dhamtari', state: 'Chhattisgarh', mandi: 'Dhamtari Krishi Upaj Mandi', lat: 20.7072, lng: 81.5498, region: 'Central India', specialties: ['rice', 'soybean', 'blackgram', 'greengram'] },

  // Delhi NCR
  { id: 'azadpur-delhi', name: 'Azadpur (Delhi)', state: 'Delhi NCR', mandi: 'Azadpur National Mandi', lat: 28.7099, lng: 77.1753, region: 'North India', specialties: ['potato', 'onion', 'mango', 'tomato'] },

  // Goa
  { id: 'north-goa', name: 'North Goa (Mapusa)', state: 'Goa', mandi: 'Mapusa & Ponda APMC', lat: 15.5937, lng: 73.8142, region: 'West India', specialties: ['coconut', 'arecanut', 'banana', 'rice'] },

  // Gujarat
  { id: 'unjha', name: 'Unjha (Mehsana)', state: 'Gujarat', mandi: 'Unjha National Spice APMC', lat: 23.8037, lng: 72.3910, region: 'West India', specialties: ['mustard', 'cotton', 'groundnut', 'wheat'] },
  { id: 'rajkot', name: 'Rajkot', state: 'Gujarat', mandi: 'Gondal & Rajkot APMC', lat: 22.3039, lng: 70.8022, region: 'West India', specialties: ['groundnut', 'cotton', 'onion', 'chickpea'] },
  { id: 'surat', name: 'Surat', state: 'Gujarat', mandi: 'Surat Sardar APMC', lat: 21.1702, lng: 72.8311, region: 'West India', specialties: ['sugarcane', 'banana', 'mango', 'okra'] },

  // Haryana
  { id: 'karnal', name: 'Karnal', state: 'Haryana', mandi: 'Karnal Grain Market', lat: 29.6857, lng: 76.9905, region: 'North India', specialties: ['wheat', 'rice', 'potato', 'mustard'] },
  { id: 'hisar', name: 'Hisar', state: 'Haryana', mandi: 'Hisar Anaj Mandi', lat: 29.1492, lng: 75.7217, region: 'North India', specialties: ['cotton', 'mustard', 'bajra', 'wheat'] },

  // Himachal Pradesh
  { id: 'shimla', name: 'Shimla', state: 'Himachal Pradesh', mandi: 'Dhalli Subzi Mandi', lat: 31.1048, lng: 77.1734, region: 'North India', specialties: ['potato', 'cabbage', 'ginger', 'maize'] },
  { id: 'solan', name: 'Solan', state: 'Himachal Pradesh', mandi: 'Solan Tomato APMC', lat: 30.9045, lng: 77.0967, region: 'North India', specialties: ['tomato', 'cabbage', 'ginger', 'potato'] },

  // Jammu & Kashmir
  { id: 'srinagar', name: 'Srinagar', state: 'Jammu & Kashmir', mandi: 'Parimpora Fruit & Veg Mandi', lat: 34.0837, lng: 74.7973, region: 'North India', specialties: ['rice', 'pomegranate', 'cabbage', 'potato'] },
  { id: 'jammu', name: 'Jammu', state: 'Jammu & Kashmir', mandi: 'Narwal Mandi Jammu', lat: 32.7266, lng: 74.8570, region: 'North India', specialties: ['rice', 'wheat', 'maize', 'mustard'] },

  // Jharkhand
  { id: 'ranchi', name: 'Ranchi', state: 'Jharkhand', mandi: 'Pandra Krishi Bazar', lat: 23.3441, lng: 85.3096, region: 'East India', specialties: ['tomato', 'cabbage', 'potato', 'rice'] },
  { id: 'hazaribagh', name: 'Hazaribagh', state: 'Jharkhand', mandi: 'Hazaribagh Bazar Samiti', lat: 23.9929, lng: 85.3647, region: 'East India', specialties: ['potato', 'brinjal', 'okra', 'maize'] },

  // Karnataka (all 20 original hubs preserved)
  { id: 'bengaluru-rural', name: 'Bengaluru Rural', state: 'Karnataka', mandi: 'Yeshwanthpur APMC', lat: 13.0827, lng: 77.5877, region: 'South India', specialties: ['tomato', 'ragi', 'banana', 'cabbage'] },
  { id: 'mysuru', name: 'Mysuru', state: 'Karnataka', mandi: 'Bandipalya APMC', lat: 12.2958, lng: 76.6394, region: 'South India', specialties: ['rice', 'sugarcane', 'banana', 'turmeric'] },
  { id: 'mandya', name: 'Mandya', state: 'Karnataka', mandi: 'Mandya APMC', lat: 12.5218, lng: 76.8951, region: 'South India', specialties: ['sugarcane', 'rice', 'ragi', 'coconut'] },
  { id: 'hassan', name: 'Hassan', state: 'Karnataka', mandi: 'Hassan APMC', lat: 13.0072, lng: 76.0962, region: 'South India', specialties: ['potato', 'coffee', 'ginger', 'coconut'] },
  { id: 'tumakuru', name: 'Tumakuru', state: 'Karnataka', mandi: 'Tiptur Copra & APMC', lat: 13.3379, lng: 77.1173, region: 'South India', specialties: ['coconut', 'arecanut', 'ragi', 'groundnut'] },
  { id: 'kolar', name: 'Kolar', state: 'Karnataka', mandi: 'Kolar Tomato Mandi', lat: 13.1362, lng: 78.1291, region: 'South India', specialties: ['tomato', 'mango', 'potato', 'brinjal'] },
  { id: 'chikkaballapur', name: 'Chikkaballapur', state: 'Karnataka', mandi: 'Chikkaballapur APMC', lat: 13.4355, lng: 77.7315, region: 'South India', specialties: ['tomato', 'pomegranate', 'maize', 'onion'] },
  { id: 'shivamogga', name: 'Shivamogga', state: 'Karnataka', mandi: 'Shivamogga Arecanut APMC', lat: 13.9299, lng: 75.5681, region: 'South India', specialties: ['arecanut', 'rice', 'ginger', 'maize'] },
  { id: 'davanagere', name: 'Davanagere', state: 'Karnataka', mandi: 'Davanagere APMC', lat: 14.4644, lng: 75.9218, region: 'South India', specialties: ['maize', 'rice', 'arecanut', 'cotton'] },
  { id: 'hubballi-dharwad', name: 'Hubballi-Dharwad', state: 'Karnataka', mandi: 'Amargol APMC Hubballi', lat: 15.3647, lng: 75.1240, region: 'South India', specialties: ['onion', 'cotton', 'chilli', 'groundnut'] },
  { id: 'belagavi', name: 'Belagavi', state: 'Karnataka', mandi: 'Belagavi APMC', lat: 15.8497, lng: 74.4977, region: 'South India', specialties: ['sugarcane', 'soybean', 'potato', 'jowar'] },
  { id: 'ballari', name: 'Ballari', state: 'Karnataka', mandi: 'Ballari APMC', lat: 15.1394, lng: 76.9214, region: 'South India', specialties: ['chilli', 'cotton', 'rice', 'pomegranate'] },
  { id: 'kalaburagi', name: 'Kalaburagi', state: 'Karnataka', mandi: 'Kalaburagi Tur Mandi', lat: 17.3297, lng: 76.8343, region: 'South India', specialties: ['tur', 'chickpea', 'jowar', 'sunflower'] },
  { id: 'vijayapura', name: 'Vijayapura', state: 'Karnataka', mandi: 'Vijayapura APMC', lat: 16.8302, lng: 75.7100, region: 'South India', specialties: ['pomegranate', 'jowar', 'onion', 'bajra'] },
  { id: 'raichur', name: 'Raichur', state: 'Karnataka', mandi: 'Raichur Cotton & Rice APMC', lat: 16.2076, lng: 77.3463, region: 'South India', specialties: ['rice', 'cotton', 'sunflower', 'tur'] },
  { id: 'chitradurga', name: 'Chitradurga', state: 'Karnataka', mandi: 'Challakere APMC', lat: 14.2251, lng: 76.3980, region: 'South India', specialties: ['groundnut', 'onion', 'pomegranate', 'maize'] },
  { id: 'haveri', name: 'Haveri', state: 'Karnataka', mandi: 'Byadgi Chilli Market', lat: 14.7951, lng: 75.3991, region: 'South India', specialties: ['chilli', 'maize', 'cotton', 'groundnut'] },
  { id: 'chikkamagaluru', name: 'Chikkamagaluru', state: 'Karnataka', mandi: 'Chikkamagaluru Spice Exchange', lat: 13.3161, lng: 75.7720, region: 'South India', specialties: ['coffee', 'cardamom', 'arecanut', 'ginger'] },
  { id: 'kodagu', name: 'Kodagu (Coorg)', state: 'Karnataka', mandi: 'Madikeri Spice APMC', lat: 12.4244, lng: 75.7382, region: 'South India', specialties: ['coffee', 'cardamom', 'ginger', 'banana'] },
  { id: 'dakshina-kannada', name: 'Dakshina Kannada', state: 'Karnataka', mandi: 'Mangaluru Baikampady APMC', lat: 12.9141, lng: 74.8560, region: 'South India', specialties: ['arecanut', 'coconut', 'banana', 'ginger'] },

  // Kerala
  { id: 'idukki', name: 'Idukki', state: 'Kerala', mandi: 'Vandanmedu Cardamom Auction', lat: 9.8498, lng: 76.9720, region: 'South India', specialties: ['cardamom', 'coffee', 'ginger', 'banana'] },
  { id: 'wayanad', name: 'Wayanad', state: 'Kerala', mandi: 'Kalpetta Spice Market', lat: 11.6854, lng: 76.1320, region: 'South India', specialties: ['coffee', 'ginger', 'banana', 'arecanut'] },
  { id: 'ernakulam', name: 'Ernakulam (Kochi)', state: 'Kerala', mandi: 'Maradu & Kochi Spice Hub', lat: 9.9312, lng: 76.2673, region: 'South India', specialties: ['coconut', 'banana', 'ginger', 'cardamom'] },

  // Ladakh
  { id: 'leh', name: 'Leh', state: 'Ladakh', mandi: 'Leh Cooperative Agri Market', lat: 34.1526, lng: 77.5771, region: 'North India', specialties: ['wheat', 'potato', 'cabbage', 'onion'] },

  // Madhya Pradesh
  { id: 'indore', name: 'Indore', state: 'Madhya Pradesh', mandi: 'Devi Ahilyabai Holkar Mandi', lat: 22.7196, lng: 75.8577, region: 'Central India', specialties: ['soybean', 'wheat', 'chickpea', 'potato'] },
  { id: 'ujjain', name: 'Ujjain', state: 'Madhya Pradesh', mandi: 'Ujjain Krishi Upaj Mandi', lat: 23.1765, lng: 75.7885, region: 'Central India', specialties: ['soybean', 'wheat', 'onion', 'chickpea'] },
  { id: 'sehore', name: 'Sehore', state: 'Madhya Pradesh', mandi: 'Sehore Sharbati Wheat Mandi', lat: 23.2032, lng: 77.0844, region: 'Central India', specialties: ['wheat', 'soybean', 'chickpea', 'tur'] },

  // Maharashtra
  { id: 'nashik', name: 'Nashik', state: 'Maharashtra', mandi: 'Lasalgaon Onion Mandi', lat: 19.9975, lng: 73.7898, region: 'West India', specialties: ['onion', 'tomato', 'pomegranate', 'wheat'] },
  { id: 'pune', name: 'Pune', state: 'Maharashtra', mandi: 'Gultekdi Market Yard', lat: 18.5204, lng: 73.8567, region: 'West India', specialties: ['onion', 'sugarcane', 'pomegranate', 'tomato'] },
  { id: 'nagpur', name: 'Nagpur', state: 'Maharashtra', mandi: 'Kalamna APMC Nagpur', lat: 21.1458, lng: 79.0882, region: 'West India', specialties: ['cotton', 'soybean', 'tur', 'chilli'] },
  { id: 'sangli', name: 'Sangli', state: 'Maharashtra', mandi: 'Sangli Turmeric Market', lat: 16.8524, lng: 74.5815, region: 'West India', specialties: ['turmeric', 'sugarcane', 'jowar', 'pomegranate'] },

  // Manipur
  { id: 'imphal-west', name: 'Imphal West', state: 'Manipur', mandi: 'Ima Keithel & Imphal Mandi', lat: 24.8170, lng: 93.9368, region: 'North-East India', specialties: ['rice', 'ginger', 'chilli', 'cabbage'] },

  // Meghalaya
  { id: 'shillong', name: 'East Khasi Hills (Shillong)', state: 'Meghalaya', mandi: 'Iewduh Agricultural Market', lat: 25.5788, lng: 91.8933, region: 'North-East India', specialties: ['turmeric', 'ginger', 'potato', 'arecanut'] },

  // Mizoram
  { id: 'aizawl', name: 'Aizawl', state: 'Mizoram', mandi: 'Bara Bazar Agri Hub', lat: 23.7271, lng: 92.7176, region: 'North-East India', specialties: ['ginger', 'turmeric', 'chilli', 'banana'] },

  // Nagaland
  { id: 'dimapur', name: 'Dimapur', state: 'Nagaland', mandi: 'Dimapur Wholesale Agri Yard', lat: 25.9091, lng: 93.7266, region: 'North-East India', specialties: ['chilli', 'ginger', 'maize', 'rice'] },

  // Odisha
  { id: 'cuttack', name: 'Cuttack', state: 'Odisha', mandi: 'Chhatra Bazar Mandi', lat: 20.4625, lng: 85.8830, region: 'East India', specialties: ['rice', 'brinjal', 'greengram', 'coconut'] },
  { id: 'sambalpur', name: 'Sambalpur', state: 'Odisha', mandi: 'Sambalpur Regulated Market', lat: 21.4669, lng: 83.9812, region: 'East India', specialties: ['rice', 'turmeric', 'blackgram', 'okra'] },

  // Puducherry
  { id: 'puducherry', name: 'Puducherry', state: 'Puducherry', mandi: 'Thattanchavady Regulated Market', lat: 11.9416, lng: 79.8083, region: 'South India', specialties: ['rice', 'coconut', 'banana', 'groundnut'] },

  // Punjab
  { id: 'ludhiana', name: 'Ludhiana', state: 'Punjab', mandi: 'Gill Road & Ludhiana Grain Mandi', lat: 30.9010, lng: 75.8573, region: 'North India', specialties: ['wheat', 'rice', 'potato', 'maize'] },
  { id: 'amritsar', name: 'Amritsar', state: 'Punjab', mandi: 'Bhagtanwala Basmati Mandi', lat: 31.6340, lng: 74.8723, region: 'North India', specialties: ['rice', 'wheat', 'potato', 'mustard'] },
  { id: 'khanna', name: 'Khanna', state: 'Punjab', mandi: 'Khanna Asia Largest Grain Mandi', lat: 30.7056, lng: 76.2219, region: 'North India', specialties: ['wheat', 'rice', 'maize', 'cotton'] },

  // Rajasthan
  { id: 'jaipur', name: 'Jaipur', state: 'Rajasthan', mandi: 'Muhana Terminal Market', lat: 26.9124, lng: 75.7873, region: 'North India', specialties: ['mustard', 'bajra', 'onion', 'chickpea'] },
  { id: 'kota', name: 'Kota', state: 'Rajasthan', mandi: 'Bhamashah Krishi Mandi', lat: 25.2138, lng: 75.8648, region: 'North India', specialties: ['soybean', 'wheat', 'mustard', 'chickpea'] },
  { id: 'sri-ganganagar', name: 'Sri Ganganagar', state: 'Rajasthan', mandi: 'Sri Ganganagar Anaj Mandi', lat: 29.9038, lng: 73.8772, region: 'North India', specialties: ['cotton', 'wheat', 'mustard', 'greengram'] },

  // Sikkim
  { id: 'gangtok', name: 'Gangtok (East Sikkim)', state: 'Sikkim', mandi: 'Sikkim Organic Mandi', lat: 27.3389, lng: 88.6065, region: 'North-East India', specialties: ['cardamom', 'ginger', 'turmeric', 'cabbage'] },

  // Tamil Nadu
  { id: 'coimbatore', name: 'Coimbatore', state: 'Tamil Nadu', mandi: 'Pollachi & Coimbatore APMC', lat: 11.0168, lng: 76.9558, region: 'South India', specialties: ['coconut', 'banana', 'tomato', 'cotton'] },
  { id: 'erode', name: 'Erode', state: 'Tamil Nadu', mandi: 'Erode National Turmeric Market', lat: 11.3410, lng: 77.7172, region: 'South India', specialties: ['turmeric', 'sugarcane', 'banana', 'coconut'] },
  { id: 'madurai', name: 'Madurai', state: 'Tamil Nadu', mandi: 'Oddanchatram & Madurai Market', lat: 9.9252, lng: 78.1198, region: 'South India', specialties: ['tomato', 'brinjal', 'okra', 'banana'] },
  { id: 'thanjavur', name: 'Thanjavur', state: 'Tamil Nadu', mandi: 'Cauvery Delta Paddy Hub', lat: 10.7870, lng: 79.1378, region: 'South India', specialties: ['rice', 'coconut', 'blackgram', 'sugarcane'] },

  // Telangana
  { id: 'warangal', name: 'Warangal', state: 'Telangana', mandi: 'Enumamula Agricultural Market', lat: 17.9689, lng: 79.5941, region: 'South India', specialties: ['cotton', 'chilli', 'turmeric', 'rice'] },
  { id: 'nizamabad', name: 'Nizamabad', state: 'Telangana', mandi: 'Nizamabad Turmeric Yard', lat: 18.6725, lng: 78.0941, region: 'South India', specialties: ['turmeric', 'maize', 'soybean', 'rice'] },
  { id: 'hyderabad', name: 'Hyderabad', state: 'Telangana', mandi: 'Bowenpally & Gaddiannaram Mandi', lat: 17.3850, lng: 78.4867, region: 'South India', specialties: ['mango', 'tomato', 'onion', 'okra'] },

  // Tripura
  { id: 'agartala', name: 'West Tripura (Agartala)', state: 'Tripura', mandi: 'Maharajganj Bazar Mandi', lat: 23.8315, lng: 91.2868, region: 'North-East India', specialties: ['rice', 'ginger', 'banana', 'brinjal'] },

  // Uttar Pradesh
  { id: 'lucknow', name: 'Lucknow', state: 'Uttar Pradesh', mandi: 'Naveen Galla & Malihabad Mango Mandi', lat: 26.8467, lng: 80.9462, region: 'North India', specialties: ['mango', 'wheat', 'potato', 'rice'] },
  { id: 'agra', name: 'Agra', state: 'Uttar Pradesh', mandi: 'Agra Potato & Grain Mandi', lat: 27.1767, lng: 78.0081, region: 'North India', specialties: ['potato', 'wheat', 'mustard', 'bajra'] },
  { id: 'varanasi', name: 'Varanasi', state: 'Uttar Pradesh', mandi: 'Paharia Krishi Mandi', lat: 25.3176, lng: 82.9739, region: 'North India', specialties: ['rice', 'wheat', 'brinjal', 'tomato'] },
  { id: 'meerut', name: 'Meerut', state: 'Uttar Pradesh', mandi: 'Naveen Mandi Meerut', lat: 28.9845, lng: 77.7064, region: 'North India', specialties: ['sugarcane', 'wheat', 'potato', 'mango'] },

  // Uttarakhand
  { id: 'udham-singh-nagar', name: 'Udham Singh Nagar (Rudrapur)', state: 'Uttarakhand', mandi: 'Rudrapur Terai Mandi', lat: 28.9750, lng: 79.3990, region: 'North India', specialties: ['rice', 'wheat', 'sugarcane', 'soybean'] },
  { id: 'dehradun', name: 'Dehradun', state: 'Uttarakhand', mandi: 'Niranjanpur Sabzi Mandi', lat: 30.3165, lng: 78.0322, region: 'North India', specialties: ['rice', 'ginger', 'potato', 'tomato'] },

  // West Bengal
  { id: 'hooghly', name: 'Hooghly', state: 'West Bengal', mandi: 'Sheoraphuli & Tarakeswar Mandi', lat: 22.8963, lng: 88.2461, region: 'East India', specialties: ['potato', 'rice', 'brinjal', 'cabbage'] },
  { id: 'bardhaman', name: 'Purba Bardhaman', state: 'West Bengal', mandi: 'Bardhaman Rice Bowl APMC', lat: 23.2324, lng: 87.8615, region: 'East India', specialties: ['rice', 'potato', 'mustard', 'okra'] },
  { id: 'siliguri', name: 'Siliguri (Darjeeling)', state: 'West Bengal', mandi: 'Siliguri Regulated Market', lat: 26.7271, lng: 88.3953, region: 'East India', specialties: ['ginger', 'cardamom', 'cabbage', 'potato'] },
];

export const DISTRICT_MAP: Record<string, District> = Object.fromEntries(
  DISTRICTS.map((d) => [d.id, d])
);

export const INDIAN_STATES: string[] = Array.from(
  new Set(DISTRICTS.map((d) => d.state))
).sort((a, b) => a.localeCompare(b));

export const DISTRICTS_BY_STATE: Record<string, District[]> = INDIAN_STATES.reduce(
  (acc, state) => {
    acc[state] = DISTRICTS.filter((d) => d.state === state);
    return acc;
  },
  {} as Record<string, District[]>
);

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}
