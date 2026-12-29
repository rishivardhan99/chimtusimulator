import {
  AchievementDef,
  AreaId,
  DogCosmetics,
  ProgressionCategory,
} from '../types/game';

export const AREA_DISPLAY_NAMES: Record<AreaId, string> = {
  colony: 'Shanti Residential Colony',
  chai_bandi: 'Raju Bhai Chai Bandi',
  chicken_centre: 'Babu Broiler Chicken Centre',
  market: 'Sabzi & Fruit Market',
  main_road: 'MG Bazaar Main Road',
  park: 'Gully Park & Open Grounds',
};

export const RANKS = [
  { minRep: 0, title: 'Good Boy' },
  { minRep: 65, title: 'Local Trouble Maker' },
  { minRep: 160, title: 'Neighbourhood Menace' },
  { minRep: 300, title: 'Street Legend' },
  { minRep: 480, title: 'King of Chintupuram' },
];

export function getRankForRep(rep: number): { title: string; nextRep: number } {
  let current = RANKS[0];
  let nextRep = RANKS[1].minRep;
  for (let i = 0; i < RANKS.length; i++) {
    if (rep >= RANKS[i].minRep) {
      current = RANKS[i];
      nextRep = RANKS[i + 1]?.minRep ?? current.minRep;
    }
  }
  return { title: current.title, nextRep };
}

export const COAT_OPTIONS: {
  id: DogCosmetics['coatId'];
  label: string;
  unlockRep: number;
  bodyHex: string;
  bellyHex: string;
}[] = [
  { id: 'classic_tan', label: 'Desi Street Tan', unlockRep: 0, bodyHex: '#c67c3b', bellyHex: '#f0cf9e' },
  { id: 'biscuit_brown', label: 'Parle-G Biscuit', unlockRep: 45, bodyHex: '#b36b32', bellyHex: '#eed3ab' },
  { id: 'kaalu_patch', label: 'Kaalu Tuxedo', unlockRep: 110, bodyHex: '#3c3431', bellyHex: '#d7b999' },
  { id: 'golden_chai', label: 'Masala Chai Gold', unlockRep: 210, bodyHex: '#d99b38', bellyHex: '#fff0c2' },
  { id: 'monsoon_ash', label: 'Monsoon Silver', unlockRep: 340, bodyHex: '#8d8b8a', bellyHex: '#e6dfd3' },
];

export const COLLAR_OPTIONS: {
  id: DogCosmetics['collarId'];
  label: string;
  unlockRep: number;
  hex: string;
}[] = [
  { id: 'none', label: 'Free Street Neck', unlockRep: 0, hex: '#888888' },
  { id: 'red_desi', label: 'Red Colony Belt', unlockRep: 30, hex: '#d32f2f' },
  { id: 'turmeric_bandana', label: 'Turmeric Bandana', unlockRep: 90, hex: '#f5a623' },
  { id: 'chai_tag', label: 'Raju VIP Brass Tag', unlockRep: 175, hex: '#d4af37' },
  { id: 'royal_crown', label: 'Marigold Collar', unlockRep: 400, hex: '#ff8f00' },
];

export const HAT_OPTIONS: {
  id: DogCosmetics['hatId'];
  label: string;
  unlockRep: number;
  hex: string;
}[] = [
  { id: 'none', label: 'Bare Fluffy Ears', unlockRep: 0, hex: '#999999' },
  { id: 'topi_cap', label: 'Gully Cricketer Cap', unlockRep: 80, hex: '#1976d2' },
  { id: 'flower_garland', label: 'Park Daisy Crown', unlockRep: 190, hex: '#fbc02d' },
  { id: 'officer_hat', label: 'Chief Happiness Officer', unlockRep: 320, hex: '#5d4037' },
];

export const SLEEP_POSE_OPTIONS: {
  id: DogCosmetics['sleepPoseId'];
  label: string;
  unlockRep: number;
}[] = [
  { id: 'curl', label: 'Classic Colony Curl', unlockRep: 0 },
  { id: 'belly_up', label: 'Sunlit Belly Up', unlockRep: 120 },
  { id: 'king_stretch', label: 'Royal Doorway Stretch', unlockRep: 260 },
];

