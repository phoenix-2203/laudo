//! Tests run Laudo against the real Trustless Work v2 single-release escrow
//! wasm (vendor/trustless-work), not a mock.
extern crate std;
use std::println;
use std::rc::Rc;

use crate::escrow;
use crate::{Laudo, LaudoClient, Error, Outcome, Terms};
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token, vec, xdr, Address, BytesN, Env, IntoVal, Map, String, Vec,
};

const AMOUNT: i128 = 1_000_0000000; // 1,000 USDC, 7 decimals
const USDC: i128 = 10_000_000;
const TW_FEE_ADDR: &str = "GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN";
const T0: u64 = 1_000_000;
const EVIDENCE_SECS: u64 = 3 * 24 * 3600;
const VOTE_SECS: u64 = 4 * 24 * 3600;

struct W<'a> {
    env: Env,
    usdc: token::Client<'a>,
    usdc_admin: token::StellarAssetClient<'a>,
    laudo: LaudoClient<'a>,
    esc: escrow::Client<'a>,
    admin: Address,
    platform: Address,
    client: Address,
    freelancer: Address,
    panel: [Address; 3],
}

/// The Trustless Work fee address is a hardcoded G-account; it must exist and
/// trust USDC to receive fees (same setup as Trustless Work's own tests).
fn add_fee_trustline(e: &Env, admin: &token::StellarAssetClient) {
    let address = Address::from_str(e, TW_FEE_ADDR);
    let xdr::ScAddress::Account(account_id) = xdr::ScAddress::from(&address) else {
        unreachable!()
    };
    let key = Rc::new(xdr::LedgerKey::Account(xdr::LedgerKeyAccount {
        account_id: account_id.clone(),
    }));
    if e.host().get_ledger_entry(&key).unwrap().is_none() {
        let entry = Rc::new(xdr::LedgerEntry {
            data: xdr::LedgerEntryData::Account(xdr::AccountEntry {
                account_id,
                balance: 0,
                flags: 0,
                home_domain: Default::default(),
                inflation_dest: None,
                num_sub_entries: 0,
                seq_num: xdr::SequenceNumber(0),
                thresholds: xdr::Thresholds([1; 4]),
                signers: xdr::VecM::default(),
                ext: xdr::AccountEntryExt::V0,
            }),
            last_modified_ledger_seq: 0,
            ext: xdr::LedgerEntryExt::V0,
        });
        e.host().add_ledger_entry(&key, &entry, None).unwrap();
    }
    admin.mock_all_auths().trust(&address);
}

fn new_world<'a>() -> W<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let usdc = token::Client::new(&env, &sac.address());
    let usdc_admin = token::StellarAssetClient::new(&env, &sac.address());
    add_fee_trustline(&env, &usdc_admin);
    let laudo = LaudoClient::new(&env, &env.register(Laudo, ()));
    let admin = Address::generate(&env);
    let esc_id = env.register(escrow::WASM, (&admin, &BytesN::from_array(&env, &[0u8; 32])));
    let esc = escrow::Client::new(&env, &esc_id);
    W {
        usdc,
        usdc_admin,
        laudo,
        esc,
        platform: Address::generate(&env),
        client: Address::generate(&env),
        freelancer: Address::generate(&env),
        panel: [Address::generate(&env), Address::generate(&env), Address::generate(&env)],
        admin,
        env,
    }
}

fn init_escrow(w: &W, resolvers: Vec<Address>) {
    let env = &w.env;
    let props = escrow::Escrow {
        engagement_id: String::from_str(env, "logo-design-42"),
        title: String::from_str(env, "Logo design"),
        description: String::from_str(env, "Brand logo, 3 concepts"),
        roles: escrow::Roles {
            approvers: vec![env, w.client.clone()],
            service_providers: vec![env, w.freelancer.clone()],
            platform: w.platform.clone(),
            release_signers: vec![env, w.client.clone()],
            dispute_resolvers: resolvers,
            receiver: w.freelancer.clone(),
            admin: w.admin.clone(),
            observers: vec![env],
        },
        amount: AMOUNT,
        platform_fee: 0,
        milestones: vec![
            env,
            escrow::Milestone {
                description: String::from_str(env, "Deliver 3 logo concepts"),
                status: String::from_str(env, "Pending"),
                evidence: String::from_str(env, ""),
                approvals: escrow::MilestoneApprovals {
                    target: 1,
                    approval_count: 0,
                    approved_by: vec![env],
                },
            },
        ],
        dispute: escrow::Dispute {
            is_disputed: false,
            reason: String::from_str(env, ""),
            resolved: false,
        },
        released: false,
        trustline: escrow::Trustline { address: w.usdc.address.clone() },
        receiver_memo: 0,
    };
    w.esc.initialize_escrow(&props);
}

