#![no_std]
//! # Laudo
//!
//! A Soroban contract you name as the dispute resolver of a Trustless Work
//! escrow, so that no single key decides where disputed money goes.
//!
//! One Laudo deployment serves any number of escrows, single-release or
//! multi-release (one case per disputed milestone), built from Trustless
//! Work's `main` (mainnet) or `develop` (testnet API) branches.
//!
//! 1. **Terms.** The escrow's admin and every party sign the terms together:
//!    a panel, a quorum, an evidence window, a voting window and a default
//!    split. Terms never change.
//! 2. **Case.** Once Trustless Work marks the escrow (or a milestone) as
//!    disputed, anyone opens a case and the clock starts.
//! 3. **Settle first.** Client and provider can each seal an offer (a hash),
//!    then reveal it. If the client's offer reaches what the provider asks,
//!    they settle at the midpoint and are paid at once, no panel needed.
//! 4. **Evidence and votes.** Parties file evidence (URI plus SHA-256); panel
//!    members vote for a split. A quorum of identical splits is paid.
//! 5. **Default.** If the voting window closes without a quorum, anyone can
//!    trigger the default split.
//!
//! Laudo itself calls the escrow's `resolve_dispute`, so the escrow's
//! `dispute_resolver.require_auth()` is met by contract invocation: no private
//! key can resolve a Laudo escrow. A share that cannot be delivered (for
//! example, a recipient who removed their trustline) is held by Laudo for the
//! recipient to claim later, so no party can block an award.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, vec, Address,
    Bytes, BytesN, Env, IntoVal, Map, String, Symbol, Val, Vec,
};

mod escrow {
    soroban_sdk::contractimport!(
        file = "../../vendor/trustless-work/escrow_single_release_v2.wasm"
    );
}

mod escrow_v1 {
    soroban_sdk::contractimport!(
        file = "../../vendor/trustless-work/escrow_single_release_v1.wasm"
    );
}

mod escrow_multi {
    soroban_sdk::contractimport!(
        file = "../../vendor/trustless-work/escrow_multi_release_v2.wasm"
    );
}

const BPS: u32 = 10_000;
const MAX_PANEL: u32 = 9;
const MAX_PARTIES: u32 = 8;
const MAX_EVIDENCE_PER_PARTY: u32 = 5;
const MAX_URI_BYTES: u32 = 200;
const MIN_WINDOW_SECS: u64 = 60;
const MAX_WINDOW_SECS: u64 = 90 * 24 * 60 * 60;
const DAY_LEDGERS: u32 = 17_280;
const TTL_BUMP: u32 = 180 * DAY_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    TermsAlreadyRegistered = 1,
    TermsNotFound = 2,
    NotSoleResolver = 3,
    /// Retired: every party now signs the terms, funded or not.
    EscrowAlreadyFunded = 4,
    InvalidPanel = 5,
    InvalidQuorum = 6,
    InvalidWindow = 7,
    InvalidSplit = 8,
    PanelMemberIsParty = 9,
    EscrowNotDisputed = 10,
    CaseAlreadyOpen = 11,
    CaseNotFound = 12,
    NotParty = 13,
    NotPanelMember = 14,
    EvidenceWindowClosed = 15,
    TooMuchEvidence = 16,
    VotingNotOpen = 17,
    VotingClosed = 18,
    AlreadyVoted = 19,
    QuorumNotReached = 20,
    AlreadyExecuted = 21,
    NothingToDistribute = 22,
    TextTooLong = 23,
    TooManyParties = 24,
    NotClientOrProvider = 25,
    OfferAlreadySealed = 26,
    OffersNotSealed = 27,
    OfferDoesNotMatchSeal = 28,
    InvalidMilestone = 29,
    NothingHeld = 30,
    CannotReceiveYet = 31,
    OfferAlreadyRevealed = 32,
}

/// Which Trustless Work escrow build the escrow runs. The builds share their
/// data types; they differ in how a dispute is resolved.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum EscrowKind {
    /// single-release-main-v2 (mainnet): `resolve_dispute(resolver, payouts)`
    SingleMain,
    /// single-release-develop-v2 (TW API on testnet): `resolve_dispute(resolver, tw_fee, payouts)`
    SingleDevelop,
    /// multi-release-main-v2 (mainnet): `resolve_dispute(resolver, milestones, payouts)`
    MultiMain,
    /// multi-release-develop-v2 (TW API on testnet): `resolve_dispute(resolver, tw_fee, milestones, payouts)`
    MultiDevelop,
    /// single-release v1 (one dispute resolver, no admin role; the platform
    /// stands in for it): `resolve_dispute(resolver, tw_fee, payouts)`
    SingleV1,
}

