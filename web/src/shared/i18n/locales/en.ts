export const en = {
  meta: {
    title: 'Material Passport',
  },
  skipLink: 'Skip to content',
  newTab: 'opens in a new tab',
  header: {
    brand: 'Material Passport',
  },
  theme: {
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme',
    lightTitle: 'Light theme',
    darkTitle: 'Dark theme',
  },
  language: {
    label: 'Language',
    en: 'English',
    ru: 'Русский',
  },
  hero: {
    eyebrow: 'Verifiable supply chain',
    title: 'The history of every material, from the quarry to the wall',
    lead: 'Who extracted it, who made it, who checked it and where it is built in. All of it can be verified by anyone.',
    primary: 'See how it works',
    secondary: 'Contracts on Sepolia',
  },
  stats: {
    title: 'The platform in numbers',
    batches_one: 'certified batch',
    batches_other: 'certified batches',
    pieces_one: 'piece dispatched',
    pieces_other: 'pieces dispatched',
    installed_one: 'piece installed',
    installed_other: 'pieces installed',
    buildings_one: 'building',
    buildings_other: 'buildings',
    indicators_one: 'environmental indicator',
    indicators_other: 'environmental indicators',
    note: 'Numbers from a real test run on the Sepolia test network. Live data will replace them in a later step.',
  },
  how: {
    eyebrow: 'How it works',
    title: 'Four steps from the quarry to the wall',
    lead: 'Every step is a transaction on a public blockchain. Nobody can change it afterwards.',
    steps: {
      extraction: {
        title: 'Extraction',
        text: 'A miner records where the raw material comes from and attaches the documents.',
        who: 'Miner',
      },
      manufacturing: {
        title: 'Manufacturing and certification',
        text: 'A manufacturer proposes a batch. Three independent certifiers vote, and two matching votes are enough. Only then the batch becomes a token.',
        who: 'Manufacturer · Certifiers · Verifier',
      },
      transport: {
        title: 'Transport and acceptance',
        text: 'The batch is split into pieces. Each piece is delivered, and the builder accepts it or disputes it. Silence after the deadline counts as acceptance.',
        who: 'Transporter · Builder',
      },
      installation: {
        title: 'Installation',
        text: 'When a piece is built into a building, its token is locked for good: it can never be moved or emptied again.',
        who: 'Builder',
      },
    },
  },
  compare: {
    eyebrow: 'Why it matters',
    title: 'A paper certificate or a material passport',
    todayTitle: 'On paper today',
    nowTitle: 'With Material Passport',
    rows: {
      forgery: {
        today: 'Can be lost, copied or forged.',
        now: 'Written to a public blockchain with a timestamp. Cannot be changed.',
      },
      checking: {
        today: 'To check it you have to call the issuer and wait.',
        now: 'Anyone can check it in seconds, no account needed.',
      },
      lifetime: {
        today: 'The history is lost once the material is built in.',
        now: 'The token is locked to the building and keeps the history for good.',
      },
    },
    limits:
      'The blockchain proves who stated what and when. It does not prove that the statement is true. That is why a batch needs the votes of independent certifiers.',
  },
  footer: {
    project: 'Project',
    technology: 'Technology',
    how: 'How it works',
    compare: 'Why it matters',
    contract: 'Main contract on Sepolia',
    erc3525: 'ERC-3525: semi-fungible tokens',
    eip5192: 'EIP-5192: soulbound tokens',
    note: 'A prototype on the Sepolia test network. The data shown is for demonstration only.',
    thesis: "Bachelor's thesis project",
  },
    roles: {
    miner: 'Miner',
    manufacturer: 'Manufacturer',
    certifier: 'Certifier',
    verifier: 'Verifier',
    transporter: 'Transporter',
    builder: 'Builder',
    admin: 'Administrator (judge)',
  },
  piece: {
    eyebrow: 'Piece passport',
    title: 'Piece #{{id}}',
    back: 'Back to home',
    units_one: '{{count}} unit',
    units_other: '{{count}} units',
    status: {
      dispatched: 'Dispatched',
      delivered: 'Delivered',
      disputed: 'Disputed',
      accepted: 'Accepted',
      installed: 'Installed',
      returned: 'Returned',
    },
    facts: {
      quantity: 'Quantity',
      batch: 'Batch',
      building: 'Building',
      token: 'Token contract',
    },
    lock: {
      installedTitle: 'Locked in building #{{building}}',
      installedText:
        'The token of this piece is soulbound (EIP-5192). It can never be moved, split or emptied again, so the record stays with the building for good.',
      returnedTitle: 'Not locked',
      returnedText:
        'This piece never reached the wall. After the dispute it was returned to the manufacturer, so its token can still be moved.',
      pendingTitle: 'Not locked yet',
      pendingText: 'The piece is locked at the moment it is installed in the building.',
    },
    impact: {
      eyebrow: 'Environmental impact',
      title: 'What this piece costs the planet',
      lead: 'The values were recorded for the whole batch by an accredited verifier. The impact of the piece is its quantity multiplied by the value of one unit.',
      carbon: 'Carbon footprint',
      carbonValue: '{{value}} t CO₂e',
      carbonFormula: '{{units}} × {{perUnit}} g CO₂e per unit = {{total}} g CO₂e',
      water: 'Water use',
      waterValue: '{{value}} l',
      waterFormula: '{{units}} × {{perUnit}} l per unit = {{total}} l',
      counted: 'Counts towards the passport of building #{{building}}.',
      notCounted: 'Does not count towards any building: the piece was not installed.',
    },
    history: {
      eyebrow: 'History',
      title: 'Everything that happened, in order',
      lead: 'Every line is one transaction on the public blockchain. Open it to see who signed it and when.',
      by: 'by',
      viewTx: 'View transaction',
    },
    events: {
      rawMaterialRecorded: {
        title: 'Raw material recorded',
        text: 'The place of extraction and its documents were written down.',
      },
      batchProposed: {
        title: 'Batch proposed',
        text: 'A batch was made from the raw material and sent to the certifiers.',
      },
      certifierApproved: {
        title: 'A certifier approved',
        text: 'This certifier confirmed the quality and named the amount: {{score}} units.',
      },
      certifierRejected: {
        title: 'A certifier rejected',
        text: 'This certifier did not confirm the batch. One "no" does not stop it: two matching votes are enough.',
      },
      batchCertified: {
        title: 'Batch certified',
        text: 'The third certifier approved {{score}} units. Two of three votes agree, so the token of the batch was created with the smaller approved amount.',
      },
      environmentalRecorded: {
        title: 'Environmental data recorded',
        text: 'The verifier wrote the carbon footprint and the water use of the batch.',
      },
      pieceDispatched: {
        title: 'Piece dispatched',
        text: 'The piece was cut from the batch and handed to the transporter.',
      },
      deliveryConfirmed: {
        title: 'Delivery confirmed',
        text: 'The transporter says the piece has arrived. The deadline for the builder starts now.',
      },
      deliveryAccepted: {
        title: 'Delivery accepted',
        text: 'The builder checked the piece and accepted it.',
      },
      deliveryAcceptedByTimeout: {
        title: 'Accepted after the deadline',
        text: 'The builder did not answer in time, so the delivery was accepted automatically.',
      },
      deliveryDisputed: {
        title: 'Delivery disputed',
        text: 'The builder objected to the piece within the deadline.',
      },
      disputeReturned: {
        title: 'Dispute resolved: returned',
        text: 'The judge decided in favour of the builder. The piece went back to the manufacturer.',
      },
      pieceInstalled: {
        title: 'Piece installed',
        text: 'The piece was built into the building and its token was locked for good.',
      },
    },
  },
  demo: {
    eyebrow: 'Try it',
    title: 'Open the passport of a real piece',
    lead: 'Three pieces from one real test run on Sepolia. They ended in three different ways.',
    open: 'Open passport',
    story: {
      ok: 'Accepted by the builder and installed.',
      disputed: 'Disputed by the builder, so it was returned.',
      silent: 'The builder stayed silent: accepted by the deadline rule.',
    },
  },
  notFound: {
    title: 'Page not found',
    text: 'There is nothing at this address.',
    piece: 'There is no piece with this number in the test run.',
    home: 'Go to the home page',
  },
}