fn fund_and_dispute(w: &W) {
    w.usdc_admin.mint(&w.client, &AMOUNT);
    let stored = w.esc.get_escrow();
    w.esc.fund_escrow(&w.client, &stored, &AMOUNT);
    w.esc.dispute_escrow(&w.client, &String::from_str(&w.env, "Logo not delivered"));
}

fn split(env: &Env, a: &Address, a_bps: u32, b: &Address, b_bps: u32) -> Map<Address, u32> {
    let mut m = Map::new(env);
    m.set(a.clone(), a_bps);
    m.set(b.clone(), b_bps);
    m
}

fn terms(w: &W) -> Terms {
    Terms {
        panel: vec![&w.env, w.panel[0].clone(), w.panel[1].clone(), w.panel[2].clone()],
        quorum: 2,
        evidence_secs: EVIDENCE_SECS,
        vote_secs: VOTE_SECS,
        // If the panel never decides, refund the client.
        default_split: split(&w.env, &w.client, 10_000, &w.freelancer, 0),
    }
}

/// Registered, funded, disputed, case open.
fn open_world<'a>() -> W<'a> {
    let w = new_world();
    init_escrow(&w, vec![&w.env, w.laudo.address.clone()]);
    w.laudo.register(&w.esc.address, &terms(&w));
    fund_and_dispute(&w);
    w.laudo.open_case(&w.esc.address);
    w
}

fn s(env: &Env, t: &str) -> String {
    String::from_str(env, t)
}

fn h(env: &Env, b: u8) -> BytesN<32> {
    BytesN::from_array(env, &[b; 32])
}

fn usdc(x: i128) -> i128 {
    x / USDC
}

// ---------------- the problem today ----------------

#[test]
fn a01_today_one_of_three_resolvers_takes_everything_alone() {
    let w = new_world();
    let env = &w.env;
    let r = [Address::generate(env), Address::generate(env), Address::generate(env)];
    init_escrow(&w, vec![env, r[0].clone(), r[1].clone(), r[2].clone()]);
    fund_and_dispute(&w);

    let thief = Address::generate(env);
    let mut d: Map<Address, i128> = Map::new(env);
    d.set(thief.clone(), AMOUNT);
    env.mock_auths(&[MockAuth {
        address: &r[0],
        invoke: &MockAuthInvoke {
            contract: &w.esc.address,
            fn_name: "resolve_dispute",
            args: (r[0].clone(), d.clone()).into_val(env),
            sub_invokes: &[],
        },
    }]);
    w.esc.resolve_dispute(&r[0], &d);
    println!(
        "A01 one of three resolvers signed alone and sent {} of {} USDC to an outside address",
        usdc(w.usdc.balance(&thief)),
        usdc(AMOUNT)
    );
    assert!(w.usdc.balance(&thief) >= AMOUNT * 99 / 100);
    assert_eq!(w.usdc.balance(&w.client) + w.usdc.balance(&w.freelancer), 0);
}

// ---------------- registration rules ----------------