impl EscrowKind {
    fn is_multi(&self) -> bool {
        matches!(self, EscrowKind::MultiMain | EscrowKind::MultiDevelop)
    }
}

/// Rules fixed before any dispute. Splits are in basis points over the parties.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    pub kind: EscrowKind,
    pub panel: Vec<Address>,
    pub quorum: u32,
    pub evidence_secs: u64,
    pub vote_secs: u64,
    pub default_split: Map<Address, u32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Registration {
    pub terms: Terms,
    /// Everyone who may file evidence or be paid: approvers, service providers, receivers.
    pub parties: Vec<Address>,
    /// The first approver: the side that pays. Seals the client's offer.
    pub client: Address,
    pub token: Address,
    pub registered_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Evidence {
    pub party: Address,
    pub uri: String,
    pub sha256: BytesN<32>,
    pub filed_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Vote {
    pub member: Address,
    pub split: Map<Address, u32>,
    pub reason_uri: String,
    pub cast_at: u64,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Outcome {
    Open,
    /// Client and provider settled with sealed offers.
    Settled,
    PanelDecision,
    DefaultApplied,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Case {
    pub escrow: Address,
    /// Milestone index for multi-release escrows; 0 for single-release.
    pub milestone: u32,
    pub client: Address,
    /// The receiver of the disputed money (escrow receiver or milestone receiver).
    pub provider: Address,
    pub opened_at: u64,
    pub evidence_deadline: u64,
    pub vote_deadline: u64,
    pub outcome: Outcome,
    /// Gross amount assigned to each address when the case closed.
    pub paid: Map<Address, i128>,
    /// Net amount Laudo holds for recipients who could not receive at payout.
    pub held: Map<Address, i128>,
}

/// One round of sealed offers. A number is the provider's share in basis points:
/// the client's is the most it will give, the provider's the least it will take.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Offers {
    pub round: u32,
    pub client_seal: Option<BytesN<32>>,
    pub provider_seal: Option<BytesN<32>>,
    pub client_bps: Option<u32>,
    pub provider_bps: Option<u32>,
}

#[contracttype]
enum Key {
    TwFee,
    Registration(Address),
    Case(Address, u32),
    Evidence(Address, u32, Address),
    Votes(Address, u32),
    Offers(Address, u32),
}

// ---------- events ----------

#[contractevent(topics = ["laudo", "registered"])]
pub struct Registered {
    #[topic]
    pub escrow: Address,
    pub kind: EscrowKind,
    pub quorum: u32,
    pub panel_size: u32,
}

#[contractevent(topics = ["laudo", "opened"])]
pub struct CaseOpened {
    #[topic]
    pub escrow: Address,
    pub milestone: u32,
    pub evidence_deadline: u64,
    pub vote_deadline: u64,
}

#[contractevent(topics = ["laudo", "evidence"])]
pub struct EvidenceFiled {
    #[topic]
    pub escrow: Address,
    pub milestone: u32,
    pub party: Address,
    pub sha256: BytesN<32>,
}

#[contractevent(topics = ["laudo", "vote"])]
pub struct VoteCast {
    #[topic]
    pub escrow: Address,
    pub milestone: u32,
    pub member: Address,
}

#[contractevent(topics = ["laudo", "sealed"])]
pub struct OfferSealed {
    #[topic]
    pub escrow: Address,
    pub milestone: u32,
    pub round: u32,
    pub party: Address,
}

#[contractevent(topics = ["laudo", "revealed"])]
pub struct OfferRevealed {
    #[topic]
    pub escrow: Address,
    pub milestone: u32,
    pub round: u32,
    pub party: Address,
    pub bps: u32,
}

#[contractevent(topics = ["laudo", "executed"])]
pub struct Executed {
    #[topic]
    pub escrow: Address,
    pub milestone: u32,
    pub outcome: Outcome,
    pub paid: Map<Address, i128>,
    pub held: Map<Address, i128>,
}

#[contractevent(topics = ["laudo", "claimed"])]
pub struct Claimed {
    #[topic]
    pub escrow: Address,
    pub milestone: u32,
    pub to: Address,
    pub amount: i128,
}

// ---------- escrow access ----------

/// What Laudo needs from either escrow layout.
struct EscrowView {
    resolvers: Vec<Address>,
    admin: Address,
    platform: Address,
    parties: Vec<Address>,
    client: Address,
    token: Address,
}

fn push_unique(v: &mut Vec<Address>, a: Address) {
    if !v.contains(&a) {
        v.push_back(a);
    }
}

fn view_escrow(e: &Env, escrow: &Address, kind: EscrowKind) -> EscrowView {
    let mut parties: Vec<Address> = Vec::new(e);
    if kind == EscrowKind::SingleV1 {
        let esc = escrow_v1::Client::new(e, escrow).get_escrow();
        push_unique(&mut parties, esc.roles.approver.clone());
        push_unique(&mut parties, esc.roles.service_provider.clone());
        push_unique(&mut parties, esc.roles.receiver.clone());
        return EscrowView {
            client: esc.roles.approver,
            resolvers: vec![e, esc.roles.dispute_resolver],
            // v1 has no admin role: the platform deploys and manages the escrow.
            admin: esc.roles.platform.clone(),
            platform: esc.roles.platform,
            parties,
            token: esc.trustline.address,
        };
    }
    if kind.is_multi() {
        let esc = escrow_multi::Client::new(e, escrow).get_escrow();
        for a in esc.roles.approvers.iter() {
            push_unique(&mut parties, a);
        }
        for a in esc.roles.service_providers.iter() {
            push_unique(&mut parties, a);
        }
        for m in esc.milestones.iter() {
            push_unique(&mut parties, m.receiver);
        }
        EscrowView {
            client: esc.roles.approvers.first().unwrap_or(esc.roles.admin.clone()),
            resolvers: esc.roles.dispute_resolvers,
            admin: esc.roles.admin,
            platform: esc.roles.platform,
            parties,
            token: esc.trustline.address,
        }
    } else {
        let esc = escrow::Client::new(e, escrow).get_escrow();
        for a in esc.roles.approvers.iter() {
            push_unique(&mut parties, a);
        }
        for a in esc.roles.service_providers.iter() {
            push_unique(&mut parties, a);
        }
        push_unique(&mut parties, esc.roles.receiver.clone());
        EscrowView {
            client: esc.roles.approvers.first().unwrap_or(esc.roles.admin.clone()),
            resolvers: esc.roles.dispute_resolvers,
            admin: esc.roles.admin,
            platform: esc.roles.platform,
            parties,
            token: esc.trustline.address,
        }
    }
}

/// The disputed money: who receives it, how much, and whether it is in dispute now.
struct Disputed {
    provider: Address,
    amount: i128,
    open: bool,
}

fn disputed(e: &Env, escrow: &Address, kind: EscrowKind, milestone: u32, token: &Address) -> Result<Disputed, Error> {
    if kind == EscrowKind::SingleV1 {
        if milestone != 0 {
            return Err(Error::InvalidMilestone);
        }
        let esc = escrow_v1::Client::new(e, escrow).get_escrow();
        return Ok(Disputed {
            provider: esc.roles.receiver,
            // Like v2, a v1 award must equal the escrow's balance.
            amount: token::Client::new(e, token).balance(escrow),
            open: esc.flags.disputed && !esc.flags.resolved && !esc.flags.released,
        });
    }
    if kind.is_multi() {
        let esc = escrow_multi::Client::new(e, escrow).get_escrow();
        let m = esc.milestones.get(milestone).ok_or(Error::InvalidMilestone)?;
        Ok(Disputed {
            provider: m.receiver,
            amount: m.amount,
            open: m.dispute.is_disputed && !m.dispute.resolved && !m.released,
        })
    } else {
        if milestone != 0 {
            return Err(Error::InvalidMilestone);
        }
        let esc = escrow::Client::new(e, escrow).get_escrow();
        Ok(Disputed {
            provider: esc.roles.receiver,
            // Trustless Work requires a single-release award to equal the balance.
            amount: token::Client::new(e, token).balance(escrow),
            open: esc.dispute.is_disputed && !esc.dispute.resolved,
        })
    }
}

fn is_sole_resolver(e: &Env, v: &EscrowView) -> bool {
    v.resolvers.len() == 1 && v.resolvers.contains(&e.current_contract_address())
}

/// Call the escrow's `resolve_dispute` in the shape its build expects.
fn resolve(e: &Env, escrow: &Address, kind: EscrowKind, milestone: u32, payouts: &Map<Address, i128>) {
    let me: Val = e.current_contract_address().into_val(e);
    let dists: Val = payouts.into_val(e);
    let args: Vec<Val> = match kind {
        EscrowKind::SingleMain => vec![e, me, dists],
        EscrowKind::SingleDevelop | EscrowKind::SingleV1 => vec![e, me, tw_fee(e).into_val(e), dists],
        EscrowKind::MultiMain => vec![e, me, vec![e, milestone].into_val(e), dists],
        EscrowKind::MultiDevelop => vec![e, me, tw_fee(e).into_val(e), vec![e, milestone].into_val(e), dists],
    };
    e.invoke_contract::<()>(escrow, &Symbol::new(e, "resolve_dispute"), args);
}

fn tw_fee(e: &Env) -> Address {
    e.storage().instance().get(&Key::TwFee).unwrap()
}

/// A contract address can always hold a token balance; an account needs an
/// authorized trustline (or, for XLM, to exist).
fn can_receive(e: &Env, token: &Address, who: &Address) -> bool {
    let t = token::Client::new(e, token);
    match t.try_balance(who) {
        Ok(Ok(_)) => {}
        _ => return false,
    }
    // Native XLM and contract holders have no authorization flag; treat a failed
    // `authorized` call as authorized only if the balance call succeeded.
    !matches!(
        e.try_invoke_contract::<bool, soroban_sdk::Error>(
            token,
            &Symbol::new(e, "authorized"),
            vec![e, who.into_val(e)],
        ),
        Ok(Ok(false))
    )
}

// ---------- storage ----------

fn bump<K: IntoVal<Env, Val>>(e: &Env, k: &K) {
    e.storage().persistent().extend_ttl(k, TTL_BUMP, TTL_BUMP);
}

fn load_reg(e: &Env, escrow: &Address) -> Result<Registration, Error> {
    let k = Key::Registration(escrow.clone());
    let reg: Registration = e.storage().persistent().get(&k).ok_or(Error::TermsNotFound)?;
    bump(e, &k);
    Ok(reg)
}

fn load_case(e: &Env, escrow: &Address, milestone: u32) -> Result<Case, Error> {
    let k = Key::Case(escrow.clone(), milestone);
    let c: Case = e.storage().persistent().get(&k).ok_or(Error::CaseNotFound)?;
    bump(e, &k);
    Ok(c)
}

fn save_case(e: &Env, c: &Case) {
    let k = Key::Case(c.escrow.clone(), c.milestone);
    e.storage().persistent().set(&k, c);
    bump(e, &k);
}

fn load_votes(e: &Env, escrow: &Address, milestone: u32) -> Vec<Vote> {
    let k = Key::Votes(escrow.clone(), milestone);
    e.storage().persistent().get(&k).unwrap_or(Vec::new(e))
}

fn load_offers(e: &Env, escrow: &Address, milestone: u32) -> Offers {
    let k = Key::Offers(escrow.clone(), milestone);
    e.storage().persistent().get(&k).unwrap_or(Offers {
        round: 0,
        client_seal: None,
        provider_seal: None,
        client_bps: None,
        provider_bps: None,
    })
}

fn save<K: IntoVal<Env, Val>, V: IntoVal<Env, Val>>(e: &Env, k: &K, v: &V) {
    e.storage().persistent().set(k, v);
    bump(e, k);
}

// ---------- rules ----------

/// Drop zero shares, so `{A:100%}` and `{A:100%, B:0%}` are the same split.
fn normalize(e: &Env, split: &Map<Address, u32>) -> Map<Address, u32> {
    let mut out: Map<Address, u32> = Map::new(e);
    for (who, bps) in split.iter() {
        if bps > 0 {
            out.set(who, bps);
        }
    }
    out
}

fn check_split(parties: &Vec<Address>, split: &Map<Address, u32>) -> Result<(), Error> {
    if split.is_empty() {
        return Err(Error::InvalidSplit);
    }
    let mut sum: u32 = 0;
    for (who, bps) in split.iter() {
        if !parties.contains(&who) || bps > BPS {
            return Err(Error::InvalidSplit);
        }
        sum += bps;
    }
    if sum != BPS {
        return Err(Error::InvalidSplit);
    }
    Ok(())
}

fn check_window(secs: u64) -> Result<(), Error> {
    if !(MIN_WINDOW_SECS..=MAX_WINDOW_SECS).contains(&secs) {
        return Err(Error::InvalidWindow);
    }
    Ok(())
}

fn check_text(s: &String) -> Result<(), Error> {
    if s.len() > MAX_URI_BYTES {
        return Err(Error::TextTooLong);
    }
    Ok(())
}

/// Basis points to token amounts. Every unit is assigned: the largest share
/// takes the rounding remainder, so the payout always sums to `total`.
fn to_amounts(e: &Env, split: &Map<Address, u32>, total: i128) -> Map<Address, i128> {
    let mut out: Map<Address, i128> = Map::new(e);
    let mut assigned: i128 = 0;
    let mut largest: Option<(Address, u32)> = None;
    for (who, bps) in split.iter() {
        let amt = total * (bps as i128) / (BPS as i128);
        assigned += amt;
        out.set(who.clone(), amt);
        if largest.as_ref().map(|(_, b)| bps > *b).unwrap_or(true) {
            largest = Some((who, bps));
        }
    }
    if let Some((who, _)) = largest {
        let cur = out.get(who.clone()).unwrap_or(0);
        out.set(who, cur + (total - assigned));
    }
    let mut positive: Map<Address, i128> = Map::new(e);
    for (who, amt) in out.iter() {
        if amt > 0 {
            positive.set(who, amt);
        }
    }
    positive
}

/// The offer seal: sha256(round || bps || salt), all big-endian.
fn seal_of(e: &Env, round: u32, bps: u32, salt: &BytesN<32>) -> BytesN<32> {
    let mut b = Bytes::new(e);
    b.extend_from_array(&round.to_be_bytes());
    b.extend_from_array(&bps.to_be_bytes());
    b.append(&Bytes::from(salt.clone()));
    e.crypto().sha256(&b).into()
}

/// Pay a split of the disputed money through the escrow. Shares for recipients
/// who cannot receive go to Laudo and are held for them to claim.
fn pay(e: &Env, reg: &Registration, c: &mut Case, split: &Map<Address, u32>, outcome: Outcome) -> Result<(), Error> {
    let kind = reg.terms.kind;
    let d = disputed(e, &c.escrow, kind, c.milestone, &reg.token)?;
    if d.amount <= 0 {
        return Err(Error::NothingToDistribute);
    }
    let gross = to_amounts(e, split, d.amount);
    let me = e.current_contract_address();

    let mut payouts: Map<Address, i128> = Map::new(e);
    let mut held_gross: Map<Address, i128> = Map::new(e);
    let mut to_me: i128 = 0;
    for (who, amt) in gross.iter() {
        if can_receive(e, &reg.token, &who) {
            payouts.set(who, amt);
        } else {
            held_gross.set(who, amt);
            to_me += amt;
        }
    }
    if to_me > 0 {
        payouts.set(me.clone(), to_me);
    }

    // Effects before the external call.
    c.outcome = outcome;
    c.paid = gross.clone();
    save_case(e, c);

    let t = token::Client::new(e, &reg.token);
    let before = t.balance(&me);
    resolve(e, &c.escrow, kind, c.milestone, &payouts);
    let received = t.balance(&me) - before;

    // Share what Laudo received (after Trustless Work's fees) among those it holds for.
    let mut held: Map<Address, i128> = Map::new(e);
    if to_me > 0 {
        let mut given: i128 = 0;
        let n = held_gross.len();
        let mut i: u32 = 0;
        for (who, amt) in held_gross.iter() {
            i += 1;
            let net = if i == n { received - given } else { received * amt / to_me };
            given += net;
            held.set(who, net);
        }
    }
    c.held = held.clone();
    save_case(e, c);
    Executed { escrow: c.escrow.clone(), milestone: c.milestone, outcome, paid: gross, held }.publish(e);
    Ok(())
}

#[contract]
pub struct Laudo;

#[contractimpl]
impl Laudo {
    /// `tw_fee` is Trustless Work's fee account on this network. Only escrows
    /// from TW's `develop` builds take it as an argument; it is fixed here so
    /// nobody can redirect Trustless Work's fee through Laudo.
    pub fn __constructor(e: Env, tw_fee: Address) {
        e.storage().instance().set(&Key::TwFee, &tw_fee);
    }

    pub fn tw_fee(e: Env) -> Address {
        tw_fee(&e)
    }

    /// Register dispute terms for an escrow. Laudo must be its one and only
    /// dispute resolver. The escrow's admin and every party must sign, so
    /// nobody has a panel imposed on them. Terms are immutable.
    pub fn register(e: Env, escrow: Address, terms: Terms) -> Result<(), Error> {
        let key = Key::Registration(escrow.clone());
        if e.storage().persistent().has(&key) {
            return Err(Error::TermsAlreadyRegistered);
        }
        let v = view_escrow(&e, &escrow, terms.kind);
        if !is_sole_resolver(&e, &v) {
            return Err(Error::NotSoleResolver);
        }
        if v.parties.len() > MAX_PARTIES {
            return Err(Error::TooManyParties);
        }
        v.admin.require_auth();
        for p in v.parties.iter() {
            if p != v.admin {
                p.require_auth();
            }
        }

        let n = terms.panel.len();
        if n == 0 || n > MAX_PANEL {
            return Err(Error::InvalidPanel);
        }
        let me = e.current_contract_address();
        let mut seen: Vec<Address> = Vec::new(&e);
        for m in terms.panel.iter() {
            if seen.contains(&m) {
                return Err(Error::InvalidPanel);
            }
            if v.parties.contains(&m) || m == v.platform || m == v.admin || m == me {
                return Err(Error::PanelMemberIsParty);
            }
            seen.push_back(m);
        }
        // Strict majority, so two different splits can never both reach quorum.
        if terms.quorum * 2 <= n || terms.quorum > n {
            return Err(Error::InvalidQuorum);
        }
        check_window(terms.evidence_secs)?;
        check_window(terms.vote_secs)?;
        let default_split = normalize(&e, &terms.default_split);
        check_split(&v.parties, &default_split)?;

        let mut stored = terms.clone();
        stored.default_split = default_split;
        let reg = Registration {
            terms: stored,
            parties: v.parties,
            client: v.client,
            token: v.token,
            registered_at: e.ledger().timestamp(),
        };
        save(&e, &key, &reg);
        Registered { escrow, kind: terms.kind, quorum: terms.quorum, panel_size: n }.publish(&e);
        Ok(())
    }

    /// Open a case once Trustless Work shows the escrow (or the milestone) in
    /// dispute. Anyone may call. `milestone` is 0 for single-release escrows.
    pub fn open_case(e: Env, escrow: Address, milestone: u32) -> Result<Case, Error> {
        let reg = load_reg(&e, &escrow)?;
        if e.storage().persistent().has(&Key::Case(escrow.clone(), milestone)) {
            return Err(Error::CaseAlreadyOpen);
        }
        // A resolver added after registration could bypass the panel: refuse.
        if !is_sole_resolver(&e, &view_escrow(&e, &escrow, reg.terms.kind)) {
            return Err(Error::NotSoleResolver);
        }
        let d = disputed(&e, &escrow, reg.terms.kind, milestone, &reg.token)?;
        if !d.open {
            return Err(Error::EscrowNotDisputed);
        }
        let now = e.ledger().timestamp();
        let evidence_deadline = now + reg.terms.evidence_secs;
        let vote_deadline = evidence_deadline + reg.terms.vote_secs;
        let c = Case {
            escrow: escrow.clone(),
            milestone,
            client: reg.client.clone(),
            provider: d.provider,
            opened_at: now,
            evidence_deadline,
            vote_deadline,
            outcome: Outcome::Open,
            paid: Map::new(&e),
            held: Map::new(&e),
        };
        save_case(&e, &c);
        CaseOpened { escrow, milestone, evidence_deadline, vote_deadline }.publish(&e);
        Ok(c)
    }

    /// Seal an offer: `seal = sha256(round || bps || salt)`, where `bps` is the
    /// provider's share. Only the case's client and provider may seal.
    pub fn seal_offer(e: Env, escrow: Address, milestone: u32, party: Address, seal: BytesN<32>) -> Result<u32, Error> {
        let reg = load_reg(&e, &escrow)?;
        let c = load_case(&e, &escrow, milestone)?;
        // Only people who signed the terms may make offers, even if the escrow's
        // receiver was changed after registration.
        if !reg.parties.contains(&party) {
            return Err(Error::NotParty);
        }
        if c.outcome != Outcome::Open {
            return Err(Error::AlreadyExecuted);
        }
        let mut o = load_offers(&e, &escrow, milestone);
        if party == c.client {
            if o.client_seal.is_some() {
                return Err(Error::OfferAlreadySealed);
            }
            o.client_seal = Some(seal);
        } else if party == c.provider {
            if o.provider_seal.is_some() {
                return Err(Error::OfferAlreadySealed);
            }
            o.provider_seal = Some(seal);
        } else {
            return Err(Error::NotClientOrProvider);
        }
        party.require_auth();
        save(&e, &Key::Offers(escrow.clone(), milestone), &o);
        OfferSealed { escrow, milestone, round: o.round, party }.publish(&e);
        Ok(o.round)
    }

    /// Reveal a sealed offer once both sides have sealed. When both are
    /// revealed and the client's number reaches the provider's, the case
    /// settles at the midpoint and is paid now. Otherwise a new round starts.
    pub fn reveal_offer(
        e: Env,
        escrow: Address,
        milestone: u32,
        party: Address,
        bps: u32,
        salt: BytesN<32>,
    ) -> Result<Outcome, Error> {
        let reg = load_reg(&e, &escrow)?;
        let mut c = load_case(&e, &escrow, milestone)?;
        if c.outcome != Outcome::Open {
            return Err(Error::AlreadyExecuted);
        }
        let mut o = load_offers(&e, &escrow, milestone);
        let (Some(cs), Some(ps)) = (o.client_seal.clone(), o.provider_seal.clone()) else {
            return Err(Error::OffersNotSealed);
        };
        if bps > BPS {
            return Err(Error::InvalidSplit);
        }
        let seal = seal_of(&e, o.round, bps, &salt);
        if party == c.client {
            if o.client_bps.is_some() {
                return Err(Error::OfferAlreadyRevealed);
            }
            if seal != cs {
                return Err(Error::OfferDoesNotMatchSeal);
            }
            o.client_bps = Some(bps);
        } else if party == c.provider {
            if o.provider_bps.is_some() {
                return Err(Error::OfferAlreadyRevealed);
            }
            if seal != ps {
                return Err(Error::OfferDoesNotMatchSeal);
            }
            o.provider_bps = Some(bps);
        } else {
            return Err(Error::NotClientOrProvider);
        }
        party.require_auth();
        OfferRevealed { escrow: escrow.clone(), milestone, round: o.round, party, bps }.publish(&e);

        let k = Key::Offers(escrow.clone(), milestone);
        if let (Some(give), Some(take)) = (o.client_bps, o.provider_bps) {
            if give >= take {
                let mid = (give + take) / 2;
                let mut split: Map<Address, u32> = Map::new(&e);
                split.set(c.provider.clone(), mid);
                if c.client != c.provider {
                    split.set(c.client.clone(), BPS - mid);
                }
                save(&e, &k, &o);
                pay(&e, &reg, &mut c, &normalize(&e, &split), Outcome::Settled)?;
                return Ok(Outcome::Settled);
            }
            // No deal this round: start a fresh one.
            o = Offers {
                round: o.round + 1,
                client_seal: None,
                provider_seal: None,
                client_bps: None,
                provider_bps: None,
            };
        }
        save(&e, &k, &o);
        Ok(Outcome::Open)
    }

    /// A party files evidence (where it lives and its SHA-256) during the evidence window.
    pub fn file_evidence(
        e: Env,
        escrow: Address,
        milestone: u32,
        party: Address,
        uri: String,
        sha256: BytesN<32>,
    ) -> Result<(), Error> {
        let reg = load_reg(&e, &escrow)?;
        let c = load_case(&e, &escrow, milestone)?;
        if !reg.parties.contains(&party) {
            return Err(Error::NotParty);
        }
        check_text(&uri)?;
        let now = e.ledger().timestamp();
        if now > c.evidence_deadline || c.outcome != Outcome::Open {
            return Err(Error::EvidenceWindowClosed);
        }
        let k = Key::Evidence(escrow.clone(), milestone, party.clone());
        let mut list: Vec<Evidence> = e.storage().persistent().get(&k).unwrap_or(Vec::new(&e));
        if list.len() >= MAX_EVIDENCE_PER_PARTY {
            return Err(Error::TooMuchEvidence);
        }
        party.require_auth();
        list.push_back(Evidence { party: party.clone(), uri, sha256: sha256.clone(), filed_at: now });
        save(&e, &k, &list);
        EvidenceFiled { escrow, milestone, party, sha256 }.publish(&e);
        Ok(())
    }

    /// A panel member votes once for a split, after evidence closes and before voting closes.
    pub fn vote(
        e: Env,
        escrow: Address,
        milestone: u32,
        member: Address,
        split: Map<Address, u32>,
        reason_uri: String,
    ) -> Result<(), Error> {
        let reg = load_reg(&e, &escrow)?;
        let c = load_case(&e, &escrow, milestone)?;
        if !reg.terms.panel.contains(&member) {
            return Err(Error::NotPanelMember);
        }
        check_text(&reason_uri)?;
        let now = e.ledger().timestamp();
        if c.outcome != Outcome::Open || now > c.vote_deadline {
            return Err(Error::VotingClosed);
        }
        if now <= c.evidence_deadline {
            return Err(Error::VotingNotOpen);
        }
        let mut votes = load_votes(&e, &escrow, milestone);
        for v in votes.iter() {
            if v.member == member {
                return Err(Error::AlreadyVoted);
            }
        }
        let split = normalize(&e, &split);
        check_split(&reg.parties, &split)?;
        member.require_auth();
        votes.push_back(Vote { member: member.clone(), split, reason_uri, cast_at: now });
        save(&e, &Key::Votes(escrow.clone(), milestone), &votes);
        VoteCast { escrow, milestone, member }.publish(&e);
        Ok(())
    }

    /// Settle the case. Anyone may call. Pays the split a quorum voted for, or
    /// the default split once voting has closed without a quorum.
    pub fn execute(e: Env, escrow: Address, milestone: u32) -> Result<Map<Address, i128>, Error> {
        let reg = load_reg(&e, &escrow)?;
        let mut c = load_case(&e, &escrow, milestone)?;
        if c.outcome != Outcome::Open {
            return Err(Error::AlreadyExecuted);
        }
        let votes = load_votes(&e, &escrow, milestone);
        let mut chosen: Option<Map<Address, u32>> = None;
        for v in votes.iter() {
            let mut n: u32 = 0;
            for w in votes.iter() {
                if w.split == v.split {
                    n += 1;
                }
            }
            if n >= reg.terms.quorum {
                chosen = Some(v.split.clone());
                break;
            }
        }
        let (split, outcome) = match chosen {
            Some(s) => (s, Outcome::PanelDecision),
            None => {
                if e.ledger().timestamp() <= c.vote_deadline {
                    return Err(Error::QuorumNotReached);
                }
                (reg.terms.default_split.clone(), Outcome::DefaultApplied)
            }
        };
        pay(&e, &reg, &mut c, &split, outcome)?;
        Ok(c.paid)
    }

    /// Pay out a share Laudo held because its recipient could not receive at
    /// payout time. Anyone may call once the recipient can receive.
    pub fn claim(e: Env, escrow: Address, milestone: u32, to: Address) -> Result<i128, Error> {
        let reg = load_reg(&e, &escrow)?;
        let mut c = load_case(&e, &escrow, milestone)?;
        let amount = c.held.get(to.clone()).unwrap_or(0);
        if amount <= 0 {
            return Err(Error::NothingHeld);
        }
        if !can_receive(&e, &reg.token, &to) {
            return Err(Error::CannotReceiveYet);
        }
        c.held.remove(to.clone());
        save_case(&e, &c);
        token::Client::new(&e, &reg.token).transfer(&e.current_contract_address(), &to, &amount);
        Claimed { escrow, milestone, to, amount }.publish(&e);
        Ok(amount)
    }

    /// The seal a party should submit for `bps` in `round` with `salt`.
    pub fn offer_seal(e: Env, round: u32, bps: u32, salt: BytesN<32>) -> BytesN<32> {
        seal_of(&e, round, bps, &salt)
    }

    pub fn get_registration(e: Env, escrow: Address) -> Result<Registration, Error> {
        load_reg(&e, &escrow)
    }

    pub fn get_case(e: Env, escrow: Address, milestone: u32) -> Result<Case, Error> {
        load_case(&e, &escrow, milestone)
    }

    pub fn get_votes(e: Env, escrow: Address, milestone: u32) -> Vec<Vote> {
        load_votes(&e, &escrow, milestone)
    }

    pub fn get_offers(e: Env, escrow: Address, milestone: u32) -> Offers {
        load_offers(&e, &escrow, milestone)
    }

    /// All evidence filed in a case, party by party.
    pub fn get_evidence(e: Env, escrow: Address, milestone: u32) -> Result<Vec<Evidence>, Error> {
        let reg = load_reg(&e, &escrow)?;
        let mut out: Vec<Evidence> = Vec::new(&e);
        for p in reg.parties.iter() {
            let list: Vec<Evidence> = e
                .storage()
                .persistent()
                .get(&Key::Evidence(escrow.clone(), milestone, p))
                .unwrap_or(Vec::new(&e));
            for ev in list.iter() {
                out.push_back(ev);
            }
        }
        Ok(out)
    }
}

#[cfg(test)]
mod test;
