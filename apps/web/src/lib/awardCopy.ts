// The award's wording in every language it can be read in. The rest of the site is EN/ES;
// the award is the page parties keep and show others, so it reaches further.
import type { ReactNode } from 'react'

export type AwardLang = 'en' | 'es' | 'tr' | 'pt'
export const AWARD_LANGS: { id: AwardLang; label: string; name: string }[] = [
  { id: 'en', label: 'EN', name: 'English' },
  { id: 'es', label: 'ES', name: 'Español' },
  { id: 'tr', label: 'TR', name: 'Türkçe' },
  { id: 'pt', label: 'PT', name: 'Português' },
]

type Intro = { title: ReactNode; client: string; provider: string; amount: string; date: string }

export type AwardCopy = {
  locale: string
  sub: string
  back: string
  print: string
  seeCase: string
  notYet: string
  unknownBuild: string
  kase: string
  milestone: string
  theClient: string
  theProvider: string
  client: string
  provider: string
  intro: (x: Intro) => ReactNode[]
  settled: string
  panel: (winners: number, size: number, quorum: number) => string
  defaulted: string
  party: string
  account: string
  received: string
  panelH: string
  voted: string
  quorum: string
  evidence: string
  evidenceWindow: string
  votingWindow: string
  until: (date: string) => string
  contract: string
  escrow: string
  foot: string
  langLabel: string
}