export const PROGRESSION_CATEGORY_LABELS: Record<
  ProgressionCategory,
  { label: string; color: string; emoji: string }
> = {
  mischief: { label: 'Mischief', color: '#e65100', emoji: '🦴' },
  friendship: { label: 'Friendship', color: '#c2185b', emoji: '💛' },
  exploration: { label: 'Exploration', color: '#2e7d32', emoji: '🗺️' },
  helping: { label: 'Helping', color: '#0277bd', emoji: '🤝' },
  collecting: { label: 'Collecting', color: '#f9a825', emoji: '👡' },
  challenges: { label: 'Challenges', color: '#6a1b9a', emoji: '🏆' },
};

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'chicken_criminal',
    title: 'Chicken Criminal',
    description: 'Successfully liberated chicken right past Babu Broiler.',
    icon: '🍗',
    category: 'mischief',
  },
  {
    id: 'slipper_thief',
    title: 'Professional Slipper Thief',
    description: 'Confiscated and relocated colony chappals without remorse.',
    icon: '👡',
    category: 'collecting',
  },
  {
    id: 'trash_raider',
    title: 'Midnight Buffet VIP',
    description: 'Raided roadside dustbins like a gourmet food critic.',
    icon: '🗑️',
    category: 'exploration',
  },
  {
    id: 'certified_menace',
    title: 'Certified Colony Menace',
    description: 'Sent buckets, tea cups, and baskets flying across Chintupuram.',
    icon: '🪣',
    category: 'mischief',
  },
  {
    id: 'watchman_enemy',
    title: 'Watchman Enemy No. 1',
    description: 'Outran Watchman Ramu while whistling remained optional.',
    icon: '🚨',
    category: 'challenges',
  },
  {
    id: 'zero_bark_chaos',
    title: 'Zero Bark, Maximum Chaos',
    description: 'Blocked or confused neighbourhood traffic completely peacefully.',
    icon: '🛺',
    category: 'mischief',
  },
  {
    id: 'cat_approved',
    title: 'Unlikely Feline Tolerance',
    description: 'Passed Billi Rani’s cleverness test. Do not make it weird.',
    icon: '🐈',
    category: 'friendship',
  },
  {
    id: 'pack_diplomat',
    title: 'Four-Legged Union Leader',
    description: 'Befriended local street dogs into your walking squad.',
    icon: '🐾',
    category: 'friendship',
  },
  {
    id: 'unbothered_napper',
    title: 'The Unbothered Dog',
    description: 'Took glorious power naps in wildly inconvenient places.',
    icon: '😴',
    category: 'exploration',
  },
  {
    id: 'tomato_ipl',
    title: 'Vegetable Market IPL',
    description: 'Turned Sabzi Mandi produce baskets into rolling street cricket.',
    icon: '🍅',
    category: 'mischief',
  },
  {
    id: 'gully_champion',
    title: 'Gully Sprint Champion',
    description: 'Won the friendly Gully Park Dog Race fair and square.',
    icon: '🏁',
    category: 'challenges',
  },
  {
    id: 'good_boy_verified',
    title: 'Tiffin Hero (Minimal Nibbles)',
    description: 'Returned a dropped lunchbox instead of inhaling it.',
    icon: '🥡',
    category: 'helping',
  },
  {
    id: 'gully_king',
    title: 'King of Chintupuram',
    description: 'Officially appointed Chief Happiness Officer of Chintupuram!',
    icon: '👑',
    category: 'challenges',
  },
];

// =========================================================================
// CHARACTER PERSONALITIES & SCRIPTED COMEDY DIALOGUE
// =========================================================================