#[test]
fn b01_register_requires_laudo_as_sole_resolver() {
    let w = new_world();
    let other = Address::generate(&w.env);
    init_escrow(&w, vec![&w.env, w.laudo.address.clone(), other]);
    let r = w.laudo.try_register(&w.esc.address, &terms(&w));
    println!("B01 escrow with Laudo plus another resolver -> {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::NotSoleResolver)));
}

#[test]
fn b02_late_terms_need_every_party() {
    let w = new_world();
    let env = &w.env;
    init_escrow(&w, vec![env, w.laudo.address.clone()]);
    w.usdc_admin.mint(&w.client, &AMOUNT);
    w.esc.fund_escrow(&w.client, &w.esc.get_escrow(), &AMOUNT);
    let t = terms(&w);

    // Admin alone, after funding: refused.
    let admin_only = MockAuth {
        address: &w.admin,
        invoke: &MockAuthInvoke {
            contract: &w.laudo.address,
            fn_name: "register",
            args: (w.esc.address.clone(), t.clone()).into_val(env),
            sub_invokes: &[],
        },
    };
    env.mock_auths(&[admin_only]);
    let alone = w.laudo.try_register(&w.esc.address, &t);

    // Admin plus client but not the freelancer: refused.
    let args = (w.esc.address.clone(), t.clone()).into_val(env);
    let inv = MockAuthInvoke { contract: &w.laudo.address, fn_name: "register", args, sub_invokes: &[] };
    env.mock_auths(&[
        MockAuth { address: &w.admin, invoke: &inv },
        MockAuth { address: &w.client, invoke: &inv },
    ]);
    let missing_one = w.laudo.try_register(&w.esc.address, &t);

    // Everyone signs: accepted.
    env.mock_auths(&[
        MockAuth { address: &w.admin, invoke: &inv },
        MockAuth { address: &w.client, invoke: &inv },
        MockAuth { address: &w.freelancer, invoke: &inv },
    ]);
    let all = w.laudo.try_register(&w.esc.address, &t);
    println!(
        "B02 terms after funding: admin alone -> rejected {}; freelancer missing -> rejected {}; all parties -> accepted {}",
        alone.is_err(),
        missing_one.is_err(),
        all.is_ok()
    );
    assert!(alone.is_err());
    assert!(missing_one.is_err());
    assert!(all.is_ok());
}

#[test]
fn b03_register_requires_escrow_admin_signature() {
    let w = new_world();
    init_escrow(&w, vec![&w.env, w.laudo.address.clone()]);
    w.env.set_auths(&[]);
    let r = w.laudo.try_register(&w.esc.address, &terms(&w));
    println!("B03 register without the escrow admin's signature -> rejected: {}", r.is_err());
    assert!(r.is_err());
}

#[test]
fn b04_register_validates_terms() {
    let w = new_world();
    let env = &w.env;
    init_escrow(&w, vec![env, w.laudo.address.clone()]);
    let base = terms(&w);

    let mut t = base.clone();
    t.panel = vec![env, w.panel[0].clone(), w.freelancer.clone(), w.panel[2].clone()];
    let party_on_panel = w.laudo.try_register(&w.esc.address, &t);

    let mut t = base.clone();
    t.quorum = 1;
    let weak_quorum = w.laudo.try_register(&w.esc.address, &t);

    let mut t = base.clone();
    t.evidence_secs = 10;
    let short_window = w.laudo.try_register(&w.esc.address, &t);

    let mut t = base.clone();
    t.default_split = split(env, &w.client, 6_000, &w.freelancer, 3_000);
    let bad_default = w.laudo.try_register(&w.esc.address, &t);

    let mut t = base.clone();
    t.default_split = split(env, &w.client, 5_000, &w.panel[0], 5_000);
    let default_to_outsider = w.laudo.try_register(&w.esc.address, &t);

    println!(
        "B04 party on panel -> {:?}; quorum 1 of 3 -> {:?}; 10 s window -> {:?}; default 90% -> {:?}; default pays a non-party -> {:?}",
        party_on_panel.as_ref().err(),
        weak_quorum.as_ref().err(),
        short_window.as_ref().err(),
        bad_default.as_ref().err(),
        default_to_outsider.as_ref().err()
    );
    assert_eq!(party_on_panel, Err(Ok(Error::PanelMemberIsParty)));
    assert_eq!(weak_quorum, Err(Ok(Error::InvalidQuorum)));
    assert_eq!(short_window, Err(Ok(Error::InvalidWindow)));
    assert_eq!(bad_default, Err(Ok(Error::InvalidSplit)));
    assert_eq!(default_to_outsider, Err(Ok(Error::InvalidSplit)));
}

#[test]
fn b05_terms_cannot_be_changed() {
    let w = new_world();
    init_escrow(&w, vec![&w.env, w.laudo.address.clone()]);
    w.laudo.register(&w.esc.address, &terms(&w));
    let mut t = terms(&w);
    t.default_split = split(&w.env, &w.client, 0, &w.freelancer, 10_000);
    let r = w.laudo.try_register(&w.esc.address, &t);
    println!("B05 second register with new terms -> {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::TermsAlreadyRegistered)));
}

#[test]
fn b06_case_needs_a_real_dispute() {
    let w = new_world();
    init_escrow(&w, vec![&w.env, w.laudo.address.clone()]);
    w.laudo.register(&w.esc.address, &terms(&w));
    let r = w.laudo.try_open_case(&w.esc.address);
    println!("B06 open case with no dispute on the escrow -> {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::EscrowNotDisputed)));
}

// ---------------- the fix ----------------

#[test]
fn c01_panel_decision_executes_with_no_signatures() {
    let w = open_world();
    let env = &w.env;
    w.laudo.file_evidence(&w.esc.address, &w.client, &s(env, "ipfs://client-brief"), &h(env, 1));
    w.laudo.file_evidence(&w.esc.address, &w.freelancer, &s(env, "ipfs://drafts-v3"), &h(env, 2));
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + 1);
    let verdict = split(env, &w.freelancer, 7_000, &w.client, 3_000);
    w.laudo.vote(&w.esc.address, &w.panel[0], &verdict, &s(env, "ipfs://reason-a"));
    w.laudo.vote(&w.esc.address, &w.panel[2], &verdict, &s(env, "ipfs://reason-c"));

    env.set_auths(&[]); // nobody signs anything from here
    w.laudo.execute(&w.esc.address);

    let c = w.laudo.get_case(&w.esc.address);
    let (f, cl) = (w.usdc.balance(&w.freelancer), w.usdc.balance(&w.client));
    println!(
        "C01 2-of-3 verdict executed with zero signatures: freelancer {} USDC, client {} USDC, outcome {:?}",
        usdc(f),
        usdc(cl),
        c.outcome
    );
    assert_eq!(c.outcome, Outcome::PanelDecision);
    assert!(w.esc.get_escrow().dispute.resolved);
    assert!(f > cl && cl > 0);
    assert_eq!(c.evidence.len(), 2);
}

#[test]
fn c02_nobody_can_call_the_escrow_as_laudo() {
    let w = open_world();
    let env = &w.env;
    env.set_auths(&[]);
    let mut d: Map<Address, i128> = Map::new(env);
    d.set(Address::generate(env), AMOUNT);
    let r = w.esc.try_resolve_dispute(&w.laudo.address, &d);
    println!("C02 outside call naming Laudo as the resolver -> rejected: {}", r.is_err());
    assert!(r.is_err());
    assert!(!w.esc.get_escrow().dispute.resolved);
}

#[test]
fn c03_one_vote_is_not_enough() {
    let w = open_world();
    let env = &w.env;
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + 1);
    let v = split(env, &w.freelancer, 10_000, &w.client, 0);
    w.laudo.vote(&w.esc.address, &w.panel[0], &v, &s(env, ""));
    let r = w.laudo.try_execute(&w.esc.address);
    println!("C03 one vote, execute -> {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::QuorumNotReached)));
}

#[test]
fn c04_different_verdicts_do_not_reach_quorum() {
    let w = open_world();
    let env = &w.env;
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + 1);
    w.laudo.vote(&w.esc.address, &w.panel[0], &split(env, &w.freelancer, 7_000, &w.client, 3_000), &s(env, ""));
    w.laudo.vote(&w.esc.address, &w.panel[1], &split(env, &w.freelancer, 5_000, &w.client, 5_000), &s(env, ""));
    let r = w.laudo.try_execute(&w.esc.address);
    println!("C04 two different verdicts -> {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::QuorumNotReached)));
}

#[test]
fn c05_silent_panel_default_unlocks_funds() {
    let w = open_world();
    let env = &w.env;
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + VOTE_SECS + 1);
    env.set_auths(&[]);
    w.laudo.execute(&w.esc.address);
    let c = w.laudo.get_case(&w.esc.address);
    println!(
        "C05 nobody voted for 7 days -> {:?}, client refunded {} USDC",
        c.outcome,
        usdc(w.usdc.balance(&w.client))
    );
    assert_eq!(c.outcome, Outcome::DefaultApplied);
    assert!(w.usdc.balance(&w.client) >= AMOUNT * 99 / 100);
}

#[test]
fn c06_windows_are_enforced() {
    let w = open_world();
    let env = &w.env;
    let v = split(env, &w.freelancer, 5_000, &w.client, 5_000);
    let early_vote = w.laudo.try_vote(&w.esc.address, &w.panel[0], &v, &s(env, ""));
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + 1);
    let late_evidence = w.laudo.try_file_evidence(&w.esc.address, &w.client, &s(env, "x"), &h(env, 9));
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + VOTE_SECS + 1);
    let late_vote = w.laudo.try_vote(&w.esc.address, &w.panel[1], &v, &s(env, ""));
    println!(
        "C06 vote during evidence -> {:?}; evidence after deadline -> {:?}; vote after deadline -> {:?}",
        early_vote.as_ref().err(),
        late_evidence.as_ref().err(),
        late_vote.as_ref().err()
    );
    assert_eq!(early_vote, Err(Ok(Error::VotingNotOpen)));
    assert_eq!(late_evidence, Err(Ok(Error::EvidenceWindowClosed)));
    assert_eq!(late_vote, Err(Ok(Error::VotingClosed)));
}

