// Mergen OS - Virality Psychology & 50+ Hook Library (Agenda 2 / R2.1 - R2.5)
// 8 core narrative frameworks, 64 validated hook archetypes, 10-run anti-repetition memory,
// 12-15s cliff curiosity reset re-hooks, save-for-later anchors, and social identity CTAs.

const NARRATIVE_FRAMEWORKS = {
  PAS: 'Problem-Agitation-Solution',
  BAB: 'Before-After-Bridge',
  Mythbuster: 'Mythbuster',
  DataShock: 'Data Shock',
  MysteryBox: 'Mystery Box',
  Contrast: 'Contrast (Pro vs Amateur)',
  SecretClub: 'Secret Club (Information Asymmetry)',
  Challenge: 'Challenge / POV'
};

const FRAMEWORK_KEYS = [
  'PAS',
  'BAB',
  'Mythbuster',
  'DataShock',
  'MysteryBox',
  'Contrast',
  'SecretClub',
  'Challenge'
];

// 64 Validated, High-Converting Hook Archetypes (8 per framework)
const HOOKS = [
  // 1. Problem-Agitation-Solution (PAS)
  {
    id: 'PAS_01',
    framework: 'PAS',
    pattern: "If you're still doing {X} manually, you are burning {Y} hours every single week.",
    example: "If you're still doing code reviews manually, you are burning 15 hours every single week.",
    emotional_driver: 'frustration_relief',
    tags: ['ai', 'automation', 'productivity', 'dev']
  },
  {
    id: 'PAS_02',
    framework: 'PAS',
    pattern: "The biggest bottleneck in your {niche} workflow is hiding right here.",
    example: "The biggest bottleneck in your video editing workflow is hiding right here.",
    emotional_driver: 'agitation_revelation',
    tags: ['workflow', 'video', 'creator', 'general']
  },
  {
    id: 'PAS_03',
    framework: 'PAS',
    pattern: "Most creators fail at {X} because of this one silent configuration mistake.",
    example: "Most creators fail at YouTube Shorts because of this one silent configuration mistake.",
    emotional_driver: 'fear_correction',
    tags: ['creator', 'growth', 'youtube', 'tiktok']
  },
  {
    id: 'PAS_04',
    framework: 'PAS',
    pattern: "Why does doing {X} in 2026 still feel 10x harder than it should be?",
    example: "Why does deploying local LLMs in 2026 still feel 10x harder than it should be?",
    emotional_driver: 'shared_pain',
    tags: ['ai', 'tech', 'devops', 'automation']
  },
  {
    id: 'PAS_05',
    framework: 'PAS',
    pattern: "Stop struggling with {X} — here is why your current stack is fundamentally broken.",
    example: "Stop struggling with API rate limits — here is why your current stack is fundamentally broken.",
    emotional_driver: 'urgency_reset',
    tags: ['dev', 'architecture', 'saas', 'ai']
  },
  {
    id: 'PAS_06',
    framework: 'PAS',
    pattern: "The painful truth about {X} that no influencer or course will warn you about.",
    example: "The painful truth about crypto trading bots that no influencer will warn you about.",
    emotional_driver: 'disillusionment_cure',
    tags: ['crypto', 'finance', 'trading', 'ai']
  },
  {
    id: 'PAS_07',
    framework: 'PAS',
    pattern: "You are one bad setting away from crashing your entire {X} pipeline.",
    example: "You are one bad setting away from crashing your entire database migration pipeline.",
    emotional_driver: 'catastrophic_prevention',
    tags: ['devops', 'security', 'data', 'cloud']
  },
  {
    id: 'PAS_08',
    framework: 'PAS',
    pattern: "Spending 4 hours on {X}? Watch this one-line fix eliminate the grind completely.",
    example: "Spending 4 hours on subtitle syncing? Watch this one-line fix eliminate the grind completely.",
    emotional_driver: 'instant_gratification',
    tags: ['productivity', 'hacks', 'automation', 'tools']
  },

  // 2. Before-After-Bridge (BAB)
  {
    id: 'BAB_01',
    framework: 'BAB',
    pattern: "This used to take an entire engineering team 3 days. Now it takes 14 seconds.",
    example: "This used to take an entire engineering team 3 days. Now it takes 14 seconds.",
    emotional_driver: 'extreme_contrast',
    tags: ['ai', 'dev', 'engineering', 'speed']
  },
  {
    id: 'BAB_02',
    framework: 'BAB',
    pattern: "Yesterday: 7 browser tabs and manual copy-pasting. Today: one autonomous agent.",
    example: "Yesterday: 7 browser tabs and manual copy-pasting. Today: one autonomous agent.",
    emotional_driver: 'workflow_evolution',
    tags: ['automation', 'agents', 'browser', 'ai']
  },
  {
    id: 'BAB_03',
    framework: 'BAB',
    pattern: "How I went from paying $500 a month on SaaS subscriptions to $0 with one local script.",
    example: "How I went from paying $500 a month on SaaS subscriptions to $0 with one local script.",
    emotional_driver: 'cost_elimination',
    tags: ['saas', 'local', 'opensource', 'finance']
  },
  {
    id: 'BAB_04',
    framework: 'BAB',
    pattern: "Look at this chaotic messy workflow before, and watch what happens in exactly one click.",
    example: "Look at this chaotic messy workflow before, and watch what happens in exactly one click.",
    emotional_driver: 'visual_transformation',
    tags: ['design', 'video', 'automation', 'tools']
  },
  {
    id: 'BAB_05',
    framework: 'BAB',
    pattern: "From zero to production deployed in 45 seconds: here is the exact transformation.",
    example: "From zero to production deployed in 45 seconds: here is the exact transformation.",
    emotional_driver: 'speed_velocity',
    tags: ['devops', 'cloud', 'deployment', 'coding']
  },
  {
    id: 'BAB_06',
    framework: 'BAB',
    pattern: "This one tweak turned an exhausting 2-hour daily chore into silent background automation.",
    example: "This one tweak turned an exhausting 2-hour daily chore into silent background automation.",
    emotional_driver: 'friction_collapse',
    tags: ['productivity', 'work', 'automation', 'agents']
  },
  {
    id: 'BAB_07',
    framework: 'BAB',
    pattern: "Three months ago my pipeline kept failing. Today it runs 1,000 tasks with zero errors.",
    example: "Three months ago my pipeline kept failing. Today it runs 1,000 tasks with zero errors.",
    emotional_driver: 'mastery_bridge',
    tags: ['engineering', 'systems', 'scale', 'qa']
  },
  {
    id: 'BAB_08',
    framework: 'BAB',
    pattern: "Before: 200 lines of spaghetti code. After: 3 lines of declarative config. Here's how.",
    example: "Before: 200 lines of spaghetti code. After: 3 lines of declarative config. Here's how.",
    emotional_driver: 'simplicity_elegance',
    tags: ['coding', 'clean_code', 'dev', 'refactor']
  },

  // 3. Mythbuster
  {
    id: 'MYTH_01',
    framework: 'Mythbuster',
    pattern: "Everyone thinks you need {X} to do {Y}. They are completely wrong.",
    example: "Everyone thinks you need an expensive cloud GPU to run deepseek. They are completely wrong.",
    emotional_driver: 'contrarian_truth',
    tags: ['ai', 'hardware', 'gpu', 'tech']
  },
  {
    id: 'MYTH_02',
    framework: 'Mythbuster',
    pattern: "Stop paying for {tool}. The free open-source alternative is actually faster.",
    example: "Stop paying for Midjourney. The free open-source alternative is actually faster.",
    emotional_driver: 'barrier_demolition',
    tags: ['opensource', 'free', 'ai', 'creative']
  },
  {
    id: 'MYTH_03',
    framework: 'Mythbuster',
    pattern: "The biggest lie tech influencers told you about AI automation this year.",
    example: "The biggest lie tech influencers told you about AI automation this year.",
    emotional_driver: 'skepticism_validation',
    tags: ['ai', 'trends', 'critique', 'truth']
  },
  {
    id: 'MYTH_04',
    framework: 'Mythbuster',
    pattern: "You do not need a computer science degree or 10,000 lines of code to build {X}.",
    example: "You do not need a computer science degree to build autonomous research agents.",
    emotional_driver: 'empowerment',
    tags: ['nocode', 'agents', 'learning', 'dev']
  },
  {
    id: 'MYTH_05',
    framework: 'Mythbuster',
    pattern: "Think {tool} is the fastest way to {X}? Run this benchmark and see for yourself.",
    example: "Think ChatGPT is the fastest way to extract JSON? Run this benchmark and see for yourself.",
    emotional_driver: 'empirical_shock',
    tags: ['benchmarks', 'performance', 'ai', 'models']
  },
  {
    id: 'MYTH_06',
    framework: 'Mythbuster',
    pattern: "Conventional wisdom says do {X}. The data proves doing the exact opposite wins every time.",
    example: "Conventional wisdom says post 5 times a day. The data proves doing the exact opposite wins.",
    emotional_driver: 'paradigm_inversion',
    tags: ['growth', 'strategy', 'data', 'algorithm']
  },
  {
    id: 'MYTH_07',
    framework: 'Mythbuster',
    pattern: "Don't fall for the hype: here is why 90% of AI wrapper apps are dead on arrival.",
    example: "Don't fall for the hype: here is why 90% of AI wrapper apps are dead on arrival.",
    emotional_driver: 'critical_clarity',
    tags: ['saas', 'startups', 'business', 'ai']
  },
  {
    id: 'MYTH_08',
    framework: 'Mythbuster',
    pattern: "People claim {X} is impossible on consumer hardware. Watch this prove them wrong.",
    example: "People claim 70B parameter models are impossible on consumer hardware. Watch this.",
    emotional_driver: 'boundary_break',
    tags: ['hardware', 'local_ai', 'optimization', 'nvidia']
  },

  // 4. Data Shock
  {
    id: 'DATA_01',
    framework: 'DataShock',
    pattern: "87% of developers have no idea this built-in terminal command exists.",
    example: "87% of developers have no idea this built-in terminal command exists.",
    emotional_driver: 'cognitive_gap',
    tags: ['cli', 'terminal', 'dev', 'shortcuts']
  },
  {
    id: 'DATA_02',
    framework: 'DataShock',
    pattern: "A massive $4.2M exploit just targeted {X} — here are the 3 lines to check right now.",
    example: "A massive $4.2M exploit just targeted smart contracts — here are the 3 lines to check right now.",
    emotional_driver: 'security_panic',
    tags: ['crypto', 'security', 'web3', 'exploit']
  },
  {
    id: 'DATA_03',
    framework: 'DataShock',
    pattern: "Only 1 in 1,000 builders know this hidden shortcut in {tool}.",
    example: "Only 1 in 1,000 builders know this hidden shortcut in VS Code.",
    emotional_driver: 'exclusivity',
    tags: ['productivity', 'coding', 'editor', 'tools']
  },
  {
    id: 'DATA_04',
    framework: 'DataShock',
    pattern: "This single configuration error costs businesses an average of $14,000 every month.",
    example: "This single cloud configuration error costs businesses an average of $14,000 every month.",
    emotional_driver: 'financial_loss_aversion',
    tags: ['cloud', 'aws', 'cost', 'infrastructure']
  },
  {
    id: 'DATA_05',
    framework: 'DataShock',
    pattern: "The Fear and Greed index just spiked to extreme territory — here is what the on-chain metrics show.",
    example: "The Fear and Greed index just spiked to 82 — here is what the on-chain metrics show.",
    emotional_driver: 'data_urgency',
    tags: ['crypto', 'markets', 'sentiment', 'btc']
  },
  {
    id: 'DATA_06',
    framework: 'DataShock',
    pattern: "93% of people are prompting AI models completely backwards. Look at the benchmark diff.",
    example: "93% of people are prompting AI models completely backwards. Look at the benchmark diff.",
    emotional_driver: 'competence_doubt',
    tags: ['prompting', 'ai', 'benchmarks', 'accuracy']
  },
  {
    id: 'DATA_07',
    framework: 'DataShock',
    pattern: "Less than 5% of creators utilize this metadata loop, but it drives 80% of viral reach.",
    example: "Less than 5% of creators utilize this metadata loop, but it drives 80% of viral reach.",
    emotional_driver: 'pareto_advantage',
    tags: ['algorithms', 'virality', 'growth', 'seo']
  },
  {
    id: 'DATA_08',
    framework: 'DataShock',
    pattern: "This 12-second script out-benchmarked a $2,000 enterprise pipeline by 340%.",
    example: "This 12-second script out-benchmarked a $2,000 enterprise pipeline by 340%.",
    emotional_driver: 'sheer_disbelief',
    tags: ['performance', 'speed', 'enterprise', 'benchmarks']
  },

  // 5. Mystery Box
  {
    id: 'MYST_01',
    framework: 'MysteryBox',
    pattern: "There is a hidden flag inside this open-source tool that changes everything.",
    example: "There is a hidden flag inside FFmpeg that cuts render times in half.",
    emotional_driver: 'treasure_hunt',
    tags: ['ffmpeg', 'video', 'flags', 'performance']
  },
  {
    id: 'MYST_02',
    framework: 'MysteryBox',
    pattern: "Nobody noticed what quietly landed in yesterday's Git commit.",
    example: "Nobody noticed what quietly landed in yesterday's PyTorch commit.",
    emotional_driver: 'stealth_discovery',
    tags: ['github', 'releases', 'ai', 'dev']
  },
  {
    id: 'MYST_03',
    framework: 'MysteryBox',
    pattern: "I found an undocumented feature that solves the most infuriating bug in {X}.",
    example: "I found an undocumented feature that solves the most infuriating bug in React.",
    emotional_driver: 'breakthrough_relief',
    tags: ['bugs', 'debugging', 'react', 'web']
  },
  {
    id: 'MYST_04',
    framework: 'MysteryBox',
    pattern: "What happens when you combine this local script with an autonomous reasoning model?",
    example: "What happens when you combine a local bash script with an autonomous reasoning model?",
    emotional_driver: 'scientific_curiosity',
    tags: ['ai', 'reasoning', 'experiments', 'agents']
  },
  {
    id: 'MYST_05',
    framework: 'MysteryBox',
    pattern: "Something strange is happening inside the latest model weights, and you need to see it.",
    example: "Something strange is happening inside the latest model weights, and you need to see it.",
    emotional_driver: 'suspense',
    tags: ['ai', 'models', 'weights', 'open_weights']
  },
  {
    id: 'MYST_06',
    framework: 'MysteryBox',
    pattern: "This secret GitHub repository has been quietly trending with 4,000 stars this week.",
    example: "This secret GitHub repository has been quietly trending with 4,000 stars this week.",
    emotional_driver: 'early_adopter',
    tags: ['github', 'trending', 'repos', 'opensource']
  },
  {
    id: 'MYST_07',
    framework: 'MysteryBox',
    pattern: "Open your terminal and type this command — you won't believe what happens next.",
    example: "Open your terminal and type this command — you won't believe what happens next.",
    emotional_driver: 'interactive_gamification',
    tags: ['cli', 'terminal', 'interactive', 'fun']
  },
  {
    id: 'MYST_08',
    framework: 'MysteryBox',
    pattern: "Buried on page 42 of the technical documentation was this game-changing trick.",
    example: "Buried on page 42 of the technical documentation was this game-changing trick.",
    emotional_driver: 'easter_egg',
    tags: ['docs', 'tricks', 'knowledge', 'architecture']
  },

  // 6. Contrast (Pro vs Amateur / High vs Low)
  {
    id: 'CONT_01',
    framework: 'Contrast',
    pattern: "Amateurs do {X} manually. Senior engineers do this instead.",
    example: "Amateurs write regex manually. Senior engineers do this instead.",
    emotional_driver: 'status_elevation',
    tags: ['engineering', 'career', 'senior', 'dev']
  },
  {
    id: 'CONT_02',
    framework: 'Contrast',
    pattern: "A $50/month SaaS tool vs a 10-line Python script: let's compare them head to head.",
    example: "A $50/month SaaS tool vs a 10-line Python script: let's compare them head to head.",
    emotional_driver: 'david_vs_goliath',
    tags: ['python', 'saas', 'coding', 'automation']
  },
  {
    id: 'CONT_03',
    framework: 'Contrast',
    pattern: "How average creators spend their morning vs how automated creators get it done.",
    example: "How average creators spend their morning vs how automated creators get it done.",
    emotional_driver: 'lifestyle_aspiration',
    tags: ['creator', 'automation', 'productivity', 'lifestyle']
  },
  {
    id: 'CONT_04',
    framework: 'Contrast',
    pattern: "The difference between an amateur script and a production-grade architecture in 30 seconds.",
    example: "The difference between an amateur script and a production-grade architecture in 30 seconds.",
    emotional_driver: 'professional_validation',
    tags: ['architecture', 'production', 'systems', 'code']
  },
  {
    id: 'CONT_05',
    framework: 'Contrast',
    pattern: "Most teams spend $10,000 building this. Insiders set it up for $0 in 10 minutes.",
    example: "Most teams spend $10,000 building this. Insiders set it up for $0 in 10 minutes.",
    emotional_driver: 'arbitrage_triumph',
    tags: ['budget', 'business', 'startups', 'savings']
  },
  {
    id: 'CONT_06',
    framework: 'Contrast',
    pattern: "Two developers tried solving the same problem: one wasted a week, the other used this.",
    example: "Two developers tried solving the same problem: one wasted a week, the other used this.",
    emotional_driver: 'competitive_edge',
    tags: ['efficiency', 'dev', 'problem_solving', 'speed']
  },
  {
    id: 'CONT_07',
    framework: 'Contrast',
    pattern: "Junior dev: writes 500 lines of boilerplate. Staff dev: runs one autonomous command.",
    example: "Junior dev: writes 500 lines of boilerplate. Staff dev: runs one autonomous command.",
    emotional_driver: 'hierarchy_climbing',
    tags: ['dev_levels', 'junior_vs_senior', 'clean_code']
  },
  {
    id: 'CONT_08',
    framework: 'Contrast',
    pattern: "Default settings vs optimized settings: watch the render speed triple instantly.",
    example: "Default settings vs optimized settings: watch the render speed triple instantly.",
    emotional_driver: 'latent_potential',
    tags: ['optimization', 'performance', 'speed', 'hardware']
  },

  // 7. Secret Club / Information Asymmetry (Gatekept Knowledge & Forbidden Tools)
  {
    id: 'CLUB_01',
    framework: 'SecretClub',
    pattern: "Most tutorials skip this part of the stack, but insiders use it every single day.",
    example: "Most tutorials skip this part of the stack, but insiders use it every single day.",
    emotional_driver: 'insider_access',
    tags: ['secret', 'gatekept', 'elite', 'creators']
  },
  {
    id: 'CLUB_02',
    framework: 'SecretClub',
    pattern: "The feature that got ten seconds on the keynote stage and changes the whole workflow.",
    example: "The feature that got ten seconds on the keynote stage and changes the whole workflow.",
    emotional_driver: 'illicit_revelation',
    tags: ['keynote', 'apple', 'google', 'insider']
  },
  {
    id: 'CLUB_03',
    framework: 'SecretClub',
    pattern: "The insider settings most people never open, explained in thirty seconds.",
    example: "The insider settings most people never open, explained in thirty seconds.",
    emotional_driver: 'monopoly_busting',
    tags: ['agencies', 'forbidden', 'business', 'tools']
  },
  {
    id: 'CLUB_04',
    framework: 'SecretClub',
    pattern: "An open-source tool insiders quietly adopted this year, and why it matters for you.",
    example: "An open-source tool insiders quietly adopted this year, and why it matters for you.",
    emotional_driver: 'contraband_value',
    tags: ['insider', 'ai_lab', 'opensource']
  },
  {
    id: 'CLUB_05',
    framework: 'SecretClub',
    pattern: "The private prompt structure I use on every project, shared openly.",
    example: "The private prompt structure I use on every project, shared openly.",
    emotional_driver: 'elite_belonging',
    tags: ['prompt_engineering', 'elite', 'architecture', 'ai']
  },
  {
    id: 'CLUB_06',
    framework: 'SecretClub',
    pattern: "Few people know this protocol yet; insiders are already shipping with it in 2026.",
    example: "Few people know this protocol yet; insiders are already shipping with it in 2026.",
    emotional_driver: 'unfair_advantage',
    tags: ['protocol', 'future', 'trends', 'market']
  },
  {
    id: 'CLUB_07',
    framework: 'SecretClub',
    pattern: "The documentation page insiders read first, and almost nobody else opens.",
    example: "The documentation page insiders read first, and almost nobody else opens.",
    emotional_driver: 'forbidden_fruit',
    tags: ['insider', 'opensource', 'docs', 'tools']
  },
  {
    id: 'CLUB_08',
    framework: 'SecretClub',
    pattern: "Consultants charge for this checklist. Here it is, free, in thirty seconds.",
    example: "Consultants charge for this checklist. Here it is, free, in thirty seconds.",
    emotional_driver: 'democratized_wealth',
    tags: ['consulting', 'founders', 'advice', 'value']
  },

  // 8. Challenge / POV
  {
    id: 'CHAL_01',
    framework: 'Challenge',
    pattern: "Watch me automate an entire weekly routine before this 40-second audio track finishes.",
    example: "Watch me automate an entire weekly routine before this 40-second audio track finishes.",
    emotional_driver: 'beat_the_clock',
    tags: ['challenge', 'speedrun', 'automation', 'pov']
  },
  {
    id: 'CHAL_02',
    framework: 'Challenge',
    pattern: "POV: You finally stopped doing manual data entry in 2026 and let agents handle your life.",
    example: "POV: You finally stopped doing manual data entry in 2026 and let agents handle your life.",
    emotional_driver: 'cathartic_relatability',
    tags: ['pov', 'agents', 'data_entry', 'life']
  },
  {
    id: 'CHAL_03',
    framework: 'Challenge',
    pattern: "I challenged myself to replace my 3 favorite paid subscriptions in 30 seconds with local code.",
    example: "I challenged myself to replace my 3 favorite paid subscriptions in 30 seconds with local code.",
    emotional_driver: 'self_imposed_dare',
    tags: ['challenge', 'subscriptions', 'local_code']
  },
  {
    id: 'CHAL_04',
    framework: 'Challenge',
    pattern: "Can an autonomous AI agent build and test this entire feature with zero human supervision?",
    example: "Can an autonomous AI agent build and test this entire feature with zero human supervision?",
    emotional_driver: 'high_stakes_experiment',
    tags: ['agents', 'autonomous', 'coding', 'test']
  },
  {
    id: 'CHAL_05',
    framework: 'Challenge',
    pattern: "Try this 10-second test in your terminal right now to see if your system is vulnerable.",
    example: "Try this 10-second test in your terminal right now to see if your system is vulnerable.",
    emotional_driver: 'participatory_dare',
    tags: ['terminal', 'security', 'test', 'dare']
  },
  {
    id: 'CHAL_06',
    framework: 'Challenge',
    pattern: "Don't blink, because this speed-run deployment will completely blow your mind.",
    example: "Don't blink, because this speed-run deployment will completely blow your mind.",
    emotional_driver: 'sensory_urgency',
    tags: ['deployment', 'speedrun', 'fast', 'devops']
  },
  {
    id: 'CHAL_07',
    framework: 'Challenge',
    pattern: "POV: You discover the terminal shortcut that saves you 2 hours every single workday.",
    example: "POV: You discover the terminal shortcut that saves you 2 hours every single workday.",
    emotional_driver: 'eureka_moment',
    tags: ['pov', 'terminal', 'productivity', 'workflow']
  },
  {
    id: 'CHAL_08',
    framework: 'Challenge',
    pattern: "I gave an AI agent 60 seconds to hack together a full viral video pipeline — look at the result.",
    example: "I gave an AI agent 60 seconds to hack together a full viral video pipeline — look at the result.",
    emotional_driver: 'impossible_spectacle',
    tags: ['ai_agent', 'viral_video', 'experiment', 'challenge']
  }
];

