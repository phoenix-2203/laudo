/** Long-form copy for the home page, EN and ES. Every figure has a source in SOURCES. */

export const SOURCES = [
  { id: 'fu', label: 'Freelancers Union, nonpayment survey of 5,358 freelancers', url: 'https://blog.freelancersunion.org/2015/12/10/costs-nonpayment/' },
  { id: 'upwork', label: 'A big freelance platform\'s arbitration fee: $291 per party, $875 in total (its community forum, staff answer)', url: 'https://community.upwork.com/t5/Freelancers/Deleted/m-p/756288' },
  { id: 'ebay', label: 'Colin Rule, eBay/PayPal ODR: 60 million disputes a year, 90% resolved by software', url: 'https://archives.gov/files/ogis/events-presentations/acus-colin.pdf' },
  { id: 'cyber', label: 'Cybersettle double-blind bidding, used in 200,000+ disputes (CB Insights)', url: 'https://www.cbinsights.com/investor/cybersettlecom' },
  { id: 'tw', label: 'Trustless Work: 1,200+ mainnet escrows by September 2026 (Circle partner directory)', url: 'https://partners.circle.com/partner/trustless-work' },
  { id: 'twdocs', label: 'Trustless Work docs: the Dispute Resolver is the only address that can intervene', url: 'https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-lifecycle/dispute-resolution' },
  { id: 'chain', label: 'Chainalysis via The Block: private key breaches were 88% of stolen funds in Q1 2025', url: 'https://www.theblock.co/amp/post/382477/crypto-hack-2025-chainalysis' },
  { id: 'airtm', label: 'Airtm: 70% of independent digital workers would quit over a bad payout experience', url: 'https://www.airtm.com/en/blog/business/the-real-reason-youre-losing-freelancers' },
  { id: 'scan', label: 'Laudo’s own scan of every fee-paying Trustless Work escrow on mainnet (scripts/scan)', url: 'https://github.com/phoenix-2203/laudo' },
] as const
export type SourceId = (typeof SOURCES)[number]['id']

type L = { en: string; es: string }
const l = (en: string, es: string): L => ({ en, es })

