import { AchievementDef } from '../types/game';

export interface RankDef {
  title: string;
  minRep: number;
}

export const RANKS: RankDef[] = [
  { title: 'Good Boy', minRep: 0 },
  { title: 'Local Trouble Maker', minRep: 60 },
  { title: 'Neighbourhood Menace', minRep: 150 },
  { title: 'Street Legend', minRep: 280 },
  { title: 'King of Chintupuram', minRep: 420 },
];

export function getRankForRep(rep: number): { title: string; nextRep: number } {
  let current = RANKS[0];
  let nextRep = RANKS[1].minRep;
  for (let i = 0; i < RANKS.length; i++) {
    if (rep >= RANKS[i].minRep) {
      current = RANKS[i];
      nextRep = RANKS[i + 1]?.minRep ?? RANKS[i].minRep;
    }
  }
  return { title: current.title, nextRep };
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'chicken_criminal',
    title: 'Chicken Criminal',
    description: 'Stole fresh chicken straight off Babu Broiler’s counter.',
    icon: '🍗',
  },
  {
    id: 'slipper_thief',
    title: 'Professional Slipper Thief',
    description: 'Collected at least 2 innocent chappals from Shanti Colony.',
    icon: '🩴',
  },
  {
    id: 'trash_raider',
    title: 'Trash Baron',
    description: 'Raided and tipped over 3 street trash cans.',
    icon: '🗑️',
  },
  {
    id: 'certified_menace',
    title: 'Certified Menace',
    description: 'Knocked over 5 buckets, bottles, or street props.',
    icon: '🪣',
  },
  {
    id: 'watchman_enemy',
    title: 'Watchman Enemy No. 1',
    description: 'Outran Watchman Ramu or an angry shopkeeper.',
    icon: '🚨',
  },
  {
    id: 'pack_leader',
    title: 'Street Pack Father',
    description: 'Courted a neighbourhood dog and welcomed little pup Chotu!',
    icon: '🐾',
  },
  {
    id: 'unbothered_dog',
    title: 'The Unbothered Dog',
    description: 'Took a peaceful nap right in the middle of Chintupuram.',
    icon: '😴',
  },
  {
    id: 'zero_bark_chaos',
    title: 'Zero Bark, Maximum Chaos',
    description: 'Stopped an auto-rickshaw in its tracks for a loud honk!',
    icon: '🛺',
  },
  {
    id: 'gully_king',
    title: 'King of Chintupuram',
    description: 'Reached the highest street reputation rank!',
    icon: '👑',
  },
];

export const COAT_OPTIONS = [
  { id: 'classic_tan', label: 'Classic Desi Tan', color: '#c87d3b', unlockRep: 0 },
  { id: 'biscuit_brown', label: 'Parle Biscuit', color: '#b5672c', unlockRep: 60 },
  { id: 'kaalu_patch', label: 'Street Bandit Dark', color: '#5c4033', unlockRep: 150 },
  { id: 'golden_chai', label: 'Golden Masala Chai', color: '#e09f3e', unlockRep: 280 },
] as const;

export const COLLAR_OPTIONS = [
  { id: 'none', label: 'Bare Neck (Free Spirit)', unlockRep: 0 },
  { id: 'red_desi', label: 'Red Gully Collar', unlockRep: 60 },
  { id: 'turmeric_bandana', label: 'Turmeric Hero Scarf', unlockRep: 150 },
  { id: 'royal_crown', label: 'Chintupuram Crown', unlockRep: 350 },
] as const;

