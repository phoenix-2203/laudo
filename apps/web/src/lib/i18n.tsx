import { createContext, useContext, useState, type ReactNode } from 'react'

export type Lang = 'en' | 'es'

const en = {
  'nav.try': 'Try it live',
  'nav.check': 'Check an escrow',
  'nav.proof': 'Proof',
  'nav.builders': 'Builders',
  'nav.history': 'History',
  'net.testnet': 'Testnet',
  'net.mainnet': 'Mainnet',

  'home.h1': 'Settle it between you. Or let a panel decide.',
  'home.lede': 'Laudo is a dispute layer for any Trustless Work escrow. Both sides make a sealed offer first. If they don’t meet, a panel the parties agreed on decides. If nobody acts, a split you set in advance is paid. No single key decides.',
  'home.try': 'Try it live, 3 minutes',
  'home.check': 'Check an escrow',
  'home.cardTitle': 'A real case on testnet',
  'home.cardFoot': 'Read from the chain just now',

  'endings.h2': 'Every dispute ends one of three ways',
  'endings.lede': 'The terms are signed by everyone before any money moves, and they can’t be changed afterwards.',
  'endings.settle.h': 'You settle',
  'endings.settle.p': 'Client and freelancer each seal an offer. If they overlap, Laudo pays the midpoint. Nobody sees the other’s number unless there’s a deal, so there’s no reason to bluff.',
  'endings.panel.h': 'The panel decides',
  'endings.panel.p': 'If the offers don’t meet, each side files evidence. Then the panel both sides picked votes. When a quorum agrees on a split, anyone can carry it out.',
  'endings.silence.h': 'Nobody acts',
  'endings.silence.p': 'If the panel stays silent past the deadline, the default split agreed at the start is paid. Funds can’t sit frozen forever.',

  'check.h2': 'Who can move the money in your escrow?',
  'check.lede': 'Paste a Trustless Work escrow contract ID. Laudo reads it straight from the chain and shows who resolves its disputes.',
  'check.placeholder': 'Escrow contract ID (starts with C)',
  'check.go': 'Check',
  'check.bad': 'That isn’t a contract ID. It starts with C and is 56 characters long.',

  'scan.h2': 'What mainnet looks like today',
  'scan.lede': 'We read every Trustless Work escrow on Stellar mainnet that has paid a fee (December 2026). Totals only, no addresses.',
  'scan.escrows': 'escrows between two different parties',
  'scan.usdc': 'USDC those escrows were set up to hold',
  'scan.single': 'name exactly one dispute resolver',
  'scan.disputes': 'mainnet disputes so far, each resolved by one key',
  'scan.credit': 'Trustless Work built the escrows; Laudo plugs into them without changing a line of their code.',

  'try.h1': 'Try it live',
  'try.lede': 'You play the freelancer. A bot plays the client, and three bots sit on the panel. Everything below happens on Stellar testnet with real transactions.',
  'try.who': 'Sign in as the freelancer',
  'try.passkey': 'Use a passkey',
  'try.passkeyNew': 'Create a passkey wallet',
  'try.varial': 'Use Varial (Freighter)',
  'try.quick': 'Use a quick test key',
  'try.quickNote': 'A throwaway testnet key kept in this browser only.',
  'try.start': 'Set up the escrow',
  'try.step.accounts': 'Create testnet accounts for the client and panel',
  'try.step.deploy': 'Deploy a Trustless Work escrow',
  'try.step.init': 'Name Laudo as its only dispute resolver',
  'try.step.terms': 'Both of you sign the dispute terms',
  'try.step.fund': 'The client funds 100 XLM',
  'try.step.dispute': 'The client disputes the work',
  'try.step.open': 'Laudo opens a case',
  'try.choose': 'How should this end?',
  'try.offer.h': 'Make a sealed offer',
  'try.offer.p': 'Ask for a share. If the client’s hidden limit covers it, you settle at the midpoint.',
  'try.panel.h': 'Let the panel decide',
  'try.panel.p': 'File your evidence. The panel votes once the evidence window closes.',
  'try.silence.h': 'Do nothing',
  'try.silence.p': 'Wait out both windows. The default 50/50 split is paid.',
  'try.ask': 'Your ask',
  'try.seal': 'Seal and reveal my offer',
  'try.noDeal': 'No deal: the client’s limit was below your ask. A new round starts, or let the panel decide.',
  'try.evidence': 'Link to your evidence',
  'try.file': 'File evidence',
  'try.waitEvidence': 'Evidence window closes',
  'try.waitVote': 'Voting window closes',
  'try.votes': 'Panel members vote',
  'try.execute': 'Pay out',
  'try.done.Settled': 'Settled between you',
  'try.done.PanelDecision': 'The panel decided',
  'try.done.DefaultApplied': 'The default split was paid',
  'try.award': 'Read the award',
  'try.again': 'Start another case',
  'try.you': 'You, the freelancer',
  'try.client': 'Client (bot)',

  'case.h1': 'Escrow',
  'case.loading': 'Reading the escrow from the chain…',
  'case.notFound': 'No Trustless Work escrow at this address on',
  'case.unknownBuild': 'This contract isn’t a Trustless Work escrow build Laudo knows.',
  'case.resolvers': 'Dispute resolvers',
  'case.single': 'One key decides every dispute on this escrow.',
  'case.laudo': 'Laudo resolves disputes on this escrow. No single key can move the money.',
  'case.notLaudo': 'Laudo isn’t a resolver here.',
  'case.terms': 'Dispute terms',
  'case.noTerms': 'Laudo is the resolver but nobody has registered terms yet. Don’t fund this escrow until both sides have signed them: without terms, a dispute can only be settled once everyone signs terms later.',
  'case.panel': 'Panel',
  'case.quorum': 'Quorum',
  'case.windows': 'Windows',
  'case.default': 'If nobody acts',
  'case.timeline': 'Case',
  'case.evidence': 'Evidence',
  'case.votes': 'Votes',
  'case.offers': 'Sealed offers',
  'case.award': 'Open the award',
  'case.actions': 'What you can do',
  'case.connect': 'Sign in to act on this case.',

  'award.title': 'Laudo arbitral',
  'award.sub': 'Arbitral award',
  'award.print': 'Print or save as PDF',
  'award.notYet': 'This case hasn’t ended yet, so there is no award.',

  'proof.h1': 'Proof',
  'proof.lede': 'Every claim on this site links to a transaction you can open on a block explorer.',
  'proof.runs': 'Testnet runs against all four Trustless Work builds',
  'proof.refusals': 'Attacks Laudo refused',
  'proof.tests': 'The contract’s tests run against the real Trustless Work escrow code, all four builds.',

  'builders.h1': 'Add Laudo to your escrows',
  'builders.lede': 'Set Laudo as the only dispute resolver when you create the escrow, then register terms. Your escrow code doesn’t change.',

  'wallet.signIn': 'Sign in',
  'wallet.signOut': 'Sign out',
  'common.tx': 'transaction',
  'common.loading': 'Loading…',
  'common.retry': 'Try again',
  'foot.built': 'Built for Build Your Bridge, December 2026.',
}