#[test]
fn c07_outsiders_self_dealing_bad_splits_and_double_votes_rejected() {
    let w = open_world();
    let env = &w.env;
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + 1);
    let fair = split(env, &w.freelancer, 5_000, &w.client, 5_000);
    let outsider = w.laudo.try_vote(&w.esc.address, &Address::generate(env), &fair, &s(env, ""));
    let self_deal = w.laudo.try_vote(&w.esc.address, &w.panel[0], &split(env, &w.panel[0], 10_000, &w.client, 0), &s(env, ""));
    let bad_sum = w.laudo.try_vote(&w.esc.address, &w.panel[1], &split(env, &w.freelancer, 9_000, &w.client, 500), &s(env, ""));
    w.laudo.vote(&w.esc.address, &w.panel[2], &fair, &s(env, ""));
    let twice = w.laudo.try_vote(&w.esc.address, &w.panel[2], &fair, &s(env, ""));
    let stranger_evidence = {
        env.ledger().set_timestamp(T0);
        w.laudo.try_file_evidence(&w.esc.address, &Address::generate(env), &s(env, "x"), &h(env, 3))
    };
    println!(
        "C07 outsider vote -> {:?}; pay a panel member -> {:?}; split not 100% -> {:?}; vote twice -> {:?}; outsider evidence -> {:?}",
        outsider.as_ref().err(),
        self_deal.as_ref().err(),
        bad_sum.as_ref().err(),
        twice.as_ref().err(),
        stranger_evidence.as_ref().err()
    );
    assert_eq!(outsider, Err(Ok(Error::NotPanelMember)));
    assert_eq!(self_deal, Err(Ok(Error::InvalidSplit)));
    assert_eq!(bad_sum, Err(Ok(Error::InvalidSplit)));
    assert_eq!(twice, Err(Ok(Error::AlreadyVoted)));
    assert_eq!(stranger_evidence, Err(Ok(Error::NotParty)));
}