export const SHOPKEEPER_LINES = {
  chickenSteal: [
    'Chicken ekkada poyindi?!',
    'Arrey! Malli nuvvena?!',
    'Ee kukka ni evaraina aapandra!',
    'Oy Chintu! My tandoori leg!!',
  ],
  alleySteal: [
    'OY! THAT WAS THE SPECIAL PLATTER!!',
    'HOW DID YOU GET BEHIND THE STALL?!',
    'COME BACK HERE YOU THIEF DOG!!',
  ],
  chaiSteal: [
    'Chintu, nuvvu maarava?!',
    'My Osmania biscuits!!',
    'Arrey! Don’t touch the jar!',
  ],
  chaiFriendly: [
    'Acha boy! Here, take a warm biscuit!',
    'Chintu baba, looking so handsome today!',
  ],
  watchman: [
    'Halt! Colony security alert!',
    'Ee kukka malli bucket paddindi!',
    'Stop right there, Chintu!',
  ],
  pedestrianStartled: [
    'Ayyo! Scared me!',
    'Arrey baba, go bark at the cat!',
    'Chintu! Mind your manners!',
  ],
  pedestrianPet: [
    'Good boy Chintu! Here, have a snack!',
    'Arey waah, tail wagging full speed!',
  ],
  autoHonk: [
    'PEEP-PEEP! Side jarugamma!',
    'Arrey kukka! Road is not your bed!',
  ],
  ankleBite: [
    'OWWW!! MY ANKLE!!',
    'AYYO! THIS DOG HAS SHARP TEETH!!',
  ],
  territoryMark: [
    'HEY!! NOT ON MY POLE!!',
    'Chintu!! Have some shame!!',
  ],
  bikerPanic: [
    'AYYO!! WHY IS THIS DOG CHASING MY SCOOTER?!',
    'WHOA!! STOP BARKING AT MY TIRES!!',
    'MAMA MIA! CHINTU IS GAINING ON ME!!',
  ],
  biscuitToss: [
    'Catch this biscuit, Chintu!',
    'Here you go, good boy! Catch!',
    'Arey cute doggy, take a Parle treat!',
  ],
  humanBeatDog: [
    'TAKE THAT! THIEF DOG!!',
    'STAY AWAY FROM MY SHOP!!',
    'WHOOSH! *SWAT*',
  ],
  grumpyBlocked: [
    'Side hat ja! Blocking the footpath!',
    'Arrey dog, move! Late for office!',
    'Don’t chew my shoes, move aside!',
    'Go play in Gully Park, shoo!',
  ],
  dogStopped: [
    '*Sniffs Chintu curiously*',
    'Woof? Who’s a new guy on my block?',
    'Borf! Watch where you’re sniffing!',
  ],
};

export const STREET_SCENE_LINES = {
  cowRoadblock: [
    'MOOO! Sunlight feels nicest right on the yellow road line.',
    'Lakshmi the Cow declared MG Bazaar Road a "Zero Traffic Yoga Zone"!',
    'Auto Drivers: "Amma Lakshmi please! My passengers have a train to catch!"',
  ],
  droppedOrder: [
    'Biker hit a pothole and launched a hot Tandoori Chicken onto MG Road!',
    'Free Swiggy-drop! Every dog in Chintupuram smelled that gravy!',
  ],
  biscuitRain: [
    'Festival Mood! Friendly Aunties are raining Parle-G biscuits on the street!',
    'Biscuit Bonanza! Snatch the flying treats before the stray pack eats them!',
  ],
  catRoast: [
    'Billi Rani: "Four legs, zero climbing skills. Stay mad, Chintu."',
    'Ginger Paws: "Imagine sweating in the sun while I own this bench."',
    'Street Cat: "Pspsps this—chase me off my throne if you dare!"',
  ],
  babuMonologue: [
    'Babu Bhai: "Four legs missing since 9 AM... AM I RUNNING A CHARITY?!"',
    'Babu Bhai: "If that brown kukka shows his nose here again, I am joining a monastery!"',
  ],
  napRoast: [
    'Pedestrian: "Look at him napping on the footpath like he pays property tax."',
    'Raju Bhai: "Free AC breeze, free biscuit—Chintu lives better than all of us."',
  ],
  monsoonComedy: [
    'Monsoon Alert! Shake wet fur (5) near humans for maximum chaos!',
  ],
};