type Key = keyof typeof en

const es: Record<Key, string> = {
  'nav.try': 'Pruébalo en vivo',
  'nav.check': 'Revisar un escrow',
  'nav.proof': 'Pruebas',
  'nav.builders': 'Integrar',
  'nav.history': 'Historial',
  'net.testnet': 'Testnet',
  'net.mainnet': 'Mainnet',

  'home.h1': 'Arréglenlo entre ustedes. O que decida un panel.',
  'home.lede': 'Laudo es una capa de disputas para cualquier escrow de Trustless Work. Primero, ambas partes hacen una oferta sellada. Si no coinciden, decide un panel que ambos eligieron. Si nadie actúa, se paga un reparto fijado de antemano. Ninguna llave decide sola.',
  'home.try': 'Pruébalo en vivo, 3 minutos',
  'home.check': 'Revisar un escrow',
  'home.cardTitle': 'Un caso real en testnet',
  'home.cardFoot': 'Leído de la cadena ahora mismo',

  'endings.h2': 'Toda disputa termina de una de tres formas',
  'endings.lede': 'Todos firman los términos antes de que se mueva el dinero, y no se pueden cambiar después.',
  'endings.settle.h': 'Llegan a acuerdo',
  'endings.settle.p': 'Cliente y freelancer sellan una oferta cada uno. Si se cruzan, Laudo paga el punto medio. Nadie ve la cifra del otro si no hay acuerdo, así que no conviene inflarla.',
  'endings.panel.h': 'Decide el panel',
  'endings.panel.p': 'Si las ofertas no se cruzan, cada parte presenta pruebas. Luego vota el panel que ambos eligieron. Cuando un quórum coincide en un reparto, cualquiera puede ejecutarlo.',
  'endings.silence.h': 'Nadie actúa',
  'endings.silence.p': 'Si el panel no vota antes del plazo, se paga el reparto acordado al inicio. Los fondos no pueden quedar congelados para siempre.',

  'check.h2': '¿Quién puede mover el dinero de tu escrow?',
  'check.lede': 'Pega el ID de contrato de un escrow de Trustless Work. Laudo lo lee directo de la cadena y muestra quién resuelve sus disputas.',
  'check.placeholder': 'ID del contrato del escrow (empieza con C)',
  'check.go': 'Revisar',
  'check.bad': 'Eso no es un ID de contrato. Empieza con C y tiene 56 caracteres.',

  'scan.h2': 'Cómo se ve mainnet hoy',
  'scan.lede': 'Leímos cada escrow de Trustless Work en mainnet de Stellar que ha pagado una comisión (diciembre de 2026). Solo totales, sin direcciones.',
  'scan.escrows': 'escrows entre dos partes distintas',
  'scan.usdc': 'USDC que esos escrows debían custodiar',
  'scan.single': 'tienen exactamente un resolvedor de disputas',
  'scan.disputes': 'disputas en mainnet hasta ahora, cada una resuelta por una sola llave',
  'scan.credit': 'Trustless Work construyó los escrows; Laudo se conecta a ellos sin cambiar una línea de su código.',

  'try.h1': 'Pruébalo en vivo',
  'try.lede': 'Tú eres el freelancer. Un bot es el cliente y tres bots forman el panel. Todo ocurre en Stellar testnet con transacciones reales.',
  'try.who': 'Entra como freelancer',
  'try.passkey': 'Usar una passkey',
  'try.passkeyNew': 'Crear una billetera con passkey',
  'try.varial': 'Usar Varial (Freighter)',
  'try.quick': 'Usar una llave de prueba',
  'try.quickNote': 'Una llave desechable de testnet, guardada solo en este navegador.',
  'try.start': 'Crear el escrow',
  'try.step.accounts': 'Crear cuentas de testnet para el cliente y el panel',
  'try.step.deploy': 'Desplegar un escrow de Trustless Work',
  'try.step.init': 'Nombrar a Laudo como su único resolvedor',
  'try.step.terms': 'Ambos firman los términos de disputa',
  'try.step.fund': 'El cliente deposita 100 XLM',
  'try.step.dispute': 'El cliente disputa el trabajo',
  'try.step.open': 'Laudo abre un caso',
  'try.choose': '¿Cómo debería terminar?',
  'try.offer.h': 'Hacer una oferta sellada',
  'try.offer.p': 'Pide una parte. Si el límite oculto del cliente la cubre, se cierra en el punto medio.',
  'try.panel.h': 'Que decida el panel',
  'try.panel.p': 'Presenta tus pruebas. El panel vota cuando cierra el plazo de pruebas.',
  'try.silence.h': 'No hacer nada',
  'try.silence.p': 'Espera ambos plazos. Se paga el reparto por defecto, 50/50.',
  'try.ask': 'Lo que pides',
  'try.seal': 'Sellar y revelar mi oferta',
  'try.noDeal': 'Sin acuerdo: el límite del cliente era menor que lo que pediste. Empieza otra ronda, o deja que decida el panel.',
  'try.evidence': 'Enlace a tus pruebas',
  'try.file': 'Presentar pruebas',
  'try.waitEvidence': 'Cierra el plazo de pruebas',
  'try.waitVote': 'Cierra el plazo de votación',
  'try.votes': 'Vota el panel',
  'try.execute': 'Pagar',
  'try.done.Settled': 'Acuerdo entre las partes',
  'try.done.PanelDecision': 'Decidió el panel',
  'try.done.DefaultApplied': 'Se pagó el reparto por defecto',
  'try.award': 'Leer el laudo',
  'try.again': 'Abrir otro caso',
  'try.you': 'Tú, el freelancer',
  'try.client': 'Cliente (bot)',

  'case.h1': 'Escrow',
  'case.loading': 'Leyendo el escrow desde la cadena…',
  'case.notFound': 'No hay un escrow de Trustless Work en esta dirección en',
  'case.unknownBuild': 'Este contrato no es una versión de escrow de Trustless Work que Laudo conozca.',
  'case.resolvers': 'Resolvedores de disputas',
  'case.single': 'Una sola llave decide cada disputa de este escrow.',
  'case.laudo': 'Laudo resuelve las disputas de este escrow. Ninguna llave puede mover el dinero sola.',
  'case.notLaudo': 'Laudo no es resolvedor aquí.',
  'case.terms': 'Términos de disputa',
  'case.noTerms': 'Laudo es el resolvedor, pero nadie ha registrado términos todavía. No fondees este escrow hasta que ambas partes los firmen: sin términos, una disputa solo se resuelve cuando todos firmen términos más adelante.',
  'case.panel': 'Panel',
  'case.quorum': 'Quórum',
  'case.windows': 'Plazos',
  'case.default': 'Si nadie actúa',
  'case.timeline': 'Caso',
  'case.evidence': 'Pruebas',
  'case.votes': 'Votos',
  'case.offers': 'Ofertas selladas',
  'case.award': 'Abrir el laudo',
  'case.actions': 'Lo que puedes hacer',
  'case.connect': 'Entra para actuar en este caso.',

  'award.title': 'Laudo arbitral',
  'award.sub': 'Arbitral award',
  'award.print': 'Imprimir o guardar como PDF',
  'award.notYet': 'Este caso aún no termina, así que no hay laudo.',

  'proof.h1': 'Pruebas',
  'proof.lede': 'Cada afirmación de este sitio enlaza a una transacción que puedes abrir en un explorador.',
  'proof.runs': 'Ejecuciones en testnet contra las cuatro versiones de Trustless Work',
  'proof.refusals': 'Ataques que Laudo rechazó',
  'proof.tests': 'Las pruebas del contrato corren contra el código real de los escrows de Trustless Work, las cuatro versiones.',

  'builders.h1': 'Agrega Laudo a tus escrows',
  'builders.lede': 'Define a Laudo como único resolvedor al crear el escrow y luego registra los términos. El código de tu escrow no cambia.',

  'wallet.signIn': 'Entrar',
  'wallet.signOut': 'Salir',
  'common.tx': 'transacción',
  'common.loading': 'Cargando…',
  'common.retry': 'Reintentar',
  'foot.built': 'Hecho para Build Your Bridge, diciembre de 2026.',
}

const DICTS: Record<Lang, Record<Key, string>> = { en, es }

function initial(): Lang {
  try {
    const s = localStorage.getItem('laudo.lang')
    if (s === 'en' || s === 'es') return s
  } catch { /* storage may be blocked */ }
  return typeof navigator !== 'undefined' && navigator.language?.startsWith('es') ? 'es' : 'en'
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string }>({
  lang: 'en', setLang: () => {}, t: (k) => en[k],
})

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(initial)
  const setLang = (l: Lang) => {
    set(l)
    try { localStorage.setItem('laudo.lang', l) } catch { /* ignore */ }
    document.documentElement.lang = l
  }
  return <Ctx.Provider value={{ lang, setLang, t: (k) => DICTS[lang][k] ?? en[k] }}>{children}</Ctx.Provider>
}

export const useT = () => useContext(Ctx)
export type { Key as I18nKey }
