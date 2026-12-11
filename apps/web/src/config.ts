import { Networks } from '@stellar/stellar-sdk'

export type NetworkName = 'testnet' | 'mainnet'

const network = (import.meta.env.VITE_NETWORK ?? 'testnet') as NetworkName

const defaults = {
  testnet: {
    rpcUrl: 'https://soroban-testnet.stellar.org',
    passphrase: Networks.TESTNET,
    explorer: 'https://stellar.expert/explorer/testnet',
  },
  mainnet: {
    rpcUrl: 'https://mainnet.sorobanrpc.com',
    passphrase: Networks.PUBLIC,
    explorer: 'https://stellar.expert/explorer/public',
  },
}[network]

export const config = {
  network,
  rpcUrl: (import.meta.env.VITE_RPC_URL as string | undefined) ?? defaults.rpcUrl,
  passphrase: defaults.passphrase,
  explorer: defaults.explorer,
  /** The deployed Laudo contract. Set VITE_LAUDO_ID after running scripts/testnet-e2e.sh. */
  laudoId: (import.meta.env.VITE_LAUDO_ID as string | undefined) ?? '',
}
