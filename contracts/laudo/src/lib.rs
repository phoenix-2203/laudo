#![no_std]
//! # Laudo
//!
//! A Soroban contract that serves as the Dispute Resolver of Trustless Work v2
//! single-release escrows, so that no single key decides a dispute.
//!
//! One Laudo deployment can serve many escrows. For each escrow:
//!
//! 1. Before the escrow is funded, its admin registers **terms**: a panel of
//!    reviewers, a quorum, an evidence window, a voting window and a default
//!    split. Terms can never change afterwards, so funders see them first.
//!    If an escrow was funded before its terms were set, terms can still be
//!    registered, but only with the signature of the admin and every party.
//! 2. When a party disputes the escrow on Trustless Work, anyone can **open a
//!    case**. The windows start then.
//! 3. Parties **file evidence** (a URI plus its SHA-256) during the evidence window.
//! 4. Panel members **vote** for a split during the voting window.
//! 5. Anyone can **execute**: if `quorum` panel members voted for the same split,
//!    that split is paid; if the voting window closed without a quorum, the
//!    default split is paid. Laudo calls the escrow's `resolve_dispute`
//!    itself, so the escrow's `dispute_resolver.require_auth()` is satisfied by
//!    contract invocation. No private key can resolve an Laudo escrow.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN,
    Env, Map, String, Vec,
};

mod escrow {
    soroban_sdk::contractimport!(
        file = "../../vendor/trustless-work/escrow_single_release_v2.wasm"
    );
}

const BPS: u32 = 10_000;
const MAX_PANEL: u32 = 9;
const MAX_EVIDENCE_PER_CASE: u32 = 20;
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
    /// Kept for ABI stability; late terms now need every party's signature instead.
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
}

/// Rules fixed before funding. Splits are in basis points over the parties.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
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
    /// Everyone who may file evidence or be paid: approvers, service providers, receiver.
    pub parties: Vec<Address>,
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
    PanelDecision,
    DefaultApplied,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Case {
    pub escrow: Address,
    pub reason: String,
    pub opened_at: u64,
    pub evidence_deadline: u64,
    pub vote_deadline: u64,
    pub evidence: Vec<Evidence>,
    pub votes: Vec<Vote>,
    pub outcome: Outcome,
    pub paid: Map<Address, i128>,
}

#[contracttype]
enum Key {
    Registration(Address),
    Case(Address),
}

// ---------- events ----------

#[contractevent(topics = ["laudo", "registered"])]
pub struct Registered {
    #[topic]
    pub escrow: Address,
    pub quorum: u32,
    pub panel_size: u32,
}

#[contractevent(topics = ["laudo", "opened"])]
pub struct CaseOpened {
    #[topic]
    pub escrow: Address,
    pub evidence_deadline: u64,
    pub vote_deadline: u64,
}

#[contractevent(topics = ["laudo", "evidence"])]
pub struct EvidenceFiled {
    #[topic]
    pub escrow: Address,
    pub party: Address,
    pub sha256: BytesN<32>,
}

#[contractevent(topics = ["laudo", "vote"])]
pub struct VoteCast {
    #[topic]
    pub escrow: Address,
    pub member: Address,
}

#[contractevent(topics = ["laudo", "executed"])]
pub struct Executed {
    #[topic]
    pub escrow: Address,
    pub outcome: Outcome,
    pub paid: Map<Address, i128>,
}

// ---------- helpers ----------

fn load_reg(e: &Env, escrow: &Address) -> Result<Registration, Error> {
    let k = Key::Registration(escrow.clone());
    let reg: Registration = e.storage().persistent().get(&k).ok_or(Error::TermsNotFound)?;
    e.storage().persistent().extend_ttl(&k, TTL_BUMP, TTL_BUMP);
    Ok(reg)
}

fn load_case(e: &Env, escrow: &Address) -> Result<Case, Error> {
    let k = Key::Case(escrow.clone());
    let c: Case = e.storage().persistent().get(&k).ok_or(Error::CaseNotFound)?;
    e.storage().persistent().extend_ttl(&k, TTL_BUMP, TTL_BUMP);
    Ok(c)
}

