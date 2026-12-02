// Every word the page says. The jokes live here.

export interface Persona {
  name: string;
  bio: string;
  santa?: boolean;
  tall?: boolean;
}

export const PERSONAS: Persona[] = [
  { name: 'Kevin from Accounting', bio: 'Lost a bet. The bet was about this.' },
  { name: 'Brenda, Head of HR', bio: 'Would like a word with whoever knitted this.' },
  { name: 'Intern #4', bio: 'Unpaid. The sweater is the payment.' },
  { name: 'Dave', bio: 'Thought this was the bake sale.' },
  { name: 'Your Ex', bio: 'Doing great, actually. Never better.' },
  { name: "The CEO's Nephew", bio: 'Senior Vice President of Sweaters since Tuesday.' },
  { name: 'Santa (off duty)', bio: 'Contractually forbidden to say the catchphrase.', santa: true },
  { name: 'Dr. Patel, DDS', bio: 'Here against medical advice.' },
  { name: "Linda's New Boyfriend", bio: 'Trying very hard. Everyone can tell.' },
  { name: 'Greg, 2nd Place Last Year', bio: 'Has not let it go.' },
  { name: 'A Tall Child', bio: 'Possibly two kids in one sweater. Unconfirmed.', tall: true },
  { name: 'Agnes from Book Club', bio: 'Has not read the book. Has opinions.' },
  { name: 'Coach Miller', bio: 'This is his gym. He wants it back by nine.' },
  { name: 'The Understudy', bio: 'The real model saw the sweater and left.' },
];

export const SWEATER_A = [
  'Regret',
  'Static',
  'Festive Lawsuit',
  'Beige Alert',
  'Polyester Fever',
  'The Tinsel Incident',
  'Yarn Crime',
  'Silent Fright',
  'The Itchening',
  "Grandma's Revenge",
  'Seasonal Affect',
  'Clearance Bin',
  'Fire Hazard',
  'Mild Concern',
  'Dry Clean Never',
];

export const SWEATER_B = [
  'in Acrylic',
  'Vol. 3',
  "(Director's Cut)",
  'No. 5',
  'After Dark',
  'Deluxe',
  'for Him, Unfortunately',
  '2: Electric Boogaloo',
  'with Extra Sleeve',
  ', Limited Edition of 40,000',
  ', Home Edition',
  'but Louder',
  ', Unplugged',
];

export const FIBRES = [
  'static electricity',
  'regret',
  'cat hair',
  'tinsel dust',
  'unresolved family tension',
  'glitter (permanent)',
  'leftover yarn from 1987',
  'good intentions',
  'mystery fibre',
  'fruitcake crumbs',
  'pure spite',
];

export const CARE = [
  'Do not wash. Do not iron. Do not wear.',
  'Machine wash cold. Apologise to the machine.',
  'Dry clean only. They will refuse.',
  'Keep away from open flame. And closed flame.',
  'Hand wash while crying.',
  'Store in a dark place. Leave it there.',
  'Tumble dry low. Expectations lower.',
];

export interface Slogan {
  lines: string[];
  typo?: boolean;
}

// Lines are knitted with a 3 by 5 stitch font, 9 letters at most.
export const SLOGANS: Slogan[] = [
  { lines: ['MERRY', 'CHRISMAS'], typo: true },
  { lines: ['FELIZ', 'NAVIDUH'], typo: true },
  { lines: ['SEASONS', 'GREATINGS'], typo: true },
  { lines: ['HO HO', 'NO'] },
  { lines: ['I TRIED'] },
  { lines: ['MADE WITH', 'SPITE'] },
  { lines: ['XMAS', 'LOADING'] },
  { lines: ['VERY', 'ITCHY'] },
  { lines: ['HELP ME'] },
  { lines: ['GRANDMA', 'KNOWS'] },
  { lines: ['SILENT', 'FRIGHT'] },
  { lines: ['OH DEER'] },
  { lines: ['YULE', 'REGRET'] },
  { lines: ['SLEIGH', 'ALL DAY'] },
  { lines: ['ELF', 'ESTEEM'] },
  { lines: ['THIS SIDE', 'UP?'] },
];

export const FEATURE_LABEL: Record<string, string> = {
  lights: 'working lights, batteries in sleeve',
  pompoms: 'load-bearing pom-poms',
  tinsel: 'tinsel fringe',
  googly: 'googly eyes',
  nose: '3D nose',
  bells: 'bells that cannot be silenced',
  oddsleeve: 'ran out of yarn',
  longsleeve: 'one sleeve, too many centimetres',
  typo: 'hand-knitted typo',
};

export const TICKER = [
  'BREAKING: local man discovers sleeve has no exit',
  "Critics call this year's collection 'legally a blanket'",
  'Bake sale to follow in Hall A. Bring your own plate',
  'Lost: one glove, one dignity. Ask at the front desk',
  'Experts confirm sweater is visible from space. Space has complained',
  'Weather: 100% chance of static',
  'Reminder: the gym must be cleared by 9 p.m. for badminton',
  'Markets: wool up, taste down',
  "Fire marshal is 'monitoring the tinsel situation'",
  'Chairman Meow denies bribery claims involving tuna',
  'Owner of the grey hatchback: your lights are on',
  'Uncle Gary has now asked four times about the bake sale',
  'This broadcast is sponsored by Itch-B-Gone, the cream that tries',
  'Grandma would like everyone to know there is soup',
  'The snow machine is on loan from the drama club. It is stuck on',
];