export const C = {
  stats: [
    { n: '$6,000', src: 'fu' as SourceId, t: l('lost each year by the average unpaid freelancer, 13% of income', 'pierde al año el freelancer promedio impago, el 13% de sus ingresos') },
    { n: '$291', src: 'upwork' as SourceId, t: l('each side pays to take a dispute to arbitration on a big freelance platform', 'paga cada parte para llevar una disputa a arbitraje en una gran plataforma de freelancers') },
    { n: '90%', src: 'ebay' as SourceId, t: l('of eBay’s 60M yearly disputes end without a human deciding', 'de las 60 M de disputas anuales de eBay terminan sin que decida una persona') },
    { n: '1,200+', src: 'tw' as SourceId, t: l('Trustless Work escrows on Stellar mainnet', 'escrows de Trustless Work en mainnet de Stellar') },
  ],

  problemH: l('The escrow is trustless. The dispute isn’t.', 'El escrow no requiere confianza. La disputa, sí.'),
  problemLede: l(
    'A Trustless Work escrow locks the money in a contract nobody can touch. Until someone disputes. Then one address, the dispute resolver, decides alone where every cent goes.',
    'Un escrow de Trustless Work bloquea el dinero en un contrato que nadie puede tocar. Hasta que alguien disputa. Entonces una sola dirección, el resolvedor de disputas, decide sola a dónde va cada centavo.',
  ),
  problems: [
    {
      h: l('One key decides', 'Una llave decide'),
      p: l(
        'In every two-party escrow we found on mainnet, one address resolves disputes. If it’s lost, the money is stuck. If it’s stolen, the money is gone. Private-key breaches were 88% of stolen crypto in early 2025.',
        'En todos los escrows entre dos partes que encontramos en mainnet, una sola dirección resuelve las disputas. Si se pierde, el dinero queda atrapado. Si la roban, el dinero desaparece. El robo de llaves privadas fue el 88% de las criptomonedas robadas a inicios de 2025.',
      ),
      src: ['scan', 'chain'] as SourceId[],
    },
    {
      h: l('Fighting costs more than the job', 'Pelear cuesta más que el trabajo'),
      p: l(
        'On a big freelance platform, arbitration costs $875, split three ways. A freelancer owed $100 has to put in $291 to be heard. Most small disputes are simply dropped, and the client keeps the escrow.',
        'En una gran plataforma de freelancers, el arbitraje cuesta 875 dólares, divididos en tres. Un freelancer al que le deben 100 dólares tiene que poner 291 para ser escuchado. La mayoría de las disputas pequeñas se abandonan, y el cliente se queda con el escrow.',
      ),
      src: ['upwork'] as SourceId[],
    },
    {
      h: l('Nobody answers, nothing moves', 'Nadie responde, nada se mueve'),
      p: l(
        'A resolver who never shows up freezes the funds with no deadline. Freelancers already lose weeks chasing pay: 70% say a bad payout experience would make them quit or rethink working with a company.',
        'Un resolvedor que nunca aparece congela los fondos sin plazo. Los freelancers ya pierden semanas persiguiendo pagos: el 70% dice que una mala experiencia de pago los haría renunciar o replantearse trabajar con una empresa.',
      ),
      src: ['airtm'] as SourceId[],
    },
  ],

  dotsCaption: l(
    'Each square is a Trustless Work escrow between two different parties on mainnet. The dot is its dispute resolver. Every one has exactly one.',
    'Cada cuadro es un escrow de Trustless Work entre dos partes distintas en mainnet. El punto es su resolvedor de disputas. Todos tienen exactamente uno.',
  ),

  playerH: l('Watch a dispute end', 'Mira cómo termina una disputa'),
  playerLede: l(
    'A $1,000 website job. The client says it shipped late and broken; the freelancer says it was delivered. Pick an ending.',
    'Un trabajo web de 1.000 dólares. El cliente dice que llegó tarde y roto; el freelancer, que lo entregó. Elige un final.',
  ),

  playH: l('Why sealed offers work', 'Por qué funcionan las ofertas selladas'),
  playLede: l(
    'Each side seals the most it will give or the least it will take. Nobody sees the other number. If they overlap, the deal closes at the midpoint. If not, nothing leaks, so there’s no reason to bluff. Insurers have settled over 200,000 claims with this double-blind method.',
    'Cada parte sella lo máximo que daría o lo mínimo que aceptaría. Nadie ve la cifra del otro. Si se cruzan, el trato se cierra en el punto medio. Si no, no se filtra nada, así que no conviene inflar. Las aseguradoras han cerrado más de 200.000 reclamos con este método de doble ciego.',
  ),
  playClient: l('Client: the most I’ll give the freelancer', 'Cliente: lo máximo que le daría al freelancer'),
  playProvider: l('Freelancer: the least I’ll accept', 'Freelancer: lo mínimo que aceptaría'),
  playDeal: l('Deal. Laudo pays the midpoint:', 'Acuerdo. Laudo paga el punto medio:'),
  playNoDeal: l('No overlap. Neither side learns the other’s number, and the case goes to the panel.', 'No se cruzan. Ninguna parte conoce la cifra de la otra, y el caso pasa al panel.'),

  howH: l('How it works', 'Cómo funciona'),
  howLede: l('Six steps, all on chain. Your Trustless Work integration stays as it is.', 'Seis pasos, todos en la cadena. Tu integración con Trustless Work queda igual.'),
  how: [
    { h: l('Name Laudo as the resolver', 'Nombra a Laudo como resolvedor'), p: l('When the platform creates the escrow, it puts Laudo’s contract address in the dispute resolver role. That’s the only change.', 'Al crear el escrow, la plataforma pone la dirección del contrato de Laudo en el rol de resolvedor. Es el único cambio.') },
    { h: l('Everyone signs the terms', 'Todos firman los términos'), p: l('The panel, the quorum, the deadlines and the default split are registered before any money moves. Every party signs, and nobody can change them later.', 'El panel, el quórum, los plazos y el reparto por defecto se registran antes de mover dinero. Todas las partes firman, y nadie puede cambiarlos después.') },
    { h: l('Someone disputes', 'Alguien disputa'), p: l('Disputes are raised on Trustless Work as usual. Anyone can then open the case on Laudo; it checks that Laudo is still the only resolver.', 'La disputa se abre en Trustless Work como siempre. Luego cualquiera puede abrir el caso en Laudo, que verifica que siga siendo el único resolvedor.') },
    { h: l('Sealed offers first', 'Primero, ofertas selladas'), p: l('Client and freelancer each seal a number. If they overlap, Laudo pays the midpoint at once. No panel, no fees, no waiting.', 'Cliente y freelancer sellan una cifra cada uno. Si se cruzan, Laudo paga el punto medio de inmediato. Sin panel, sin costos, sin espera.') },
    { h: l('Evidence, then the panel', 'Pruebas, luego el panel'), p: l('Otherwise each side files links with a SHA-256 fingerprint. When the window closes, the panel votes on a split. A quorum of matching votes decides.', 'Si no, cada parte presenta enlaces con su huella SHA-256. Al cerrar el plazo, el panel vota un reparto. Decide un quórum de votos iguales.') },
    { h: l('Anyone pays it out', 'Cualquiera ejecuta el pago'), p: l('Once a quorum agrees, or the deadline passes with no quorum and the default applies, anyone can call execute. If a receiver can’t take the token, Laudo holds their share until they claim it.', 'Cuando hay quórum, o vence el plazo y se aplica el reparto por defecto, cualquiera puede ejecutar. Si un receptor no puede recibir el token, Laudo guarda su parte hasta que la reclame.') },
  ],

  whoH: l('Who needs it', 'Quién lo necesita'),
  who: [
    { h: l('Freelance marketplaces', 'Marketplaces de freelancers'), p: l('Stop being the judge in every fight between your users. Disputes settle themselves or go to a panel you name, and support stops holding a key worth every escrow on the platform.', 'Deja de ser el juez de cada pelea entre tus usuarios. Las disputas se resuelven solas o van a un panel que tú nombras, y soporte deja de tener una llave que vale todos los escrows de la plataforma.') },
    { h: l('Grants and hackathons', 'Grants y hackathons'), p: l('When a team and a funder disagree on a milestone, a panel of reviewers decides that milestone only. The rest of the grant keeps flowing.', 'Cuando un equipo y un financiador no coinciden en un hito, un panel de revisores decide solo ese hito. El resto del grant sigue fluyendo.') },
    { h: l('Freelancers and small studios', 'Freelancers y estudios pequeños'), p: l('Ask your client to use Laudo terms. A $300 dispute gets a real hearing for network fees of under a cent, instead of $291 just to be heard.', 'Pide a tu cliente usar los términos de Laudo. Una disputa de 300 dólares recibe una audiencia real por menos de un centavo en comisiones de red, en vez de 291 dólares solo para ser escuchado.') },
    { h: l('DAOs and working groups', 'DAOs y grupos de trabajo'), p: l('Put contributors’ budgets in escrow with a panel of stewards. No multisig to coordinate, and silence never freezes a payout.', 'Pon los presupuestos de los contribuidores en escrow con un panel de responsables. Sin multisig que coordinar, y el silencio nunca congela un pago.') },
  ],

  cmpH: l('How Laudo compares', 'Cómo se compara Laudo'),
  cmpCols: [l('Laudo', 'Laudo'), l('One resolver key', 'Una llave resolvedora'), l('Platform arbitration', 'Arbitraje de plataforma')],
  cmpRows: [
    { k: l('Who decides', 'Quién decide'), v: [l('The two sides, or a panel both signed for', 'Las partes, o un panel que ambas firmaron'), l('Whoever holds the key', 'Quien tenga la llave'), l('An outside arbitrator', 'Un árbitro externo')] },
    { k: l('Cost to be heard', 'Costo para ser escuchado'), v: [l('Network fees, under a cent', 'Comisiones de red, menos de un centavo'), l('Free', 'Gratis'), l('$291 per side on a big freelance platform', '291 dólares por parte en una gran plataforma de freelancers')] },
    { k: l('If nobody acts', 'Si nadie actúa'), v: [l('Default split after the deadline', 'Reparto por defecto al vencer el plazo'), l('Funds stay frozen', 'Los fondos quedan congelados'), l('The escrow goes back to the client', 'El escrow vuelve al cliente')] },
    { k: l('If the key leaks', 'Si se filtra la llave'), v: [l('No key to leak: it’s a contract', 'No hay llave que filtrar: es un contrato'), l('Every escrow it resolves is at risk', 'Todo escrow que resuelve está en riesgo'), l('Not applicable', 'No aplica')] },
    { k: l('Private settlement first', 'Acuerdo privado primero'), v: [l('Yes, sealed offers', 'Sí, ofertas selladas'), l('No', 'No'), l('Mediation, then arbitration', 'Mediación, luego arbitraje')] },
    { k: l('Works with Trustless Work as is', 'Funciona con Trustless Work tal cual'), v: [l('Yes, all four v2 builds', 'Sí, las cuatro versiones v2'), l('Yes', 'Sí'), l('No', 'No')] },
  ],

  guarH: l('What Laudo guarantees', 'Lo que Laudo garantiza'),
  guar: [
    l('Terms can’t change once registered, and every party signs them.', 'Los términos no cambian una vez registrados, y todas las partes los firman.'),
    l('Laudo refuses any escrow where it isn’t the only resolver.', 'Laudo rechaza cualquier escrow donde no sea el único resolvedor.'),
    l('Panel members can’t be a party, the platform or the admin.', 'Los miembros del panel no pueden ser parte, plataforma ni admin.'),
    l('Every case ends: settled, decided or defaulted. Nothing freezes.', 'Todo caso termina: acuerdo, decisión o reparto por defecto. Nada se congela.'),
    l('Laudo never holds funds, except a share a receiver can’t accept yet.', 'Laudo nunca guarda fondos, salvo una parte que un receptor aún no puede aceptar.'),
    l('Tested against the real Trustless Work contracts, all four builds.', 'Probado contra los contratos reales de Trustless Work, las cuatro versiones.'),
  ],

  faqH: l('Questions', 'Preguntas'),
  faq: [
    { q: l('Who picks the panel?', '¿Quién elige el panel?'), a: l('Whoever sets up the escrow proposes it, usually the platform. It only takes effect when the client and the freelancer both sign the terms, so no one gets a panel imposed on them.', 'Lo propone quien crea el escrow, normalmente la plataforma. Solo rige cuando cliente y freelancer firman los términos, así que a nadie se le impone un panel.') },
    { q: l('What if a panel member disappears?', '¿Y si un miembro del panel desaparece?'), a: l('The quorum is a majority, so one missing member doesn’t block a decision. If the panel can’t reach a quorum before the deadline, the default split is paid.', 'El quórum es una mayoría, así que un miembro ausente no bloquea la decisión. Si el panel no llega al quórum antes del plazo, se paga el reparto por defecto.') },
    { q: l('Does Laudo charge a fee?', '¿Laudo cobra comisión?'), a: l('No. You pay Stellar network fees for each step, which are fractions of a cent. Trustless Work and the platform keep their usual fees.', 'No. Pagas las comisiones de red de Stellar en cada paso, que son fracciones de centavo. Trustless Work y la plataforma mantienen sus comisiones habituales.') },
    { q: l('Is this a legal arbitration?', '¿Es un arbitraje legal?'), a: l('Laudo is a contract the parties agree to use, and its award is a record of what was decided on chain. Whether it counts as arbitration under a given country’s law depends on that law and on the parties’ contract. We’re not lawyers.', 'Laudo es un contrato que las partes acuerdan usar, y su laudo es un registro de lo decidido en la cadena. Si cuenta como arbitraje según la ley de un país depende de esa ley y del contrato entre las partes. No somos abogados.') },
    { q: l('Can I see a real case?', '¿Puedo ver un caso real?'), a: l('Yes. The Proof page lists testnet cases on all four Trustless Work escrow builds, with every transaction, plus the attacks the contract refused. Or run one yourself on Try it live.', 'Sí. La página de Pruebas lista casos en testnet con las cuatro versiones de escrow de Trustless Work, con cada transacción y los ataques que el contrato rechazó. O corre uno tú en Pruébalo en vivo.') },
    { q: l('Is it on mainnet?', '¿Está en mainnet?'), a: l('Laudo runs on testnet today. The mainnet contract is ready to deploy; the escrow checker already reads mainnet.', 'Laudo corre hoy en testnet. El contrato para mainnet está listo para desplegarse; el verificador de escrows ya lee mainnet.') },
  ],

  ctaH: l('Run a real dispute in three minutes.', 'Corre una disputa real en tres minutos.'),
  ctaP: l('No wallet needed. A passkey or a throwaway test key is enough.', 'No necesitas billetera. Basta una passkey o una llave de prueba desechable.'),
  sourcesH: l('Sources', 'Fuentes'),
}

export function tr(x: L, lang: 'en' | 'es') {
  return x[lang]
}