fn save_case(e: &Env, c: &Case) {
    let k = Key::Case(c.escrow.clone());
    e.storage().persistent().set(&k, c);
    e.storage().persistent().extend_ttl(&k, TTL_BUMP, TTL_BUMP);
}

fn push_unique(v: &mut Vec<Address>, a: Address) {
    if !v.contains(&a) {
        v.push_back(a);
    }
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
    if secs < MIN_WINDOW_SECS || secs > MAX_WINDOW_SECS {
        return Err(Error::InvalidWindow);
    }
    Ok(())
}

/// Basis points to token amounts. The last recipient takes the rounding remainder.
fn to_amounts(e: &Env, split: &Map<Address, u32>, balance: i128) -> Map<Address, i128> {
    let mut out: Map<Address, i128> = Map::new(e);
    let n = split.len();
    let mut assigned: i128 = 0;
    let mut i: u32 = 0;
    for (who, bps) in split.iter() {
        i += 1;
        let amt = if i == n {
            balance - assigned
        } else {
            balance * (bps as i128) / (BPS as i128)
        };
        assigned += amt;
        if amt > 0 {
            out.set(who, amt);
        }
    }
    out
}

#[contract]
pub struct Laudo;

#[contractimpl]
impl Laudo {
    /// Register dispute terms for an escrow. Laudo must be the escrow's one
    /// and only dispute resolver, and the escrow's admin must sign. If the
    /// escrow already holds funds, every party must sign too, so terms can
    /// never be imposed on money that was deposited without them. Terms are
    /// immutable.
    pub fn register(e: Env, escrow: Address, terms: Terms) -> Result<(), Error> {
        let key = Key::Registration(escrow.clone());
        if e.storage().persistent().has(&key) {
            return Err(Error::TermsAlreadyRegistered);
        }
        let esc = escrow::Client::new(&e, &escrow).get_escrow();
        let me = e.current_contract_address();

        // Laudo must be the ONLY resolver, or any other resolver key could bypass it.
        if esc.roles.dispute_resolvers.len() != 1 || !esc.roles.dispute_resolvers.contains(&me) {
            return Err(Error::NotSoleResolver);
        }
        let token = esc.trustline.address.clone();
        let funded = token::Client::new(&e, &token).balance(&escrow) != 0;
        esc.roles.admin.require_auth();

        let mut parties: Vec<Address> = Vec::new(&e);
        for a in esc.roles.approvers.iter() {
            push_unique(&mut parties, a);
        }
        for a in esc.roles.service_providers.iter() {
            push_unique(&mut parties, a);
        }
        push_unique(&mut parties, esc.roles.receiver.clone());
        // Money is already in: terms need everyone's consent.
        if funded {
            for p in parties.iter() {
                if p != esc.roles.admin {
                    p.require_auth();
                }
            }
        }

        let n = terms.panel.len();
        if n == 0 || n > MAX_PANEL {
            return Err(Error::InvalidPanel);
        }
        let mut seen: Vec<Address> = Vec::new(&e);
        for m in terms.panel.iter() {
            if seen.contains(&m) {
                return Err(Error::InvalidPanel);
            }
            if parties.contains(&m) || m == esc.roles.platform || m == esc.roles.admin || m == me {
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
        check_split(&parties, &terms.default_split)?;

        let reg = Registration {
            terms: terms.clone(),
            parties,
            token,
            registered_at: e.ledger().timestamp(),
        };
        e.storage().persistent().set(&key, &reg);
        e.storage().persistent().extend_ttl(&key, TTL_BUMP, TTL_BUMP);
        Registered { escrow, quorum: terms.quorum, panel_size: n }.publish(&e);
        Ok(())
    }

    /// Open a case once the escrow is in dispute on Trustless Work. Anyone may call.
    pub fn open_case(e: Env, escrow: Address) -> Result<Case, Error> {
        let reg = load_reg(&e, &escrow)?;
        if e.storage().persistent().has(&Key::Case(escrow.clone())) {
            return Err(Error::CaseAlreadyOpen);
        }
        let esc = escrow::Client::new(&e, &escrow).get_escrow();
        if !esc.dispute.is_disputed || esc.dispute.resolved {
            return Err(Error::EscrowNotDisputed);
        }
        let now = e.ledger().timestamp();
        let evidence_deadline = now + reg.terms.evidence_secs;
        let vote_deadline = evidence_deadline + reg.terms.vote_secs;
        let c = Case {
            escrow: escrow.clone(),
            reason: esc.dispute.reason.clone(),
            opened_at: now,
            evidence_deadline,
            vote_deadline,
            evidence: Vec::new(&e),
            votes: Vec::new(&e),
            outcome: Outcome::Open,
            paid: Map::new(&e),
        };
        save_case(&e, &c);
        CaseOpened { escrow, evidence_deadline, vote_deadline }.publish(&e);
        Ok(c)
    }

    /// A party files evidence: where it lives and its SHA-256, during the evidence window.
    pub fn file_evidence(
        e: Env,
        escrow: Address,
        party: Address,
        uri: String,
        sha256: BytesN<32>,
    ) -> Result<(), Error> {
        let reg = load_reg(&e, &escrow)?;
        let mut c = load_case(&e, &escrow)?;
        if !reg.parties.contains(&party) {
            return Err(Error::NotParty);
        }
        let now = e.ledger().timestamp();
        if now > c.evidence_deadline || c.outcome != Outcome::Open {
            return Err(Error::EvidenceWindowClosed);
        }
        if c.evidence.len() >= MAX_EVIDENCE_PER_CASE {
            return Err(Error::TooMuchEvidence);
        }
        party.require_auth();
        c.evidence.push_back(Evidence {
            party: party.clone(),
            uri,
            sha256: sha256.clone(),
            filed_at: now,
        });
        save_case(&e, &c);
        EvidenceFiled { escrow, party, sha256 }.publish(&e);
        Ok(())
    }

    /// A panel member votes once for a split, after evidence closes and before voting closes.
    pub fn vote(
        e: Env,
        escrow: Address,
        member: Address,
        split: Map<Address, u32>,
        reason_uri: String,
    ) -> Result<(), Error> {
        let reg = load_reg(&e, &escrow)?;
        let mut c = load_case(&e, &escrow)?;
        if !reg.terms.panel.contains(&member) {
            return Err(Error::NotPanelMember);
        }
        let now = e.ledger().timestamp();
        if now <= c.evidence_deadline {
            return Err(Error::VotingNotOpen);
        }
        if now > c.vote_deadline || c.outcome != Outcome::Open {
            return Err(Error::VotingClosed);
        }
        for v in c.votes.iter() {
            if v.member == member {
                return Err(Error::AlreadyVoted);
            }
        }
        check_split(&reg.parties, &split)?;
        member.require_auth();
        c.votes.push_back(Vote { member: member.clone(), split, reason_uri, cast_at: now });
        save_case(&e, &c);
        VoteCast { escrow, member }.publish(&e);
        Ok(())
    }

    /// Settle the dispute. Anyone may call. Pays the quorum split, or the
    /// default split once voting has closed without a quorum.
    pub fn execute(e: Env, escrow: Address) -> Result<Map<Address, i128>, Error> {
        let reg = load_reg(&e, &escrow)?;
        let mut c = load_case(&e, &escrow)?;
        if c.outcome != Outcome::Open {
            return Err(Error::AlreadyExecuted);
        }

        let mut chosen: Option<Map<Address, u32>> = None;
        for v in c.votes.iter() {
            let mut n: u32 = 0;
            for w in c.votes.iter() {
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

        let balance = token::Client::new(&e, &reg.token).balance(&escrow);
        if balance <= 0 {
            return Err(Error::NothingToDistribute);
        }
        let paid = to_amounts(&e, &split, balance);

        // Effects before the external call.
        c.outcome = outcome;
        c.paid = paid.clone();
        save_case(&e, &c);

        // Laudo is the direct invoker of the escrow, so the escrow's
        // `dispute_resolver.require_auth()` on Laudo's address passes.
        escrow::Client::new(&e, &escrow).resolve_dispute(&e.current_contract_address(), &paid);

        Executed { escrow, outcome, paid: paid.clone() }.publish(&e);
        Ok(paid)
    }

    pub fn get_registration(e: Env, escrow: Address) -> Result<Registration, Error> {
        load_reg(&e, &escrow)
    }

    pub fn get_case(e: Env, escrow: Address) -> Result<Case, Error> {
        load_case(&e, &escrow)
    }
}

#[cfg(test)]
mod test;
