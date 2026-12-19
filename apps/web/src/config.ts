import { Networks } from '@stellar/stellar-sdk'

export type Net = 'testnet' | 'mainnet'
/** Kept for older imports. */
export type NetworkName = Net

export interface NetConfig {
  name: Net
  rpcUrl: string
  passphrase: string
  explorer: string
  /** The deployed Laudo contract on this network ('' if none yet). */
  laudoId: string
  /** Trustless Work's fee account on this network (develop builds take it as an argument). */
  twFee: string
}

const env = import.meta.env

export const NETS: Record<Net, NetConfig> = {
  testnet: {
    name: 'testnet',
    rpcUrl: (env.VITE_RPC_URL as string | undefined) ?? 'https://soroban-testnet.stellar.org',
    passphrase: Networks.TESTNET,
    explorer: 'https://stellar.expert/explorer/testnet',
    laudoId: (env.VITE_LAUDO_ID as string | undefined) || 'CASDIJ7I7EWWUJMDA32PHAHDWBYCIUL5DVKWCKTY2LCK2IUUDFLE2R65',
    twFee: 'GA6KH5VWPCHBOEF63X57SPX6T4H366YFFKKGCVDBTXT2N7JVL6PJCK7G',
  },
  mainnet: {
    name: 'mainnet',
    rpcUrl: (env.VITE_MAINNET_RPC_URL as string | undefined) ?? 'https://mainnet.sorobanrpc.com',
    passphrase: Networks.PUBLIC,
    explorer: 'https://stellar.expert/explorer/public',
    laudoId: (env.VITE_LAUDO_MAINNET_ID as string | undefined) ?? '',
    twFee: 'GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN',
  },
}

/** Where people act (sign, vote, try it live). */
export const config = { ...NETS.testnet, network: 'testnet' as Net }

/** Trustless Work escrow builds Laudo knows, by wasm hash. */
export const TW_BUILDS: Record<string, Kind> = {
  '1e6852822fd8ed07c2c38793284ae9f905dbc0e3bde57098784874dc8b0cfefa': 'SingleMain',
  '414237feefc584b761c91f6c4770d04b3e8895a6c6ca64751435b0ef5b613a1a': 'SingleMain',
  '20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3': 'SingleDevelop',
  '05bc1047ae703a85ef468cf3196908ec660b7d70383942f28f623c281b33eb12': 'SingleDevelop',
  '0e4187eb73748218cf2157de5977fdb22df78141beb30d37f29de3cabfc7c9f1': 'MultiMain',
  '669907161266c690fb72b8508bfa0698d2d55d2c18d498b7f709a2be8891eba4': 'MultiDevelop',
}

export type Kind = 'SingleMain' | 'SingleDevelop' | 'MultiMain' | 'MultiDevelop'

/** Trustless Work's v1 single-release build, as its API and Escrow Blocks deploy it on testnet. */
export const TW_V1_WASM = '7c3f7b2af92ad86092708b23babf80f9e1308d7f3ce18b703b9499192ecc934b'

/** True if a contract runs a Trustless Work escrow build Laudo knows. Anything else can claim
 *  any title or roles, so pages that show a Laudo case warn about it. */
export const isKnownBuild = (wasm: string | null) => !!wasm && (wasm in TW_BUILDS || wasm === TW_V1_WASM)

/** The escrow build Trustless Work's API deploys on testnet; Try it live uses it. */
export const TW_API_TESTNET_WASM = '20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3'

/** Laudo's optional server (fee relayer, public panels, case index). Empty: the site works without it. */
export const API_URL = ((env.VITE_API_URL as string | undefined) ?? '').replace(/\/+$/, '')