export const AWARD: Record<AwardLang, AwardCopy> = {
  en: {
    locale: 'en-GB',
    sub: 'Arbitral award',
    back: 'Back to the case',
    print: 'Print or save as PDF',
    seeCase: 'See the case',
    notYet: 'This case hasn’t ended yet, so there is no award.',
    unknownBuild: 'Warning: this escrow does not run a Trustless Work build Laudo knows. Its title, roles and amounts are not verified.',
    kase: 'Case',
    milestone: 'milestone',
    theClient: 'the Client',
    theProvider: 'the Freelancer',
    client: 'Client',
    provider: 'Freelancer',
    intro: (x) => ['In the dispute over ', x.title, `, between ${x.client} and ${x.provider}, over a Trustless Work escrow of ${x.amount}, opened on ${x.date}:`],
    settled: 'The parties settled by sealed offers. Their revealed offers overlapped, and Laudo paid the midpoint without the panel.',
    panel: (w, n, q) => `After the evidence window, ${w} of ${n} panel members voted for the same split, meeting the quorum of ${q}. Laudo carried out that decision.`,
    defaulted: 'The panel did not reach a quorum before the deadline. The default split every party signed when the terms were registered was paid.',
    party: 'Party',
    account: 'Account',
    received: 'Received',
    panelH: 'Panel',
    voted: 'voted',
    quorum: 'Quorum',
    evidence: 'Evidence filed',
    evidenceWindow: 'Evidence window',
    votingWindow: 'Voting window',
    until: (d) => `until ${d}`,
    contract: 'Contract',
    escrow: 'Escrow',
    foot: 'This award was read directly from the Stellar chain. No single person signed it; every step is recorded on chain.',
    langLabel: 'Language of the award',
  },
  es: {
    locale: 'es-CL',
    sub: 'Laudo arbitral',
    back: 'Volver al caso',
    print: 'Imprimir o guardar como PDF',
    seeCase: 'Ver el caso',
    notYet: 'Este caso aún no termina, así que no hay laudo.',
    unknownBuild: 'Atención: este escrow no ejecuta una versión de Trustless Work que Laudo conozca. Su título, roles y montos no están verificados.',
    kase: 'Caso',
    milestone: 'hito',
    theClient: 'el Cliente',
    theProvider: 'el Freelancer',
    client: 'Cliente',
    provider: 'Freelancer',
    intro: (x) => ['En la disputa sobre ', x.title, `, entre ${x.client} y ${x.provider}, por un escrow de Trustless Work de ${x.amount}, abierta el ${x.date}:`],
    settled: 'Las partes llegaron a un acuerdo mediante ofertas selladas. Sus ofertas reveladas se cruzaron y Laudo pagó el punto medio, sin intervención del panel.',
    panel: (w, n, q) => `Tras el plazo de pruebas, ${w} de ${n} miembros del panel votaron por el mismo reparto, alcanzando el quórum de ${q}. Laudo ejecutó esa decisión.`,
    defaulted: 'El panel no alcanzó el quórum antes del plazo. Se pagó el reparto por defecto que todas las partes firmaron al registrar los términos.',
    party: 'Parte',
    account: 'Cuenta',
    received: 'Recibió',
    panelH: 'Panel',
    voted: 'votó',
    quorum: 'Quórum',
    evidence: 'Pruebas presentadas',
    evidenceWindow: 'Plazo de pruebas',
    votingWindow: 'Plazo de votación',
    until: (d) => `hasta el ${d}`,
    contract: 'Contrato',
    escrow: 'Escrow',
    foot: 'Este laudo fue leído directamente de la cadena de Stellar. Ninguna persona lo firmó por sí sola; cada paso quedó registrado on-chain.',
    langLabel: 'Idioma del laudo',
  },
  tr: {
    locale: 'tr-TR',
    sub: 'Hakem kararı',
    back: 'Davaya dön',
    print: 'Yazdır veya PDF olarak kaydet',
    seeCase: 'Davayı gör',
    notYet: 'Bu dava henüz sonuçlanmadı, bu yüzden bir karar yok.',
    unknownBuild: 'Uyarı: bu emanet hesabı Laudo’nun tanıdığı bir Trustless Work sürümünü çalıştırmıyor. Başlığı, rolleri ve tutarları doğrulanmamıştır.',
    kase: 'Dava',
    milestone: 'aşama',
    theClient: 'Müşteri',
    theProvider: 'Serbest Çalışan',
    client: 'Müşteri',
    provider: 'Serbest Çalışan',
    intro: (x) => [`${x.date} tarihinde açılan, ${x.client} ile ${x.provider} arasındaki ve ${x.amount} tutarındaki Trustless Work emanet hesabına ilişkin `, x.title, ' uyuşmazlığında:'],
    settled: 'Taraflar mühürlü tekliflerle uzlaştı. Açıklanan teklifleri örtüştü ve Laudo, panele gitmeden orta noktayı ödedi.',
    panel: (w, n, q) => `Delil süresinin ardından ${n} panel üyesinden ${w} kişi aynı paylaşıma oy verdi ve ${q} kişilik yeter sayı sağlandı. Laudo bu kararı uyguladı.`,
    defaulted: 'Panel, süre dolmadan yeter sayıya ulaşamadı. Şartlar kaydedilirken tüm tarafların imzaladığı varsayılan paylaşım ödendi.',
    party: 'Taraf',
    account: 'Hesap',
    received: 'Aldığı tutar',
    panelH: 'Panel',
    voted: 'oy verdi',
    quorum: 'Yeter sayı',
    evidence: 'Sunulan delil',
    evidenceWindow: 'Delil süresi',
    votingWindow: 'Oylama süresi',
    until: (d) => `${d} tarihine kadar`,
    contract: 'Akıllı sözleşme',
    escrow: 'Emanet hesabı',
    foot: 'Bu karar doğrudan Stellar ağından okundu. Hiçbir kişi onu tek başına imzalamadı; her adım zincir üzerinde kayıtlıdır.',
    langLabel: 'Kararın dili',
  },
  pt: {
    locale: 'pt-BR',
    sub: 'Sentença arbitral',
    back: 'Voltar ao caso',
    print: 'Imprimir ou salvar como PDF',
    seeCase: 'Ver o caso',
    notYet: 'Este caso ainda não terminou, então não há laudo.',
    unknownBuild: 'Atenção: este escrow não executa uma versão do Trustless Work que o Laudo conheça. O título, os papéis e os valores não foram verificados.',
    kase: 'Caso',
    milestone: 'etapa',
    theClient: 'o Cliente',
    theProvider: 'o Freelancer',
    client: 'Cliente',
    provider: 'Freelancer',
    intro: (x) => ['Na disputa sobre ', x.title, `, entre ${x.client} e ${x.provider}, referente a um escrow da Trustless Work de ${x.amount}, aberta em ${x.date}:`],
    settled: 'As partes chegaram a um acordo por ofertas seladas. As ofertas reveladas se sobrepuseram e o Laudo pagou o ponto médio, sem o painel.',
    panel: (w, n, q) => `Após o prazo de provas, ${w} de ${n} membros do painel votaram pela mesma divisão, atingindo o quórum de ${q}. O Laudo executou essa decisão.`,
    defaulted: 'O painel não atingiu o quórum antes do prazo. Foi paga a divisão padrão que todas as partes assinaram ao registrar os termos.',
    party: 'Parte',
    account: 'Conta',
    received: 'Recebeu',
    panelH: 'Painel',
    voted: 'votou',
    quorum: 'Quórum',
    evidence: 'Provas apresentadas',
    evidenceWindow: 'Prazo de provas',
    votingWindow: 'Prazo de votação',
    until: (d) => `até ${d}`,
    contract: 'Contrato',
    escrow: 'Escrow',
    foot: 'Este laudo foi lido diretamente da rede Stellar. Nenhuma pessoa o assinou sozinha; cada etapa está registrada na blockchain.',
    langLabel: 'Idioma do laudo',
  },
}

export const isAwardLang = (s: string | null): s is AwardLang => !!s && AWARD_LANGS.some((l) => l.id === s)