// Mid-video curiosity reset re-hooks (12-15s cliff protection)
const CLIFF_REHOOKS = [
  "Wait, here is where it gets crazy...",
  "Wait, this next part is what they didn't show in the keynote...",
  "Stop scrolling, because this next 5 seconds changes the whole setup...",
  "Here is the exact twist that 99% of people miss...",
  "Wait, don't deploy yet until you see this next step...",
  "Wait, here is the secret part agency owners quietly keep to themselves...",
  "Wait, watch closely right now, because this is where everyone messes up...",
  "Wait, here is the secret sauce that makes this actually work...",
  "Hold on, because this one line fixes the entire problem...",
  "Now look at what happens when we flip this single toggle...",
  "Wait, before you try this, look at the output difference...",
  "Now here is the crazy part that nobody explains..."
];

// Save-for-later value trap anchors (Algorithms reward bookmarks 5x-10x over likes)
const SAVE_ANCHORS = [
  "Don't memorize this syntax — save this reel right now so you don't lose the command when you build.",
  "Save this video now: you will need this exact setup when your next deploy breaks.",
  "Bookmark this reel right now so you have the cheat sheet ready for tomorrow.",
  "Don't try to remember all these tools — hit save now so you have the link library.",
  "Save this reel now before this setting gets moved in the next update.",
  "Hit save on this reel so you don't spend 2 hours searching for this repo later.",
  "Bookmark this now, because you won't find this undocumented flag anywhere else."
];

