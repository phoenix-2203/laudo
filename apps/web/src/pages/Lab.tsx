import { LAB } from '../lib/lab'

const REPO = 'https://github.com/phoenix-2203/laudo'

export function LabPage() {
  return (
    <section className="paper">
      <h2>Attack lab</h2>
      <p>
        Every attack below runs against Trustless Work’s own v2 escrow contract, compiled from its unmodified source, with Laudo as
        the escrow’s only dispute resolver. The first row is the escrow as it works today.
      </p>
      <table className="lab-table">
        <thead><tr><th scope="col">Test</th><th scope="col">What it tries</th><th scope="col">Result</th></tr></thead>
        <tbody>
          {LAB.map((r) => (
            <tr key={r.id}>
              <td><a href={`${REPO}/blob/main/contracts/laudo/src/test.rs`} target="_blank" rel="noreferrer">{r.id}</a></td>
              <td>{r.attempt}</td>
              <td className={`res ${r.bad ? 'bad' : 'good'}`}>{r.result}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Run it yourself</h2>
      <p>The tests run on every commit in <a href={`${REPO}/actions`} target="_blank" rel="noreferrer">GitHub Actions</a>. To run them locally:</p>
      <pre className="cmd">git clone {REPO}{'\n'}cd laudo{'\n'}cargo test -- --nocapture --test-threads=1</pre>
      <p>To run the same flow on Stellar testnet, including the single-resolver attack:</p>
      <pre className="cmd">ATTACK=1 ./scripts/testnet-e2e.sh</pre>

      <h2>Why the first row matters</h2>
      <p>
        In Trustless Work v2, <code>resolve_dispute</code> checks that the caller is on the resolver list and that it signed. Any one
        resolver can therefore settle alone, and an escrow may list up to five. The escrow has no deadline, so if no resolver acts,
        disputed money stays locked. Laudo is listed as the only resolver and calls the escrow itself, so the escrow’s signature check
        is met by the contract, not by a person.
      </p>
    </section>
  )
}