#[test]
fn c08_cannot_execute_twice() {
    let w = open_world();
    w.env.ledger().set_timestamp(T0 + EVIDENCE_SECS + VOTE_SECS + 1);
    w.laudo.execute(&w.esc.address);
    let r = w.laudo.try_execute(&w.esc.address);
    println!("C08 second execute -> {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::AlreadyExecuted)));
}

#[test]
fn c09_votes_and_evidence_need_their_own_signature() {
    let w = open_world();
    let env = &w.env;
    env.set_auths(&[]);
    let ev = w.laudo.try_file_evidence(&w.esc.address, &w.client, &s(env, "x"), &h(env, 4));
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + 1);
    let v = w.laudo.try_vote(&w.esc.address, &w.panel[0], &split(env, &w.freelancer, 5_000, &w.client, 5_000), &s(env, ""));
    println!(
        "C09 evidence without the party's signature -> rejected: {}; vote without the member's signature -> rejected: {}",
        ev.is_err(),
        v.is_err()
    );
    assert!(ev.is_err() && v.is_err());
}

#[test]
fn c10_one_laudo_serves_many_escrows() {
    let w = open_world();
    let env = &w.env;
    // A second escrow, same Laudo, different terms.
    let esc2 = escrow::Client::new(env, &env.register(escrow::WASM, (&w.admin, &BytesN::from_array(env, &[0u8; 32]))));
    let w2 = W { esc: esc2, ..new_world_sharing(&w) };
    init_escrow(&w2, vec![env, w.laudo.address.clone()]);
    let mut t = terms(&w2);
    t.default_split = split(env, &w2.client, 5_000, &w2.freelancer, 5_000);
    w.laudo.register(&w2.esc.address, &t);
    fund_and_dispute(&w2);
    w.laudo.open_case(&w2.esc.address);
    env.ledger().set_timestamp(T0 + EVIDENCE_SECS + VOTE_SECS + 1);
    w.laudo.execute(&w2.esc.address);
    let first = w.laudo.get_case(&w.esc.address).outcome;
    println!(
        "C10 second escrow settled by default 50/50 (freelancer {} USDC); first escrow still {:?}",
        usdc(w2.usdc.balance(&w2.freelancer)),
        first
    );
    assert_eq!(first, Outcome::Open);
    assert!(w2.usdc.balance(&w2.freelancer) > 0);
}

/// Same env, token, Laudo and panel; new client and freelancer.
fn new_world_sharing<'a>(w: &W<'a>) -> W<'a> {
    let env = &w.env;
    W {
        env: env.clone(),
        usdc: token::Client::new(env, &w.usdc.address),
        usdc_admin: token::StellarAssetClient::new(env, &w.usdc.address),
        laudo: LaudoClient::new(env, &w.laudo.address),
        esc: escrow::Client::new(env, &w.esc.address),
        admin: w.admin.clone(),
        platform: w.platform.clone(),
        client: Address::generate(env),
        freelancer: Address::generate(env),
        panel: w.panel.clone(),
    }
}