// Social-Identity Share CTAs (Eradicating generic "Follow for more")
const IDENTITY_CTAS = [
  "Send this to the developer on your team who still updates servers manually.",
  "Tag your coworker who still spends 3 hours copying data between spreadsheets.",
  "Share this with the teammate who merges directly to production on Friday afternoon.",
  "Send this to a founder who needs this autonomous workflow yesterday.",
  "Tag someone who still pays $50 a month for tools they can run locally for free.",
  "Send this to your friend who is still prompting AI like it's 2023.",
  "Tag someone on your team who needs to automate their daily standup prep."
];

// Cunningham's Law Comment Bait & Micro-details
const CUNNINGHAM_BAITS = [
  // Durust tartisma sorulari: videoya kasitli hata KONMAZ; izleyici kendi deneyimini yazar
  "Which flag in that command would you change for your own setup?",
  "Did you notice the port in the terminal? Tell me which one you use and why.",
  "Spot anything in that config you would do differently? Drop your version below.",
  "Which line in that terminal output would you check first if it failed?",
  "Did you catch the syntax I used there? Is there a shorter way?",
  "What is the first thing you would notice if this broke in production?"
];

// Anti-repetition state per channel/niche (10-run memory)
const _historyQueues = new Map();

function getHistory(key = 'default') {
  if (!_historyQueues.has(key)) _historyQueues.set(key, []);
  return _historyQueues.get(key);
}

