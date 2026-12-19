<p><img src="docs/brand/wordmark-on-light.png" alt="Laudo" width="300"></p>

[English](README.md) · **Español**

[![CI](https://github.com/phoenix-2203/laudo/actions/workflows/ci.yml/badge.svg)](https://github.com/phoenix-2203/laudo/actions/workflows/ci.yml)
![Stellar testnet: en vivo](https://img.shields.io/badge/Stellar%20testnet-en%20vivo-8FD1AE)
![Pruebas del contrato: 24](https://img.shields.io/badge/pruebas%20del%20contrato-24%20pasan-success)
![Verificación: 40/40](https://img.shields.io/badge/verificaci%C3%B3n-40%2F40-success)
[![Licencia: MIT](https://img.shields.io/badge/Licencia-MIT-B9A6F2.svg)](LICENSE)

**Para plataformas sobre Trustless Work: que las partes resuelvan una disputa de escrow, o que decida un panel. Ninguna llave decide sola.**

Hoy, cada disputa en un escrow de Trustless Work la decide una sola dirección, el resolvedor de disputas. Laudo es un
contrato de Soroban que se nombra como ese resolvedor. Cuando un cliente y un freelancer no están de acuerdo, primero
cada uno sella una oferta; si las ofertas se cruzan, Laudo paga el punto medio de inmediato. Si no, cada parte presenta
pruebas y vota un panel que ambos firmaron. Si nadie actúa, se paga el reparto por defecto acordado al inicio. Ninguna
llave puede mover el dinero sola, el escrow nunca queda congelado y el código de Trustless Work no cambia.

*Laudo* es la decisión de un tribunal arbitral: un laudo arbitral.

- **Pruébalo en vivo, unos 3 minutos, sin billetera:** https://uselaudo.vercel.app/#/try (también en
  https://phoenix-2203.github.io/laudo/#/try). Entra con una passkey y corre un caso real en Stellar testnet, con
  cualquiera de los tres finales; el relayer de Laudo paga las comisiones.
- **Video demo (2:30):** [ver en YouTube](https://youtu.be/CCyoaDT4xp0)
- **Pitch deck (8 láminas, PDF, en inglés):** [docs/Laudo-pitch-deck.pdf](docs/Laudo-pitch-deck.pdf)
- **Verifica cada afirmación con un comando** (solo lectura, sin billetera, unos 20 segundos):
  `cd scripts/testnet && npm ci && node judge-check.mjs` pasa 39 de 39. Si antes corres `stellar contract build`,
  también comprueba que tu propia compilación coincide byte a byte con el contrato desplegado: 40 de 40.
- **Todos los casos hasta ahora:** el [Historial](https://uselaudo.vercel.app/#/history) lista cada caso de Laudo en
  testnet, leído de la cadena, con su resultado, su reparto y un filtro por billetera. El keeper guarda un índice de cada
  caso en la rama [`data`](https://github.com/phoenix-2203/laudo/blob/data/cases.json), así que ninguno desaparece tras la semana de eventos de testnet.
- **Un caso real, cada transacción enlazada:** [el caso de una billetera con passkey, decidido por el panel](#un-caso-real-paso-a-paso)
- **Registros de ejecución:** [`docs/runs/`](docs/runs/): los tres finales desde el sitio en vivo, y las cuatro versiones de escrow de Trustless Work.
- **Para desarrolladores:** [Agrega Laudo a tus escrows](https://uselaudo.vercel.app/#/builders), un campo del escrow más
  términos que ambas partes firman una vez, con paneles que puedes guardar y compartir.
- **El keeper:** cierra cada caso listo en testnet cada minuto desde el servidor de Laudo, con una tarea de GitHub como
  respaldo ([ejecuciones](https://github.com/phoenix-2203/laudo/actions/workflows/keeper.yml)).

Hecho para **Build Your Bridge** (Stellar Chile, Stellar Türkiye y Rise In), track **Open / Builder Tools**.
Herramientas del ecosistema: **Trustless Work**, **Passkey Kit / Smart Wallets** y **Reflector**.

![La página de inicio de Laudo en español: "Arréglenlo entre ustedes. O que decida un panel." junto a un caso real en testnet](docs/screens/home-es.png)

---

## Contenido

[El problema](#el-problema) · [Cómo funciona](#cómo-funciona) · [Un caso real, paso a paso](#un-caso-real-paso-a-paso) ·
[Qué hace distinto a Laudo](#qué-hace-distinto-a-laudo) · [Cómo se compara](#cómo-se-compara) ·
[Casos de uso](#casos-de-uso) · [Cuándo se mueve el dinero](#cuándo-se-mueve-el-dinero) ·
[Cómo usa las herramientas de Stellar](#cómo-usa-las-herramientas-de-stellar) · [En vivo en testnet](#en-vivo-en-testnet) ·
[Requisitos del hackathon](#requisitos-del-hackathon) · [Qué se ha verificado](#qué-se-ha-verificado) ·
[Modelo de confianza y límites](#modelo-de-confianza-y-límites) · [Arquitectura](#arquitectura) · [Ejecutarlo](#ejecutarlo) ·
[Hoja de ruta](#hoja-de-ruta) · [Equipo](#equipo) · [Licencia](#licencia)

---

## El problema

Un freelancer entrega, el cliente disputa y el dinero queda en un escrow de Trustless Work. Desde ese momento, una sola
dirección decide a dónde va cada unidad. La documentación de Trustless Work describe al resolvedor de disputas como
[la única dirección autorizada para intervenir](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-lifecycle/dispute-resolution)
una vez abierta la disputa.

Leímos cada escrow de Trustless Work en mainnet de Stellar que ha pagado una comisión a Trustless Work: 904 escrows al
12 de diciembre de 2026 ([cómo](scripts/scan/README.md)):

- **164** son entre dos partes distintas, creados para custodiar **52.989 USDC** en total.
- **Los 164 tienen exactamente un resolvedor de disputas.** Entre todos, hay solo 9 direcciones resolvedoras.
- En **110** de ellos, el resolvedor es la misma dirección que recibe el pago.
- Se han resuelto **10** disputas en mainnet, cada una por esa única llave.

Eso deja tres formas en que una disputa sale mal:

- **Una llave decide.** Si se pierde, el dinero queda atrapado; si se filtra, el dinero desaparece. Las llaves privadas
  comprometidas en servicios centralizados fueron el 88% de las criptomonedas robadas en el primer trimestre de 2025
  ([Chainalysis, vía The Block](https://www.theblock.co/amp/post/382477/crypto-hack-2025-chainalysis)).
- **Ser escuchado no es gratis.** En una gran plataforma de freelancers, el arbitraje lo hace una empresa externa y
  las dos partes reparten su tarifa ([ayuda de Upwork](https://support.upwork.com/hc/en-us/articles/14044146250259)). El freelancer promedio
  impago pierde unos [6.000 dólares al año](https://blog.freelancersunion.org/2015/12/10/costs-nonpayment/), el 13% de sus ingresos.
- **Nadie actúa, nada se mueve.** El escrow no tiene plazo para su resolvedor, así que uno que nunca aparece deja los
  fondos bloqueados.

### Lo que piden los builders

Equipos que construyen sobre Trustless Work han señalado el mismo vacío en issues públicos de GitHub:

| Issue | Qué dice | Estado |
|---|---|---|
| [Thalos-Infrastructure/ThalosFrontend#214](https://github.com/Thalos-Infrastructure/ThalosFrontend/issues/214) | Thalos, una plataforma sobre Trustless Work, señaló en octubre que Trustless Work solo ejecuta lo que firma el resolvedor, y propuso una ventana de 24 a 48 horas en la que ambas partes proponen un reparto, luego un panel de 3 revisores externos con quórum y plazo, luego una salida por escrito, y un resolvedor que solo ejecuta el resultado. | Abierto, desde el 19 oct 2026 |
| [trustlesswork-smart-contract-stellar#132](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/issues/132) | Una app de intercambio entre dos personas dejó Trustless Work para más adelante: un escrow que nunca se libera solo puede reembolsarse a través del resolvedor. Pide un plazo on-chain. | Abierto, desde el 17 oct 2026 |
| [trustlesswork-smart-contract-stellar#109](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/issues/109) y [#119](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/issues/119) | El contrato v2 de Trustless Work ya impide que el resolvedor sea también la plataforma o quien cobra, y llama a esa superposición un conflicto de interés. Los 110 escrows de mainnet de arriba son anteriores a esta regla. | Cerrados (corregido en v2) |

Laudo es ese flujo como contrato: primero ofertas selladas, luego un panel que ambas partes aceptaron, y luego un
reparto por defecto que cualquiera puede ejecutar cuando vence el plazo.

**Primera integración de otro equipo (prueba en testnet).** [BountyBox](https://github.com/theguynextd0r/bountybox), un escrow de bug bounties también creado para Build Your Bridge,
probó Laudo en un bounty, aparte de su flujo principal. Usa Trustless Work **v1**, así que usó el
[Laudo compatible con v1](https://github.com/phoenix-2203/laudo/tree/laudo-v1/integrations/trustless-work-v1). La API de
Trustless Work aceptó a Laudo como resolvedor del bounty de prueba
[BB-004](https://stellar.expert/explorer/testnet/contract/CAX56GF3QQZCBEKUC5BB3Q54DDIMXZSBIHQRBR2CGP77IUYMZGOTN2UC). Las wallets de BountyBox
[firmaron los términos](https://stellar.expert/explorer/testnet/tx/693335a9960892b3ffff7f11f0de414e603c8c2e5a14f65d5d08e9b0af4d9f09) antes de fondear y
[abrieron el caso](https://stellar.expert/explorer/testnet/tx/dbee1fa0b5b5bee0e5076769ed06485dc44f704c69f9a96fb91fc0ac07fa5806). Las ofertas de 60% y 40%
se cruzaron y la [última revelación pagó 50/50](https://stellar.expert/explorer/testnet/tx/ca261ea82c32314e34e264461bb5989123d431915a38cd2e1dfecd7afa68a36b):
4,935 USDC a cada parte después del 1% de BountyBox y el 0,3% de Trustless Work, sin llave de resolvedor, unos seis
minutos después de abrir el caso.

## Cómo funciona

```
 Disputa abierta en Trustless Work
            │
            ▼
   Laudo abre un caso ──► ambas partes sellan una oferta (sha256 de la parte + sal)
            │                       │
            │             ¿se cruzan? ┴─► sí: Laudo paga el punto medio. Acuerdo.
            │                         └─► no: nada se filtra; otra ronda, o…
            ▼
   Plazo de pruebas: cada parte presenta enlaces y su SHA-256
            ▼
   Plazo de votación: el panel vota un reparto
            │
            ├─► hay quórum ─────────────► cualquiera ejecuta ──► se paga lo votado
            └─► sin quórum al vencer ───► cualquiera ejecuta ──► se paga el reparto por defecto
```

| Pieza | Qué hace |
|---|---|
| **Términos** (`register`) | Antes de mover dinero, el admin del escrow y cada parte firman el panel, el quórum (mayoría), los plazos de pruebas y votación (de 1 minuto a 90 días) y el reparto por defecto. Laudo se niega si no es el único resolvedor del escrow. Los términos no cambian. |
| **Ofertas selladas** (`seal_offer`, `reveal_offer`) | Cada parte se compromete con una parte oculta. Si la oferta del cliente cubre lo que pide el freelancer, el caso se cierra en el punto medio, sin panel. Si no, ninguno conoce la cifra del otro. |
| **Pruebas** (`file_evidence`) | Hasta 5 enlaces por parte, cada uno con su SHA-256, para que nadie cambie un archivo después. |
| **Votos** (`vote`) | Cada miembro del panel vota una vez, dentro del plazo, un reparto entre las partes del escrow. |
| **Pago** (`execute`) | Cualquiera puede llamarlo. Laudo llama al propio `resolve_dispute` del escrow, que ve actuar a su resolvedor sin ninguna llave. |
| **Fondos retenidos** (`claim`) | Si un receptor no puede aceptar el token (sin trustline o con la cuenta eliminada), Laudo guarda su parte hasta que la reclame. Nadie más queda bloqueado. |

Un solo despliegue de Laudo atiende cualquier número de escrows, cada uno con sus términos. El contrato está en
[`contracts/laudo/src/lib.rs`](contracts/laudo/src/lib.rs).

## Un caso real, paso a paso

Jugado el 13 de diciembre de 2026 en el sitio en vivo, por un freelancer que entró con una passkey (una billetera
inteligente de Passkey Kit, [`CDR3UNER…`](https://stellar.expert/explorer/testnet/contract/CDR3UNERX4SH6ZYTTXOLWJDR5BJELHNZMJS5T37LE4R5JGZ7ME6TUDCO)).
Un bot es el cliente y tres bots forman el panel. Cada paso es una transacción real
([registro](docs/runs/try-live-panel-2026-12-13.json)).

1. **Se despliega un escrow de Trustless Work** ([`87130aec…`](https://stellar.expert/explorer/testnet/tx/87130aec9a9345606aed33a8c566f597ba208dbc3a43d5c1a55f306ebaf6c9df))
   y **se inicializa con Laudo como único resolvedor** ([`59f1a526…`](https://stellar.expert/explorer/testnet/tx/59f1a52671382c9c4b353f3c609d1dff943fd51e15faad588d6ef270e2a75a7b)).
2. **El cliente y la passkey del freelancer firman los términos:** panel de 3, quórum de 2, plazos de 60 segundos, 50/50
   si nadie actúa ([`31e7e0da…`](https://stellar.expert/explorer/testnet/tx/31e7e0da3cab7229332147f0913bc6d1da027b5d8e7a725a4bde4bb3b82e3353)).
3. **El cliente deposita 100 XLM** ([`8a5960ac…`](https://stellar.expert/explorer/testnet/tx/8a5960ac863271f44a1c17acc03fb5225bae992f5717044ece0698d5984672da))
   y luego **disputa en Trustless Work** ([`a82d4953…`](https://stellar.expert/explorer/testnet/tx/a82d49536fd00fd4e856c55dca80e71fe9778970005fbe29872b4e4cefaf6f27)).
4. **Laudo abre el caso** ([`6d33415d…`](https://stellar.expert/explorer/testnet/tx/6d33415de037b7e538bf571967f31433652c922227d90bf13c5cc208456e71a8)).
5. **Ambas partes sellan ofertas:** el cliente ([`6c480565…`](https://stellar.expert/explorer/testnet/tx/6c4805653345105ea82b296fc2394df547ab64d9a42a615bca900ea32ca8813b)),
   el freelancer pidiendo el 90% ([`1178199b…`](https://stellar.expert/explorer/testnet/tx/1178199b735ca074d790eaff3172291d2ff7defa216a24e08a775df9c09bd905)).
6. **Ambas revelan; no se cruzan**, así que no se paga nada y ninguna cifra decide nada
   ([`2c6b469f…`](https://stellar.expert/explorer/testnet/tx/2c6b469f068bbe98b5458d5c12a1843b9db7af102a4510b4a57a5d0124cf4dc6),
   [`5f2d6d1c…`](https://stellar.expert/explorer/testnet/tx/5f2d6d1c78c516400d3b611c294d4ceebaed713dce12cb5fcfbd9235bf142ea1)).
7. **Cada parte presenta pruebas** con su SHA-256 ([`63f439f9…`](https://stellar.expert/explorer/testnet/tx/63f439f9b427b25d9e11863aa87096260cc402a53a79d021c72be1bbc169540e),
   [`722edd2e…`](https://stellar.expert/explorer/testnet/tx/722edd2e2acc1fc907262d8cc41fb38466321edc0f90a1b745954369d2e4d2e9)).
8. **Dos de tres miembros del panel votan 70% para el freelancer** al cerrar el plazo de pruebas
   ([`907e92c6…`](https://stellar.expert/explorer/testnet/tx/907e92c66998eb9d1225b8044b72798e7858ef966b69db1b7928da4ec96ba596),
   [`848f9af1…`](https://stellar.expert/explorer/testnet/tx/848f9af139411a522f582a2b2a65fb7e9dc16ef8a57a2fdeb5c795ed8a4616da)).
9. **Cualquiera ejecuta, y Laudo paga 70/30 a través del propio `resolve_dispute` del escrow**
   ([`ac860639…`](https://stellar.expert/explorer/testnet/tx/ac860639b0085d5c79ca4a88e26debfa078a7e1361367dcd6d557b27cd033ee8)).
   El laudo se lee luego desde la cadena en
   [`#/award/testnet/CBBEMZZZ…`](https://uselaudo.vercel.app/#/award/testnet/CBBEMZZZF4SHRRMHKUUGZBFFKQEMEHKV7K7OAEECPPHHO7BFS4X4Q3SL).

Los otros dos finales corrieron igual esa misma noche: **acuerdo por ofertas selladas**, toda la ejecución en 74 segundos
([registro](docs/runs/try-live-settle-2026-12-13.json), revelación [`e04ee488…`](https://stellar.expert/explorer/testnet/tx/e04ee4880d6e7514993ff57d29df22632af98cbb1d0cb9472e79ee7c1f9df52a)),
y **el reparto por defecto pagado cuando nadie actuó** ([registro](docs/runs/try-live-silence-2026-12-13.json),
ejecución [`fec0a7c1…`](https://stellar.expert/explorer/testnet/tx/fec0a7c1a777202cc1d455d6a7e8dddb257d0fe51d48afa74e2c20e358e09ae3)).

## Qué hace distinto a Laudo

- **Primero el acuerdo, luego el juicio.** Las ofertas selladas dan a ambas partes una forma privada de encontrarse en
  el medio antes de que intervenga nadie más. Es el método de doble ciego que las aseguradoras han usado en más de
  [200.000 disputas](https://www.cbinsights.com/investor/cybersettlecom), aquí exigido por un contrato.
- **Ninguna llave puede mover el dinero.** Laudo es un contrato sin admin y sin función de actualización. Una decisión
  necesita el quórum de un panel que todas las partes firmaron, y el pago pasa por el propio código del escrow.
- **Todo caso termina.** Acuerdo, decisión o reparto por defecto: tras el plazo de votación, cualquiera puede llamar a
  `execute`, y un keeper lo hace cada minuto, así que los fondos nunca quedan congelados esperando a alguien.
- **Se conecta a Trustless Work tal como es.** Maneja las cuatro versiones de escrow v2 (single y multi-release, de
  mainnet y la de desarrollo de la API de Trustless Work) y está probado contra su código real. Las plataformas cambian un
  campo del escrow, y ambas partes firman los términos una vez, antes de fondear.
  El soporte para **v1**, la versión que la API de Trustless Work y Escrow Blocks despliegan hoy, está en la
  [rama `laudo-v1`](https://github.com/phoenix-2203/laudo/tree/laudo-v1) y en vivo como un [despliegue aparte](https://stellar.expert/explorer/testnet/contract/CDKT5CMTMHFGSU6XL7C3XFGVBE4BI3ZFARZ6NBH2WR62NEFRQBZWFB64), con casos de ofertas y de panel
  [ejecutados sobre escrows v1 reales](https://github.com/phoenix-2203/laudo/blob/laudo-v1/docs/runs/laudo-v1-testnet-2026-12-18.json). Las nuevas versiones de Trustless Work se agregan igual, como despliegues
  nuevos, así que los casos en curso nunca cambian.
- **Sin frase de recuperación.** Las partes y el panel pueden firmar con una passkey, mediante una billetera
  inteligente de Passkey Kit.

## Cómo se compara

| | Laudo | Una llave resolvedora | Arbitraje de plataforma |
|---|---|---|---|
| Quién decide | Las partes, o un panel que ambas firmaron | Quien tenga la llave | Un árbitro externo |
| Costo para ser escuchado | Comisiones de red: unos 30 centavos de dólar por un caso completo en testnet | Gratis | La tarifa de un árbitro externo, repartida entre las dos partes ([Upwork](https://support.upwork.com/hc/en-us/articles/14044146250259)) |
| Si nadie actúa | El reparto por defecto al vencer el plazo | Los fondos quedan bloqueados | El escrow vuelve al cliente |
| Si se filtra una llave | No hay llave: es un contrato | Todo escrow que resuelve está en riesgo | No aplica |
| Un acuerdo privado primero | Sí, ofertas selladas | No | Mediación, luego arbitraje |
| Funciona con los escrows de Trustless Work tal cual | Sí, las cuatro versiones v2 | Sí | No |

## Casos de uso

| Uso | Quién | Estado |
|---|---|---|
| **Disputas entre clientes y freelancers** que se resuelven solas o van a un panel que nombra la plataforma | Marketplaces de freelancers sobre Trustless Work | **En vivo** en testnet: [Pruébalo en vivo](https://uselaudo.vercel.app/#/try) |
| **Disputas de hitos en un grant o premio de hackathon:** un panel de revisores decide un hito; los demás siguen fluyendo | Plataformas de grants, recompensas y hackathons | **En vivo** en testnet: multi-release, [registro](docs/runs/laudo2-testnet-2026-12-12.json) |
| **Ver quién puede mover el dinero** de cualquier escrow de Trustless Work, en testnet o mainnet | Quien vaya a financiar un escrow | **En vivo:** [Revisar un escrow](https://uselaudo.vercel.app/#/check) |
| **Presupuestos de contribuidores con un panel de responsables**, sin multisig que coordinar | DAOs y grupos de trabajo | Plan |
| **Un panel que la plataforma reutiliza:** se guarda una vez, se comparte como enlace, archivo o en una lista pública, y se revisa contra un escrow antes de firmar los términos | Plataformas y DAOs | **En vivo**, primer paso: [Builders](https://uselaudo.vercel.app/#/builders) |
| **Un keeper** que cierra solo los casos listos | Todos los anteriores | **En vivo** en testnet: [`keeper.yml`](.github/workflows/keeper.yml) |
| **El laudo en el idioma de las partes:** inglés, español, turco o portugués, como enlace | Partes y plataformas de LatAm y Türkiye | **En vivo:** [un laudo en turco](https://uselaudo.vercel.app/#/award/testnet/CBBEMZZZF4SHRRMHKUUGZBFFKQEMEHKV7K7OAEECPPHHO7BFS4X4Q3SL?lang=tr) |
| **Despliegue en mainnet** | Todos los anteriores | Plan |

## Cuándo se mueve el dinero

| Momento | Qué se mueve | Laudo registra |
|---|---|---|
| Se registran los términos | Nada | Panel, quórum, plazos, reparto por defecto, partes |
| El cliente financia el escrow | Cliente → escrow (Trustless Work) | Nada |
| Una parte disputa | Nada; el escrow se bloquea | Nada hasta que se abre un caso |
| Las ofertas se cruzan | Escrow → las dos partes en el punto medio, vía `resolve_dispute` del escrow | Resultado: acuerdo, montos pagados |
| Hay quórum, o vence el plazo | Escrow → partes según lo votado, o según el reparto por defecto | Resultado: decisión del panel o por defecto |
| Un receptor no puede aceptar el token | Su parte va a Laudo y espera | Monto retenido; `claim` lo paga cuando pueda recibir |

La comisión del protocolo de Trustless Work y la de la plataforma salen del escrow como siempre. Laudo no cobra comisión.

## Cómo usa las herramientas de Stellar

| Herramienta | Qué hace en Laudo | Dónde |
|---|---|---|
| **Trustless Work** (herramienta del ecosistema) | Laudo es el resolvedor de disputas de escrows de Trustless Work. Lee los roles y el saldo de cada escrow, se niega si no es el único resolvedor y paga mediante `resolve_dispute` con la forma de argumentos de cada una de las cuatro versiones v2. Las pruebas corren contra el código real de los escrows de Trustless Work, fijado por hash. Pruébalo en vivo despliega un escrow real de Trustless Work (la versión de testnet de su API) para cada visitante. | [`contracts/laudo/src/lib.rs`](contracts/laudo/src/lib.rs) (`EscrowKind`, `view_escrow`, `pay`), [`vendor/trustless-work/`](vendor/trustless-work/), [`apps/web/src/lib/demo.ts`](apps/web/src/lib/demo.ts) |
| **Passkey Kit / Smart Wallets** (herramienta del ecosistema) | Entrar con huella, rostro o PIN del dispositivo: Passkey Kit crea una billetera inteligente controlada por esa passkey, que firma términos, ofertas, pruebas y votos. Laudo la trata como cualquier otra dirección. El relayer de Laudo paga la comisión de red; solo paga llamadas a Laudo o el despliegue de una billetera de Passkey Kit, y no puede firmar por nadie. | [`apps/web/src/lib/passkey.ts`](apps/web/src/lib/passkey.ts), [`deploy/server/rules.mjs`](deploy/server/rules.mjs), [`apps/web/src/lib/submit.ts`](apps/web/src/lib/submit.ts), [`scripts/e2e/try-live.py`](scripts/e2e/try-live.py) |
| **Reflector** (herramienta del ecosistema) | La página del caso muestra cuánto vale hoy un escrow en moneda local (USD, EUR, BRL, MXN, ARS, y en mainnet más, como CLP y TRY). Lee el feed cripto de Reflector para el precio del token en USD y su feed fiat para el tipo de cambio, en la misma red que el escrow, y muestra cuándo se actualizó. Solo lectura: ningún pago depende de un precio. | [`apps/web/src/lib/reflector.ts`](apps/web/src/lib/reflector.ts), [`apps/web/src/components/LocalValue.tsx`](apps/web/src/components/LocalValue.tsx), revisado en [`judge-check.mjs`](scripts/testnet/judge-check.mjs) |
| **Soroban** | El contrato mismo: autorización con `require_auth`, llamadas entre contratos al escrow, tiempo del ledger para los plazos y SHA-256 para ofertas selladas y pruebas. | [`contracts/laudo/`](contracts/laudo/) (soroban-sdk 29.0.1) |
| **Stellar RPC** | El sitio lee escrows y casos directo de la cadena, en testnet y mainnet, sin backend. | [`apps/web/src/lib/chain.ts`](apps/web/src/lib/chain.ts) |

## En vivo en testnet

| Qué | Dirección | |
|---|---|---|
| Contrato Laudo | [`CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65`](https://stellar.expert/explorer/testnet/contract/CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65) | sha256 del wasm `8f3b02f4…4a04b85`, igual a `stellar contract build` de este repo |
| Sitio web | https://uselaudo.vercel.app/ (y https://phoenix-2203.github.io/laudo/) | Pruébalo en vivo, revisar un escrow, casos, laudos, [historial](https://uselaudo.vercel.app/#/history), pruebas, integrar |
| Servidor de Laudo | [`https://uselaudo.vercel.app/api/health`](https://uselaudo.vercel.app/api/health) | En un VPS, detrás de Vercel: el relayer de comisiones para billeteras con passkey, la lista pública de paneles y el keeper cada minuto ([`deploy/`](deploy/)) |
| Caso single-release (versión de mainnet), decidió el panel | [`CBX7RH4Q…`](https://stellar.expert/explorer/testnet/contract/CBX7RH4QRXQUWSBILSQDBI76KRWBFNL6WND52PUH5GY3J4L2TG4ZOWJZ) | [registro](docs/runs/laudo2-testnet-2026-12-12.json) |
| Caso single-release (versión de la API de Trustless Work), acuerdo | [`CDIQOISY…`](https://stellar.expert/explorer/testnet/contract/CDIQOISYZQJUHNWDJJ6QTEJAALXIQ7M762ZLKPU5CBUXC7FXAZE5TGE7) | ídem |
| Caso multi-release (versión de mainnet), reparto por defecto solo en el hito 1 | [`CCOIPQE2…`](https://stellar.expert/explorer/testnet/contract/CCOIPQE2THDVCCKM4CL67QEH3ZR7HDBLNIJ3KRDR3NOXOEE4JPNPGRDQ) | ídem |
| Caso multi-release (versión de desarrollo), cuenta del receptor eliminada, parte retenida y reclamada | [`CA4Q7W6Z…`](https://stellar.expert/explorer/testnet/contract/CA4Q7W6ZYS4GVBIMHRWNLPPN4P6WHOXZTFEZRT6PKKIDP2OT47GJOFQJ) | ídem |

La [página de Pruebas](https://uselaudo.vercel.app/#/proof) lista cada transacción de estas ejecuciones y los
ataques que el contrato rechazó en la cadena.

## Requisitos del hackathon

| Requisito | Dónde verlo |
|---|---|
| Una demo que funciona | [Pruébalo en vivo](https://uselaudo.vercel.app/#/try): tres finales, corridos el 13 de dic. ([registros](docs/runs/)) |
| Un README que diga qué hace, cómo ejecutarlo y qué herramientas de Stellar usa | Este archivo: [Ejecutarlo](#ejecutarlo), [Cómo usa las herramientas de Stellar](#cómo-usa-las-herramientas-de-stellar) |
| Un problema real para usuarios reales | [El problema](#el-problema), medido en mainnet ([escaneo](scripts/scan/README.md)) |
| Bono: dos o más herramientas del ecosistema | ✅ Trustless Work, ✅ Passkey Kit / Smart Wallets y ✅ Reflector, con rutas de archivos [arriba](#cómo-usa-las-herramientas-de-stellar) |
| Repo público, construido durante el evento | Este repo; el primer commit es del 11 de dic. de 2026, dentro del periodo del 8 al 20 de dic. |
| Track | Open / Builder Tools: un contrato al que otros builders se conectan, con una [página para integrar](https://uselaudo.vercel.app/#/builders) y bindings de TypeScript generados ([`packages/laudo-client`](packages/laudo-client)) |

Las capturas de pantalla están en el [README en inglés](README.md#screens).

## Qué se ha verificado

| Verificación | Dónde | Resultado |
|---|---|---|
| Pruebas del contrato contra el código real de los escrows de Trustless Work, las cuatro versiones | `cargo test`, [`test.rs`](contracts/laudo/src/test.rs), CI en cada push | 24 pasan |
| El riesgo de hoy, reproducido | prueba `a01` | uno de tres resolvedores solo mueve todo el saldo a una dirección externa |
| Términos: único resolvedor, todos firman, fijos, válidos | pruebas `b01`–`b06` | rechazos esperados |
| Decisiones del panel, quórum, plazos, externos, doble voto, doble ejecución, suplantación | pruebas `c01`–`c09` | solo paga un quórum, dentro de los plazos; lo demás se rechaza |
| Ofertas selladas: cruzadas se cierran en el punto medio, sin cruce no se filtra nada, los sellos obligan | pruebas `d01`–`d03` | como se diseñó, en cada versión |
| Saturación, ruta de comisiones, receptores que no pueden aceptar, pagos exactos en 60 repartos aleatorios | pruebas `e01`–`f02` | rechazado o pagado exacto |
| Un Laudo para escrows de distintas versiones | prueba `g01` | resueltos de forma independiente |
| Cada versión en testnet, con los ataques rechazados en vivo | [`scripts/testnet/laudo2.mjs`](scripts/testnet/laudo2.mjs), [registro](docs/runs/laudo2-testnet-2026-12-12.json) | 4 versiones, 3 resultados, rechazos registrados |
| El sitio en vivo, los tres finales, con passkey | [`scripts/e2e/try-live.py`](scripts/e2e/try-live.py), [registros](docs/runs/) | 3 de 3 |
| El relayer paga una billetera con passkey y luego un caso completo en el sitio de Vercel | [registro](docs/runs/try-live-panel-2026-12-14.json), [`rules.test.mjs`](deploy/server/rules.test.mjs) en CI | decidió el panel; llamadas a otros contratos rechazadas |
| El sitio en vivo con Varial (Freighter), firmado a mano en la extensión | [registro](docs/runs/try-varial-silence-2026-12-14.json) | se pagó el reparto por defecto |
| Un caso dejado abierto en el sitio en vivo, cerrado por el keeper tras el plazo de votación | [`keeper.mjs`](scripts/testnet/keeper.mjs), [registro](docs/runs/try-live-walk-away-2026-12-14.json) | cerrado, se pagó el reparto por defecto; la primera ejecución cerró además otros 14 casos abandonados |
| Código desplegado, código fijado, feeds de Reflector, cada caso y transacción registrados | [`scripts/testnet/judge-check.mjs`](scripts/testnet/judge-check.mjs) | 40 de 40 con una compilación local (39 de 39 sin ella) |
| Pruebas unitarias web (incluidos los paneles guardados), tipos, build | `npm test`, `npm run build` en `apps/web`, CI | 13 pasan |

## Modelo de confianza y límites

- **Laudo no guarda fondos ni tiene admin.** No hay función de actualización. Los únicos fondos que llega a guardar
  son la parte de un receptor que aún no puede aceptar el token, y solo ese receptor puede reclamarla.
- **Un miembro del panel no puede actuar solo**, votar dos veces, votar fuera de plazo ni pagar a nadie fuera de las
  partes del escrow. No puede ser parte, plataforma, admin ni el propio Laudo.
- **¿Quién elige el panel?** Lo propone quien crea el escrow, normalmente la plataforma; los términos rigen solo
  cuando el admin y todas las partes firman. Laudo hace que las reglas obliguen. No hace neutral a un panel ni le paga.
- **Las ofertas son privadas solo hasta revelarse.** Una oferta sellada es un hash; la parte aparece en la cadena al
  revelarla. El sitio guarda la sal de cada oferta en ese navegador y ofrece una copia para revelarla desde otro
  dispositivo.
- **Una prueba es un enlace y su hash.** El archivo vive donde apunte el enlace.

Límites conocidos, con honestidad:

- **Solo testnet.** El contrato aún no está en mainnet; el verificador de escrows ya lee mainnet.
- **El relayer corre en testnet,** financiado por Friendbot. En mainnet necesita XLM reales; si no responde, el sitio
  usa una cuenta desechable de testnet en el navegador.
- **El servidor de Laudo es un solo VPS** (relayer, lista de paneles, keeper rápido). Laudo no depende de él: el
  contrato, el sitio y el keeper de GitHub siguen funcionando sin él.
- **Laudo no paga al panel**, y nada lo clasifica ni lo examina.
- **El índice de casos vive en este repo** (la rama `data`), escrito por el keeper; cada entrada se puede revisar en la cadena.
- **El keeper corre cada minuto en el VPS,** con una tarea de GitHub como respaldo. Se pide cada 10 minutos, pero GitHub
  suele correr las tareas programadas con horas de separación, así que el VPS hace el trabajo real. Cualquiera puede llamar a `execute`.
- **Los paneles publicados son una lista simple,** con un límite de 5 por hora por dirección. Aún nada clasifica ni verifica un panel.
- **El valor de hoy es una guía, no una cotización.** Usa el último precio de Reflector; los feeds de testnet cubren menos monedas que mainnet.
- **Una corrida de Pruébalo en vivo se guarda en el navegador** donde empezó, entre pestañas y recargas, no en otro dispositivo.
- Laudo maneja escrows de hasta 8 partes y paneles de hasta 9 miembros.
- **Si una plataforma cambia el receptor del escrow después de firmar los términos,** el panel y el reparto por defecto
  siguen pagando solo a quienes firmaron, pero este despliegue deja que el nuevo receptor haga ofertas selladas. La rama
  `laudo-v1` limita también las ofertas a los firmantes (prueba B08); llega con el próximo despliegue.
- **Cualquiera puede desplegar un contrato que imite un escrow** y abrir un caso de Laudo con él. Solo puede mover su
  propio dinero, y la página del caso y el laudo avisan claramente cuando un escrow no ejecuta una versión de Trustless
  Work que Laudo conozca.
- **Registra los términos antes de fondear.** Si un escrow nombra a Laudo como único resolvedor pero nadie registró
  términos, una disputa no puede abrir caso hasta que todas las partes firmen términos, y la parte que va perdiendo puede
  negarse. La página del caso avisa de un escrow en este estado, y `laudo.ts` y la página de Builders registran los
  términos primero.
- **Una ronda de ofertas que no se cruza muestra ambos números.** Cada parte puede ofertar de nuevo en otra ronda.
- **Los términos y los casos quedan en la cadena 180 días desde su último uso,** y luego pasan al archivo de Stellar.
  Cualquiera puede restaurarlos por una pequeña comisión; no se pierde nada.

## Arquitectura

```
Navegador (React, sin backend)                            Stellar (Soroban)
  Pruébalo, casos, laudos ───────── Stellar RPC ──►  Contrato Laudo ── invoca ──► Escrow de Trustless Work
  billetera passkey (Passkey Kit) ── auth firmada ──►  (términos, casos,           (resolve_dispute paga
  o Varial, o una llave de prueba                      ofertas, votos)             a las partes)
```

La estructura del repo está en el [README en inglés](README.md#architecture).

## Ejecutarlo

Herramientas: Rust estable con `wasm32v1-none`, Stellar CLI 30.0.1, Node 22, Python 3 con Playwright.

```bash
# El contrato: 24 pruebas contra el código real de los escrows de Trustless Work
cargo test -- --test-threads=1
stellar contract build            # target/wasm32v1-none/release/laudo.wasm

# Verifica cada afirmación en la cadena de este README (solo lectura)
cd scripts/testnet && npm ci && node judge-check.mjs

# Cierra cada caso listo en testnet (lo que corre el keeper programado); --dry solo los lista
node keeper.mjs --dry

# Las cuatro versiones de Trustless Work en testnet (usa XLM de testnet e identidades del stellar CLI)
node laudo2.mjs                   # o LAUDO_ID=C... node laudo2.mjs
```

```bash
# El sitio web
cd packages/laudo-client && npm ci && cd ../tw-escrow-client && npm ci && cd ../../apps/web
npm ci
npm run dev                       # apunta al Laudo de testnet de arriba
npm test                          # pruebas unitarias
LIVE=1 npx vitest run src/lib/demo.live.test.ts   # los tres finales en testnet, desde Node

# El sitio en vivo de punta a punta, con passkey (pip install playwright && playwright install chromium)
python3 scripts/e2e/try-live.py --ending panel    # o settle, silence, o walk-away (para el keeper)
```

```bash
# El servidor opcional de Laudo, en un VPS con Ubuntu o Debian (relayer, lista de paneles, keeper cada minuto)
curl -fsSL https://raw.githubusercontent.com/phoenix-2203/laudo/main/deploy/install.sh | sudo bash
cd deploy/server && npm ci && npm test   # sus reglas de relay y paneles, en local
```

## Hoja de ruta

Hecho durante el evento, de la primera hoja de ruta: el keeper, un relayer de comisiones para billeteras con passkey (en
testnet), paneles guardados y una lista pública de ellos, el laudo en turco y portugués, y cuánto vale un escrow en
moneda local.

Todo esto es plan, aún no construido:

- **Siguiente:** desplegar Laudo en mainnet; financiar allí el relayer y el keeper; correr un primer caso real con una
  plataforma construida sobre Trustless Work.
- **Después:** una revisión de seguridad independiente antes de montos mayores; el historial de cada miembro de panel,
  leído de la cadena, junto a la lista pública; una comisión opcional para el panel en los términos.
- **Más adelante:** apelaciones a un panel más grande, con su propio plazo y quórum; ofertas hechas y mostradas en moneda
  local; más idiomas para el laudo.

## Equipo

**PH0ENIX TEAM**

| Miembro | GitHub | Rol |
|---|---|---|
| ph0enix | [@phoenix-2203](https://github.com/phoenix-2203) | Todo: contrato, app web, diseño |

## Licencia

[MIT](LICENSE)