export const RAJU_LINES = {
  firstMeeting: 'Arrey! Nuvvena Chintu? Tea kaadu ra, biscuit ista.',
  secondVisit: 'Welcome back, CEO of free snacks.',
  biscuitTheft: 'Chintu! Jar lo biscuit undi, nee family property kaadu!',
  caught: 'Chai free kaadu ra! Running ki matram olympics lo gold medal istaru neeku.',
  threeThefts: 'Na shop ki customers kanna nee visits ekkuva aipoyayi.',
  afterFeeding: 'Good boy. At least okkadaina na shop ki loyalty chupistunnadu.',
  sleepingOutside: 'Rent pay cheyyakapoyina, best table matram reserve chesukuntadu.',
  rivalDog: 'Chintu, nee territory lo competition vachindi. IPO release cheyyala?',
  customerBanterStart: 'Bhai, tumhari dukaan mein dog management kaun karta hai?',
  customerBanterReply: 'Salary deta hoon kya usko?!',
  upiChase: 'ARRE CHINTU! UPI KARKE JAA!',
  general: [
    'Special cardamom chai ready! Parle-G strictly under supervision!',
    'Arrey, customer table lo kurchoni judgement ivvaku ra Chintu.',
    'Aaj dhoop zyada hai, take one afternoon nap near the counter.',
  ],
};

export const BABU_LINES = {
  firstEncounter: 'Arrey! Ee kukka customer aa, inspector aa?',
  stealingChicken: 'AYYYY! NAA CHICKEN!',
  chasing: 'STOP! THAT CHICKEN HAS A FAMILY!',
  escaped: 'Next time CCTV install chestha... Wait, already undi!',
  returned: 'NEEVU ENDHUKU MALLI VACHAV?',
  decoyPrompt: 'Ippudu ra babu... special chicken.',
  decoySpring: 'HAHA! EMPTY PLATE! ... WAIT. WHY ARE YOU STILL HAPPY?',
  otherDogStole: 'First dog, now another dog? Nenu dog shelter open chesana?!',
  peaceful: 'At least ee roju nannu bankrupt cheyyaledu.',
  general: [
    'Fresh Sunday chicken! Strictly two eyes watching this counter!',
    'Chintu, counter line cross cheyyaku—only smell allowed!',
    'Zero discounts for four-legged influencers!',
  ],
};

export const RAMU_LINES = {
  firstEncounter: 'STOP! Colony lo entry permission unda?',
  approaching: 'Badge ekkada? ID card ekkada?',
  sneakingPast: 'Nenu chusana? Leda naaku kanipinchinda?',
  seesSlipper: 'Ee colony lo chorlu unnaru... kaani okkadiki kuda shoes levu.',
  chasing: 'STOP RIGHT THERE! NAA SHIFT COMPLETE AVVADAM MUNDE!',
  exhausted: 'Na job description lo dog running include cheyyaledu.',
  repeatedEscapes: 'Chintu... manam settlement ki veldhama?',
  sittingBeside: 'Security guard nenu. Security breach nuvvu. Friends ayipoyama?',
  general: [
    'Whistle ready. Torch ready. Zero crimes detected since 4 PM.',
    'Flower garden strictly VIP only—no paw prints!',
    'Shanti Colony security: mild confusion, maximum enthusiasm.',
  ],
};

export const BILLI_LINES = {
  firstEncounter: 'Hello, ground-level creature.',
  chintuBarks: 'Volume penchu. Confidence automatic ga raadhu.',
  chintuClimbs: 'Nee legs ki subscription leda?',
  chasing: 'Again? Daily cardio nenu free ga provide chestunna.',
  distracted: 'Excellent. Another thought has left the room.',
  chintuSits: 'Finally. Silence. Civilization returns.',
  befriended: "Fine. You're acceptable. Don't make it weird.",
  stealsFish: 'While you were staring at a tomato, I took dinner. Amateur.',
  general: [
    'I observe from above. You chase your own tail.',
    'Ten out of ten posture. Two out of ten impulse control.',
    'Try using all three brain cells before jumping next time.',
  ],
};

export const MUNNA_LINES = {
  missingBall: 'Chintu! Naa ball teesukura!',
  returnedBall: 'Amma! Chintu nannu kanna responsible!',
  slipperStolen: 'Chintu, adi toy kaadu ra!',
  liesDown: 'Look Amma, Chintu is buffering.',
  chasingTomato: 'Catch that runaway tomato! Six runs if it crosses the road!',
  general: [
    'Throw a ball, fetch a ball—best evening ever!',
    'Uncle, can Chintu join our gully cricket team as fielder?',
    'Look how fast his tail goes when he finds snacks!',
  ],
};