function recordHookUsage(key = 'default', hookId) {
  const q = getHistory(key);
  q.push(hookId);
  while (q.length > 10) q.shift();
}

function clearHistory(key) {
  if (key) _historyQueues.delete(key);
  else _historyQueues.clear();
}

/**
 * Select a hook with zero repetition across 10 consecutive runs.
 * Supports both:
 *   selectHook(niche, historyQueue)
 *   selectHook({ niche, channel, framework, historyQueue, persist })
 */
function selectHook(nicheOrOpts = 'general', maybeHistory = null, opts = {}) {
  let niche = 'general';
  let channel = 'ai';
  let framework = null;
  let historyQueue = null;

  if (typeof nicheOrOpts === 'object' && nicheOrOpts !== null && !Array.isArray(nicheOrOpts)) {
    niche = nicheOrOpts.niche || nicheOrOpts.channel || 'general';
    channel = nicheOrOpts.channel || nicheOrOpts.niche || 'ai';
    framework = nicheOrOpts.framework || null;
    historyQueue = nicheOrOpts.historyQueue || null;
  } else {
    niche = typeof nicheOrOpts === 'string' ? nicheOrOpts : 'general';
    if (Array.isArray(maybeHistory)) {
      historyQueue = maybeHistory;
    }
  }

  const historyKey = channel || niche || 'default';
  const recentExclusions = new Set(
    Array.isArray(historyQueue)
      ? historyQueue.slice(-10)
      : getHistory(historyKey).slice(-10)
  );

  // Filter candidates excluding recently used hooks
  let candidates = HOOKS.filter(h => !recentExclusions.has(h.id));

  // If specific framework requested, filter further if available
  if (framework) {
    const fwNormalized = framework.toLowerCase().replace(/[^a-z0-9]/g, '');
    const fwCandidates = candidates.filter(h =>
      h.framework.toLowerCase().replace(/[^a-z0-9]/g, '') === fwNormalized
    );
    if (fwCandidates.length > 0) candidates = fwCandidates;
  }

  // Safety fallback if exclusions exhausted all hooks (theoretically impossible with 64 hooks and 10-history)
  if (candidates.length === 0) {
    candidates = HOOKS;
  }

  // Priority selection: prefer hooks tagged with the niche if available
  const nicheNormalized = String(niche).toLowerCase();
  const nicheMatches = candidates.filter(h =>
    h.tags.some(t => nicheNormalized.includes(t))
  );

  const pool = nicheMatches.length > 0 ? nicheMatches : candidates;
  // Deterministic or pseudo-random selection from the pool
  const selected = pool[Math.floor(Math.random() * pool.length)] || candidates[0];

  // Record usage in queue
  if (Array.isArray(historyQueue)) {
    historyQueue.push(selected.id);
    while (historyQueue.length > 10) historyQueue.shift();
  }
  recordHookUsage(historyKey, selected.id);

  return { ...selected };
}