export const TRIP_LINES = [
  'Nobody saw that. Everybody saw that.',
  'The runway has been reported to the council.',
  'A classic move. Milan will copy it by spring.',
  'Shoelaces: 1. Fashion: 0.',
];

export const TPOSE_LINE = 'Pose animation failed to load. Please enjoy this default.';

export const TOMATO_MODEL = [
  'Direct hit. The sweater looks the same.',
  'Tomato absorbed. The acrylic feels nothing.',
  'Honestly, that is an improvement.',
  'Security has been called. Security is Grandma.',
  'The stain matches. Nobody will know.',
];

export const TOMATO_JUDGE = [
  'Grandma: "I know your mother."',
  'Chairman Meow has written down your address.',
  'Uncle Gary: "Finally, something to eat."',
];

export const TOMATO_MISS = [
  'Missed. The janitor sighs.',
  'The gym floor will remember this.',
  'A tomato dies for nothing.',
  'Coach Miller is going to notice that.',
];

export const IDLE = [
  ['knitting', 'counting stitches', 'offering soup', 'humming'],
  ['ignoring everyone', 'cleaning a paw', 'staring at the glass', 'plotting'],
  ['checking his watch', 'sighing', 'asking about the bake sale', 'looking for the exit'],
];

export const GRANDMA_LINES = {
  generic: [
    'Lovely. I knitted one just like it for your cousin. He never wears it.',
    'Very warm. You look thin. Eat something.',
    'In my day this was called formal wear.',
    'Is that acrylic? I will pray for you. Ten.',
    'Beautiful. Now stand up straight.',
    'I give everything a ten. Ask the cat.',
    'Who made this? I only want to talk.',
    'Wear it to church. Let them see.',
  ],
  oddsleeve: [
    'The sleeve is a different colour. That is called character.',
    'I also ran out of yarn once. 1987. We do not speak of it.',
  ],
  typo: ['The spelling is fine. I knitted it without my glasses.'],
  lights: ['It has lights. Like a small, itchy city.'],
  longsleeve: ['You will grow into the sleeve.'],
  pompoms: ['Eleven. The pom-poms are load bearing.'],
  bells: ['With the bells I always know where you are.'],
  googly: ['It is looking at me. I like the company.'],
  nose: ['A nose on a sweater. Finally, something practical.'],
  tinsel: ['Tinsel. We had that in 1974. It is the same tinsel.'],
} as const;

export type CatLine = readonly [score: string, n: number, line: string];

export const CAT_LINES: Record<string, readonly CatLine[]> = {
  generic: [
    ['🐟', 5, 'There is no fish on it. Wrote down a fish anyway.'],
    ['-2', -2, 'Smells like dog.'],
    ['7', 7, 'Looks warm. I will sleep on it. Then I will destroy it.'],
    ['meow', 4, 'The judge was asked to use numbers. The judge declined.'],
    ['3', 3, 'I have coughed up better.'],
    ['9', 9, 'The loose thread. I need the loose thread.'],
    ['zzz', 0, 'The judge slept through this one.'],
    ['6', 6, 'Would sit on it while you are still wearing it.'],
    ['0', 0, 'It did not feed me at 4 a.m. Zero.'],
  ],
  tinsel: [['10', 10, 'TINSEL. I will eat it. I will regret it. Ten.']],
  bells: [['1', 1, 'Bells. I had a collar like that once. Never again.']],
  pompoms: [['8', 8, 'Small round things. I must knock them off.']],
  googly: [['2', 2, 'It blinked first. I do not trust it.']],
  lights: [['5', 5, 'Is it the red dot? It is not the red dot.']],
  cat: [['10', 10, 'Finally, some representation.']],
  fishbone: [['10', 10, 'A light snack. Ten.']],
  reindeer: [['4', 4, 'Too many legs to chase. Four.']],
};

export type UncleLine = readonly [n: number, line: string];

export const UNCLE_LINES: Record<string, readonly UncleLine[]> = {
  generic: [
    [2, 'I drove two hours for this.'],
    [1, 'In my day we had one sweater. It was brown. We shared it.'],
    [3, 'Is the bake sale open yet?'],
    [2, 'My eyes.'],
    [1, 'I have seen wallpaper with more dignity.'],
    [4, 'Not the worst thing I have seen today. I have seen the car park.'],
    [2, 'Whoever made this owes me an apology and a sandwich.'],
    [3, 'Fine. It is a sweater. Next.'],
    [1, 'I fought in no wars for this.'],
  ],
  lights: [[1, 'It is plugged in. A sweater. Plugged in.']],
  typo: [[1, 'There is a spelling mistake. Knitted. That took someone weeks.']],
  oddsleeve: [[2, 'One sleeve gave up. I respect that sleeve.']],
  longsleeve: [[2, 'Where is his hand? Has anyone seen his hand?']],
  bells: [[1, 'The jingling. Make it stop.']],
  googly: [[2, 'It is staring at me. Tell it to stop.']],
  reindeer: [[2, 'That reindeer has five legs. I counted twice.']],
  wifi: [[3, 'Does it at least have the password on it?']],
  snowman: [[2, 'The snowman is melting. I know how he feels.']],
  dino: [[3, 'A dinosaur in a hat. Sure. Why not. Nothing matters.']],
};

export const VERDICTS: readonly (readonly [min: number, text: string])[] = [
  [22, 'Legally a hazard. Champion material.'],
  [18, 'A crime against wool. The crowd loves it.'],
  [14, 'Ugly, with effort. Respect.'],
  [-99, 'Suspiciously tasteful. Under investigation.'],
];