export const LAKSHMI_LINES = {
  grazing: 'Traffic antha temporary. Grazing is permanent.',
  barkedAt: 'Child, breathe.',
  honkingTraffic: 'I have achieved inner peace. They have not.',
  sitBeside: 'Welcome to the zero-stress zone.',
  movingCalmly: 'Ah, fresh banana leaf. Time to relocate my meditation.',
  general: [
    'The horn is temporary. The grass is eternal.',
    'Why rush when tomorrow is also on MG Bazaar?',
  ],
};

export const PAVAN_LINES = {
  meter: 'Meter on cheyyala? Nee tail speed ki discount undi.',
  approaching: 'Passenger aa? Destination Gully Park aa?',
  sleepingNear: 'Bro, vehicle rent ki teesukunnava?',
  suddenRun: 'Arrey! At least indicator ivvu!',
  cowBlock: 'Madam Lakshmi! Park gate kaadu, runway block chesavu!',
  general: [
    'Petrol price high, auto speed moderate, Chintu morale infinite!',
    'MG Bazaar Express—honk only on birthdays and stray coconuts.',
  ],
};

export const AUNTY_BANTER_PAIRS: [string, string][] = [
  [
    'Rama, mana colony lo kottha kukka vachindanta.',
    'Kottha kukka kaadu, idi already mana property kanna ekkuva area occupy chesindi.',
  ],
  [
    'Chintu morning milk packet inspection chestunnadu again!',
    'Inspection kaadu sister, quality audit department from Gully Park.',
  ],
  [
    'Did you keep your Kolhapuri chappal outside the gate?',
    'Ayyo no! Let me check before Chintu starts a museum!',
  ],
];

export const AUNTY_CUTE_LINE = 'Aww, entha cute ga undi!';
export const AUNTY_SLIPPER_LINE = 'AYYO! NAA CHAPPAL!';

export const VENDOR_LINES = {
  tomatoScatter: 'AYYAYYAYYO! NAA TOMATOES!',
  coconutRoll: 'Wait! Coconut bowling tournament evaru start chesaru?!',
  basketTip: 'Plastic basket ki legs vachaya leda Chintu vachada?!',
  general: [
    'Fresh brinjals, shiny tomatoes—doggie nose distance please!',
    'Bananas Rs. 40 dozen, free entertainment by Chintu!',
  ],
};

export const PEDESTRIAN_FRIENDLY_LINES = [
  'Aww, good boy Chintu! Have a biscuit!',
  'Who is a handsome gully prince? Yes you are!',
  'Take this snack and pose for a cute photo!',
];

export const PEDESTRIAN_ANNOYED_LINES = [
  'Arrey babu, watch the clean shoes!',
  'Wait—why is everyone running?!',
  'Chintu! That puddle splash got my kurta!',
];

export const COMEDY_NOTIFICATIONS = {
  crumbFelony: {
    title: 'CHINTU HAS COMMITTED A CRUMB FELONY.',
    body: 'Security camera footage shows four paws and zero hesitation.',
  },
  rajuFaith: {
    title: 'RAJU BHAI HAS LOST FAITH IN HUMANITY.',
    body: 'He still slid an extra biscuit near the stool.',
  },
  ramuCareer: {
    title: 'WATCHMAN RAMU IS RECONSIDERING HIS CAREER.',
    body: 'Whistle proficiency: 10/10. Cardio endurance: 2/10.',
  },
  slipperInvestigation: {
    title: 'THE COLONY IS CURRENTLY UNDER SLIPPER INVESTIGATION.',
    body: 'Shanti Colony has formed an emergency Left-Foot Committee.',
  },
  newFriendship: {
    title: 'NEW FRIENDSHIP: ONE DOG, TWO BRAIN CELLS.',
    body: 'Pack loyalty increased! Nobody remembers why they were barking.',
  },
  perfectNap: {
    title: 'YOU HAVE DISCOVERED: THE PERFECT NAP SPOT.',
    body: 'Guaranteed to mildly inconvenience at least two adults.',
  },
};

export const PICKUP_QUIPS: string[] = [
  'Acquired safely in mouth. Legally ambiguous.',
  'Chintu Logistics guarantees express tail-wag delivery.',
  'Smells 10/10. Ownership disputed.',
  'Zero pockets, unlimited mouth storage.',
];