function getFrameworks() {
  return { ...NARRATIVE_FRAMEWORKS };
}

function getHooks(filter = {}) {
  let list = [...HOOKS];
  if (filter.framework) {
    const f = String(filter.framework).toLowerCase().replace(/[^a-z0-9]/g, '');
    list = list.filter(h => h.framework.toLowerCase().replace(/[^a-z0-9]/g, '') === f);
  }
  if (filter.tag) {
    const t = String(filter.tag).toLowerCase();
    list = list.filter(h => h.tags.map(x => x.toLowerCase()).includes(t));
  }
  return list;
}

function getCliffRehooks() {
  return [...CLIFF_REHOOKS];
}

function getRandomCliffRehook() {
  return CLIFF_REHOOKS[Math.floor(Math.random() * CLIFF_REHOOKS.length)];
}

function getSaveAnchors() {
  return [...SAVE_ANCHORS];
}

function getRandomSaveAnchor() {
  return SAVE_ANCHORS[Math.floor(Math.random() * SAVE_ANCHORS.length)];
}

function getIdentityCtas() {
  return [...IDENTITY_CTAS];
}

function getRandomIdentityCta() {
  return IDENTITY_CTAS[Math.floor(Math.random() * IDENTITY_CTAS.length)];
}

function getCunninghamBaits() {
  return [...CUNNINGHAM_BAITS];
}

function getRandomCunninghamBait() {
  return CUNNINGHAM_BAITS[Math.floor(Math.random() * CUNNINGHAM_BAITS.length)];
}

module.exports = {
  NARRATIVE_FRAMEWORKS,
  FRAMEWORK_KEYS,
  HOOKS,
  CLIFF_REHOOKS,
  SAVE_ANCHORS,
  IDENTITY_CTAS,
  CUNNINGHAM_BAITS,
  selectHook,
  getFrameworks,
  getHooks,
  getCliffRehooks,
  getRandomCliffRehook,
  getSaveAnchors,
  getRandomSaveAnchor,
  getIdentityCtas,
  getRandomIdentityCta,
  getCunninghamBaits,
  getRandomCunninghamBait,
  clearHistory,
  recordHookUsage,
  getHistory
};
