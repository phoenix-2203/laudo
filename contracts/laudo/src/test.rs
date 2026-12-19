//! Laudo runs here against Trustless Work's real escrow wasm, all five builds
//! (vendor/trustless-work): v1 single-release, and v2 single- and multi-release, main and develop.
//! Nothing is mocked except signatures, which tests mock or withhold on purpose.
extern crate std;
use std::println;
use std::rc::Rc;

use crate::{escrow, escrow_multi, escrow_v1, EscrowKind, Error, Laudo, LaudoClient, Outcome, Terms};
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token, vec, xdr, Address, BytesN, Env, IntoVal, Map, String, Vec,
};

mod escrow_dev {
    soroban_sdk::contractimport!(file = "../../vendor/trustless-work/escrow_single_release_v2_develop_test.wasm");
}
mod escrow_multi_dev {
    soroban_sdk::contractimport!(file = "../../vendor/trustless-work/escrow_multi_release_v2_develop.wasm");
}

const AMOUNT: i128 = 1_000_0000000; // 1,000 USDC, 7 decimals
const USDC: i128 = 10_000_000;
const TW_MAIN_FEE: &str = "GBWWSOATPLIC72ZBOIM7WJCT7VCAHNWW4QUBZ2H4FORMCCIUM5ZVKSZN";
const T0: u64 = 1_000_000;
const EVIDENCE_SECS: u64 = 3 * 24 * 3600;
const VOTE_SECS: u64 = 4 * 24 * 3600;
const AFTER_EVIDENCE: u64 = T0 + EVIDENCE_SECS + 1;
const AFTER_VOTING: u64 = T0 + EVIDENCE_SECS + VOTE_SECS + 1;

struct W<'a> {
    env: Env,
    usdc: token::Client<'a>,
    usdc_admin: token::StellarAssetClient<'a>,
    laudo: LaudoClient<'a>,
    tw_dev_fee: Address,
    esc: Address,
    kind: EscrowKind,
    admin: Address,
    platform: Address,
    client: Address,
    freelancer: Address,
    panel: [Address; 3],
}

fn add_account(e: &Env, key: [u8; 32]) -> Address {
    let id = xdr::AccountId(xdr::PublicKey::PublicKeyTypeEd25519(xdr::Uint256(key)));
    let lk = Rc::new(xdr::LedgerKey::Account(xdr::LedgerKeyAccount { account_id: id.clone() }));
    if e.host().get_ledger_entry(&lk).unwrap().is_none() {
        let entry = Rc::new(xdr::LedgerEntry {
            data: xdr::LedgerEntryData::Account(xdr::AccountEntry {
                account_id: id,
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
        e.host().add_ledger_entry(&lk, &entry, None).unwrap();
    }
    Address::from_str(e, &stellar_strkey::ed25519::PublicKey(key).to_string())
}

/// A classic Stellar account (G...) with no trustlines.
fn new_account(e: &Env, seed: u8) -> Address {
    let mut k = [seed; 32];
    k[0] = 0x42;
    add_account(e, k)
}

/// Trustless Work's mainnet fee account must exist and trust USDC (as in TW's own tests).
fn add_main_fee_account(e: &Env, admin: &token::StellarAssetClient) {
    let pk = stellar_strkey::ed25519::PublicKey::from_string(TW_MAIN_FEE).unwrap();
    let address = add_account(e, pk.0);
    admin.mock_all_auths().trust(&address);
}

fn world<'a>(kind: EscrowKind) -> W<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(T0);
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let usdc = token::Client::new(&env, &sac.address());
    let usdc_admin = token::StellarAssetClient::new(&env, &sac.address());
    add_main_fee_account(&env, &usdc_admin);
    // Develop builds take TW's fee account as an argument; Laudo pins it at deploy.
    let tw_dev_fee = Address::generate(&env);
    let laudo = LaudoClient::new(&env, &env.register(Laudo, (tw_dev_fee.clone(),)));
    let admin = Address::generate(&env);
    let zero = BytesN::from_array(&env, &[0u8; 32]);
    let esc = match kind {
        EscrowKind::SingleMain => env.register(escrow::WASM, (&admin, &zero)),
        EscrowKind::SingleDevelop => env.register(escrow_dev::WASM, (&admin, &zero)),
        EscrowKind::MultiMain => env.register(escrow_multi::WASM, (&admin, &zero)),
        EscrowKind::MultiDevelop => env.register(escrow_multi_dev::WASM, (&admin, &zero)),
        EscrowKind::SingleV1 => env.register(escrow_v1::WASM, ()),
    };
    // v1 has no admin role: the platform deploys and manages the escrow.
    let platform = if kind == EscrowKind::SingleV1 { admin.clone() } else { Address::generate(&env) };
    W {
        usdc,
        usdc_admin,
        laudo,
        tw_dev_fee,
        esc,
        kind,
        platform,
        client: Address::generate(&env),
        freelancer: Address::generate(&env),
        panel: [Address::generate(&env), Address::generate(&env), Address::generate(&env)],
        admin,
        env,
    }
}

fn s(env: &Env, t: &str) -> String {
    String::from_str(env, t)
}

fn init(w: &W, resolvers: Vec<Address>) {
    init_with(w, resolvers, w.freelancer.clone());
}

/// Initialize the escrow in whichever build `w.kind` is. Multi-release escrows
/// get two milestones of AMOUNT/2 each, both paid to `receiver`.
fn init_with(w: &W, resolvers: Vec<Address>, receiver: Address) {
    let e = &w.env;
    macro_rules! single {
        ($m:ident) => {
            $m::Client::new(e, &w.esc).initialize_escrow(&$m::Escrow {
                engagement_id: s(e, "logo-42"),
                title: s(e, "Logo design"),
                description: s(e, "Three logo concepts"),
                roles: $m::Roles {
                    approvers: vec![e, w.client.clone()],
                    service_providers: vec![e, w.freelancer.clone()],
                    platform: w.platform.clone(),
                    release_signers: vec![e, w.client.clone()],
                    dispute_resolvers: resolvers.clone(),
                    receiver: receiver.clone(),
                    admin: w.admin.clone(),
                    observers: vec![e],
                },
                amount: AMOUNT,
                platform_fee: 0,
                milestones: vec![e, $m::Milestone {
                    description: s(e, "Deliver 3 concepts"),
                    status: s(e, "Pending"),
                    evidence: s(e, ""),
                    approvals: $m::MilestoneApprovals { target: 1, approval_count: 0, approved_by: vec![e] },
                }],
                dispute: $m::Dispute { is_disputed: false, reason: s(e, ""), resolved: false },
                released: false,
                trustline: $m::Trustline { address: w.usdc.address.clone() },
                receiver_memo: 0,
            })
        };
    }
    macro_rules! multi {
        ($m:ident) => {{
            let ms = |d: &str| $m::Milestone {
                description: s(e, d),
                status: s(e, "Pending"),
                evidence: s(e, ""),
                approvals: $m::MilestoneApprovals { target: 1, approval_count: 0, approved_by: vec![e] },
                amount: AMOUNT / 2,
                dispute: $m::Dispute { is_disputed: false, reason: s(e, ""), resolved: false },
                released: false,
                receiver: receiver.clone(),
            };
            $m::Client::new(e, &w.esc).initialize_escrow(&$m::Escrow {
                engagement_id: s(e, "site-7"),
                title: s(e, "Website"),
                description: s(e, "Design, then build"),
                roles: $m::Roles {
                    approvers: vec![e, w.client.clone()],
                    service_providers: vec![e, w.freelancer.clone()],
                    platform: w.platform.clone(),
                    release_signers: vec![e, w.client.clone()],
                    dispute_resolvers: resolvers.clone(),
                    admin: w.admin.clone(),
                    observers: vec![e],
                },
                platform_fee: 0,
                milestones: vec![e, ms("Design"), ms("Build")],
                trustline: $m::Trustline { address: w.usdc.address.clone() },
                receiver_memo: 0,
            })
        }};
    }
    match w.kind {
        EscrowKind::SingleMain => {
            single!(escrow);
        }
        EscrowKind::SingleDevelop => {
            single!(escrow_dev);
        }
        EscrowKind::MultiMain => {
            multi!(escrow_multi);
        }
        EscrowKind::MultiDevelop => {
            multi!(escrow_multi_dev);
        }
        EscrowKind::SingleV1 => {
            // v1 holds exactly one resolver.
            escrow_v1::Client::new(e, &w.esc).initialize_escrow(&escrow_v1::Escrow {
                engagement_id: s(e, "bounty-4"),
                title: s(e, "Bug bounty"),
                description: s(e, "Checkout API"),
                roles: escrow_v1::Roles {
                    approver: w.client.clone(),
                    service_provider: w.freelancer.clone(),
                    platform: w.platform.clone(),
                    release_signer: w.client.clone(),
                    dispute_resolver: resolvers.get(0).unwrap(),
                    receiver: receiver.clone(),
                },
                amount: AMOUNT,
                // 1%, as BountyBox's BB-004 sets it.
                platform_fee: 100,
                milestones: vec![e, escrow_v1::Milestone {
                    description: s(e, "Report the bug"),
                    status: s(e, "Pending"),
                    evidence: s(e, ""),
                    approved: false,
                }],
                flags: escrow_v1::Flags { disputed: false, released: false, resolved: false },
                trustline: escrow_v1::Trustline { address: w.usdc.address.clone() },
                receiver_memo: 0,
            });
        }
    }
}

/// Fund the escrow and dispute it (milestone 0 for multi-release).
fn fund_and_dispute(w: &W) {
    let e = &w.env;
    w.usdc_admin.mint(&w.client, &AMOUNT);
    let why = s(e, "Work not delivered");
    match w.kind {
        EscrowKind::SingleMain => {
            let c = escrow::Client::new(e, &w.esc);
            c.fund_escrow(&w.client, &c.get_escrow(), &AMOUNT);
            c.dispute_escrow(&w.client, &why);
        }
        EscrowKind::SingleDevelop => {
            let c = escrow_dev::Client::new(e, &w.esc);
            c.fund_escrow(&w.client, &c.get_escrow(), &AMOUNT);
            c.dispute_escrow(&w.client, &why);
        }
        EscrowKind::MultiMain => {
            let c = escrow_multi::Client::new(e, &w.esc);
            c.fund_escrow(&w.client, &c.get_escrow(), &AMOUNT);
            c.dispute_milestones(&w.client, &vec![e, 0u32], &why);
        }
        EscrowKind::MultiDevelop => {
            let c = escrow_multi_dev::Client::new(e, &w.esc);
            c.fund_escrow(&w.client, &c.get_escrow(), &AMOUNT);
            c.dispute_milestones(&w.client, &vec![e, 0u32], &why);
        }
        EscrowKind::SingleV1 => {
            let c = escrow_v1::Client::new(e, &w.esc);
            c.fund_escrow(&w.client, &c.get_escrow(), &AMOUNT);
            c.dispute_escrow(&w.client);
        }
    }
}

fn split(env: &Env, a: &Address, a_bps: u32, b: &Address, b_bps: u32) -> Map<Address, u32> {
    let mut m = Map::new(env);
    m.set(a.clone(), a_bps);
    m.set(b.clone(), b_bps);
    m
}

fn terms(w: &W) -> Terms {
    Terms {
        kind: w.kind,
        panel: vec![&w.env, w.panel[0].clone(), w.panel[1].clone(), w.panel[2].clone()],
        quorum: 2,
        evidence_secs: EVIDENCE_SECS,
        vote_secs: VOTE_SECS,
        // If the panel never decides, refund the client.
        default_split: split(&w.env, &w.client, 10_000, &w.freelancer, 0),
    }
}

/// Registered, funded, disputed, case open on milestone 0.
fn open_world<'a>(kind: EscrowKind) -> W<'a> {
    let w = world(kind);
    init(&w, vec![&w.env, w.laudo.address.clone()]);
    w.laudo.register(&w.esc, &terms(&w));
    fund_and_dispute(&w);
    w.laudo.open_case(&w.esc, &0);
    w
}

fn h(env: &Env, b: u8) -> BytesN<32> {
    BytesN::from_array(env, &[b; 32])
}

fn usd(x: i128) -> f64 {
    x as f64 / USDC as f64
}

fn disputed_amount(kind: EscrowKind) -> i128 {
    if matches!(kind, EscrowKind::MultiMain | EscrowKind::MultiDevelop) {
        AMOUNT / 2
    } else {
        AMOUNT
    }
}

const ALL: [EscrowKind; 5] = [EscrowKind::SingleMain, EscrowKind::SingleDevelop, EscrowKind::MultiMain, EscrowKind::MultiDevelop, EscrowKind::SingleV1];

// ================= A. the problem today =================

#[test]
fn a01_today_one_of_three_resolvers_takes_everything_alone() {
    let w = world(EscrowKind::SingleMain);
    let env = &w.env;
    let r = [Address::generate(env), Address::generate(env), Address::generate(env)];
    init(&w, vec![env, r[0].clone(), r[1].clone(), r[2].clone()]);
    fund_and_dispute(&w);
    let outsider = Address::generate(env);
    let mut d: Map<Address, i128> = Map::new(env);
    d.set(outsider.clone(), AMOUNT);
    env.mock_auths(&[MockAuth {
        address: &r[0],
        invoke: &MockAuthInvoke { contract: &w.esc, fn_name: "resolve_dispute", args: (r[0].clone(), d.clone()).into_val(env), sub_invokes: &[] },
    }]);
    escrow::Client::new(env, &w.esc).resolve_dispute(&r[0], &d);
    println!("A01 one of three resolvers signed alone and sent {} of {} USDC to an outside address", usd(w.usdc.balance(&outsider)), usd(AMOUNT));
    assert!(w.usdc.balance(&outsider) >= AMOUNT * 99 / 100);
}

// ================= B. registration =================

#[test]
fn b01_register_requires_laudo_as_sole_resolver() {
    for kind in ALL {
        let w = world(kind);
        // v1 holds one resolver, so there the test names someone other than Laudo.
        let resolvers = if kind == EscrowKind::SingleV1 {
            vec![&w.env, Address::generate(&w.env)]
        } else {
            vec![&w.env, w.laudo.address.clone(), Address::generate(&w.env)]
        };
        init(&w, resolvers);
        let r = w.laudo.try_register(&w.esc, &terms(&w));
        println!("B01 {:?}: Laudo plus another resolver (v1: another resolver) -> {:?}", kind, r.as_ref().err());
        assert_eq!(r, Err(Ok(Error::NotSoleResolver)));
    }
}

#[test]
fn b02_every_party_and_the_admin_must_sign_the_terms() {
    let w = world(EscrowKind::SingleMain);
    let env = &w.env;
    init(&w, vec![env, w.laudo.address.clone()]);
    let t = terms(&w);
    let args = (w.esc.clone(), t.clone()).into_val(env);
    let inv = MockAuthInvoke { contract: &w.laudo.address, fn_name: "register", args, sub_invokes: &[] };
    env.mock_auths(&[MockAuth { address: &w.admin, invoke: &inv }]);
    let admin_alone = w.laudo.try_register(&w.esc, &t);
    env.mock_auths(&[MockAuth { address: &w.admin, invoke: &inv }, MockAuth { address: &w.client, invoke: &inv }]);
    let no_freelancer = w.laudo.try_register(&w.esc, &t);
    env.mock_auths(&[MockAuth { address: &w.client, invoke: &inv }, MockAuth { address: &w.freelancer, invoke: &inv }]);
    let no_admin = w.laudo.try_register(&w.esc, &t);
    env.mock_auths(&[
        MockAuth { address: &w.admin, invoke: &inv },
        MockAuth { address: &w.client, invoke: &inv },
        MockAuth { address: &w.freelancer, invoke: &inv },
    ]);
    let all = w.laudo.try_register(&w.esc, &t);
    println!(
        "B02 terms signed by admin alone -> rejected {}; freelancer missing -> rejected {}; admin missing -> rejected {}; all three -> accepted {}",
        admin_alone.is_err(),
        no_freelancer.is_err(),
        no_admin.is_err(),
        all.is_ok()
    );
    assert!(admin_alone.is_err() && no_freelancer.is_err() && no_admin.is_err() && all.is_ok());
}

#[test]
fn b03_register_validates_terms() {
    let w = world(EscrowKind::SingleMain);
    let env = &w.env;
    init(&w, vec![env, w.laudo.address.clone()]);
    let base = terms(&w);
    let mut t = base.clone();
    t.panel = vec![env, w.panel[0].clone(), w.freelancer.clone(), w.panel[2].clone()];
    let party_on_panel = w.laudo.try_register(&w.esc, &t);
    let mut t = base.clone();
    t.panel = vec![env, w.panel[0].clone(), w.platform.clone(), w.panel[2].clone()];
    let platform_on_panel = w.laudo.try_register(&w.esc, &t);
    let mut t = base.clone();
    t.panel = vec![env, w.panel[0].clone(), w.panel[0].clone(), w.panel[2].clone()];
    let duplicate = w.laudo.try_register(&w.esc, &t);
    let mut t = base.clone();
    t.quorum = 1;
    let weak_quorum = w.laudo.try_register(&w.esc, &t);
    let mut t = base.clone();
    t.evidence_secs = 10;
    let short_window = w.laudo.try_register(&w.esc, &t);
    let mut t = base.clone();
    t.default_split = split(env, &w.client, 6_000, &w.freelancer, 3_000);
    let bad_default = w.laudo.try_register(&w.esc, &t);
    let mut t = base.clone();
    t.default_split = split(env, &w.client, 5_000, &w.panel[0], 5_000);
    let default_to_outsider = w.laudo.try_register(&w.esc, &t);
    let mut t = base.clone();
    t.kind = EscrowKind::MultiMain;
    let wrong_kind = w.laudo.try_register(&w.esc, &t);
    println!(
        "B03 party on panel {:?}; platform on panel {:?}; duplicate member {:?}; quorum 1 of 3 {:?}; 10 s window {:?}; default 90% {:?}; default to outsider {:?}; wrong escrow kind rejected {}",
        party_on_panel.as_ref().err(),
        platform_on_panel.as_ref().err(),
        duplicate.as_ref().err(),
        weak_quorum.as_ref().err(),
        short_window.as_ref().err(),
        bad_default.as_ref().err(),
        default_to_outsider.as_ref().err(),
        wrong_kind.is_err()
    );
    assert_eq!(party_on_panel, Err(Ok(Error::PanelMemberIsParty)));
    assert_eq!(platform_on_panel, Err(Ok(Error::PanelMemberIsParty)));
    assert_eq!(duplicate, Err(Ok(Error::InvalidPanel)));
    assert_eq!(weak_quorum, Err(Ok(Error::InvalidQuorum)));
    assert_eq!(short_window, Err(Ok(Error::InvalidWindow)));
    assert_eq!(bad_default, Err(Ok(Error::InvalidSplit)));
    assert_eq!(default_to_outsider, Err(Ok(Error::InvalidSplit)));
    assert!(wrong_kind.is_err());
}

#[test]
fn b04_terms_cannot_be_changed() {
    let w = world(EscrowKind::SingleMain);
    init(&w, vec![&w.env, w.laudo.address.clone()]);
    w.laudo.register(&w.esc, &terms(&w));
    let mut t = terms(&w);
    t.default_split = split(&w.env, &w.client, 0, &w.freelancer, 10_000);
    let r = w.laudo.try_register(&w.esc, &t);
    println!("B04 second register with new terms -> {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::TermsAlreadyRegistered)));
}

#[test]
fn b05_case_needs_a_real_dispute_and_a_real_milestone() {
    let w = world(EscrowKind::MultiMain);
    init(&w, vec![&w.env, w.laudo.address.clone()]);
    w.laudo.register(&w.esc, &terms(&w));
    let no_dispute = w.laudo.try_open_case(&w.esc, &0);
    fund_and_dispute(&w);
    let other_milestone = w.laudo.try_open_case(&w.esc, &1);
    let missing = w.laudo.try_open_case(&w.esc, &7);
    let ok = w.laudo.try_open_case(&w.esc, &0);
    let twice = w.laudo.try_open_case(&w.esc, &0);
    println!(
        "B05 no dispute {:?}; undisputed milestone {:?}; milestone 7 {:?}; disputed milestone opened {}; opened twice {:?}",
        no_dispute.as_ref().err(),
        other_milestone.as_ref().err(),
        missing.as_ref().err(),
        ok.is_ok(),
        twice.as_ref().err()
    );
    assert_eq!(no_dispute, Err(Ok(Error::EscrowNotDisputed)));
    assert_eq!(other_milestone, Err(Ok(Error::EscrowNotDisputed)));
    assert_eq!(missing, Err(Ok(Error::InvalidMilestone)));
    assert!(ok.is_ok());
    assert_eq!(twice, Err(Ok(Error::CaseAlreadyOpen)));
}

#[test]
fn b06_a_resolver_added_after_registration_blocks_the_case() {
    let w = world(EscrowKind::SingleMain);
    let env = &w.env;
    init(&w, vec![env, w.laudo.address.clone()]);
    w.laudo.register(&w.esc, &terms(&w));
    // Before funding, the escrow admin adds a second resolver on Trustless Work.
    let c = escrow::Client::new(env, &w.esc);
    let mut props = c.get_escrow();
    props.roles.dispute_resolvers = vec![env, w.laudo.address.clone(), Address::generate(env)];
    c.update_escrow(&w.admin, &props);
    fund_and_dispute(&w);
    let r = w.laudo.try_open_case(&w.esc, &0);
    println!("B06 second resolver added after terms -> open case {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::NotSoleResolver)));
}

#[test]
fn b07_v1_platform_swapping_the_resolver_blocks_the_case() {
    let w = world(EscrowKind::SingleV1);
    let env = &w.env;
    init(&w, vec![env, w.laudo.address.clone()]);
    w.laudo.register(&w.esc, &terms(&w));
    // On v1 the platform can update the escrow before it is funded.
    let c = escrow_v1::Client::new(env, &w.esc);
    let mut props = c.get_escrow();
    props.roles.dispute_resolver = Address::generate(env);
    c.update_escrow(&w.platform, &props);
    fund_and_dispute(&w);
    let r = w.laudo.try_open_case(&w.esc, &0);
    println!("B07 v1 platform replaced Laudo as resolver after terms -> open case {:?}", r.as_ref().err());
    assert_eq!(r, Err(Ok(Error::NotSoleResolver)));
}

// ================= C. panel decisions on every escrow build =================

#[test]
fn c01_panel_decision_pays_with_no_signatures_on_every_build() {
    for kind in ALL {
        let w = open_world(kind);
        let env = &w.env;
        w.laudo.file_evidence(&w.esc, &0, &w.client, &s(env, "ipfs://brief"), &h(env, 1));
        w.laudo.file_evidence(&w.esc, &0, &w.freelancer, &s(env, "ipfs://drafts"), &h(env, 2));
        env.ledger().set_timestamp(AFTER_EVIDENCE);
        let verdict = split(env, &w.freelancer, 7_000, &w.client, 3_000);
        w.laudo.vote(&w.esc, &0, &w.panel[0], &verdict, &s(env, "ipfs://r0"));
        w.laudo.vote(&w.esc, &0, &w.panel[2], &verdict, &s(env, "ipfs://r2"));
        env.set_auths(&[]); // nobody signs anything from here
        let paid = w.laudo.execute(&w.esc, &0);
        let c = w.laudo.get_case(&w.esc, &0);
        let total: i128 = paid.values().iter().sum();
        let (f, cl) = (w.usdc.balance(&w.freelancer), w.usdc.balance(&w.client));
        let fee_to = if matches!(kind, EscrowKind::SingleDevelop | EscrowKind::MultiDevelop | EscrowKind::SingleV1) {
            w.usdc.balance(&w.tw_dev_fee)
        } else {
            w.usdc.balance(&Address::from_str(env, TW_MAIN_FEE))
        };
        println!(
            "C01 {:?}: 2-of-3 verdict, zero signatures -> freelancer {} USDC, client {} USDC, TW fee {} USDC to the right account, outcome {:?}",
            kind,
            usd(f),
            usd(cl),
            usd(fee_to),
            c.outcome
        );
        assert_eq!(c.outcome, Outcome::PanelDecision);
        assert_eq!(total, disputed_amount(kind));
        assert!(f > cl && cl > 0 && fee_to > 0);
        // The v1 world also charges a 1% platform fee, as BountyBox does.
        let platform_fee = if kind == EscrowKind::SingleV1 { w.usdc.balance(&w.platform) } else { 0 };
        assert_eq!(f + cl + fee_to + platform_fee, disputed_amount(kind));
        assert_eq!(w.laudo.get_evidence(&w.esc, &0).len(), 2);
    }
}

#[test]
fn c02_multi_release_pays_only_the_disputed_milestone() {
    let w = open_world(EscrowKind::MultiMain);
    let env = &w.env;
    env.ledger().set_timestamp(AFTER_VOTING);
    w.laudo.execute(&w.esc, &0);
    let left = w.usdc.balance(&w.esc);
    let m = escrow_multi::Client::new(env, &w.esc).get_escrow().milestones;
    println!(
        "C02 milestone 0 settled by default ({} USDC refunded); milestone 1 untouched, {} USDC still in escrow",
        usd(w.usdc.balance(&w.client)),
        usd(left)
    );
    assert_eq!(left, AMOUNT / 2);
    assert!(m.get(0).unwrap().dispute.resolved);
    assert!(!m.get(1).unwrap().dispute.is_disputed);
}

#[test]
fn c03_one_vote_or_different_votes_are_not_enough() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    env.ledger().set_timestamp(AFTER_EVIDENCE);
    w.laudo.vote(&w.esc, &0, &w.panel[0], &split(env, &w.freelancer, 7_000, &w.client, 3_000), &s(env, ""));
    let one = w.laudo.try_execute(&w.esc, &0);
    w.laudo.vote(&w.esc, &0, &w.panel[1], &split(env, &w.freelancer, 5_000, &w.client, 5_000), &s(env, ""));
    let differ = w.laudo.try_execute(&w.esc, &0);
    println!("C03 one vote -> {:?}; two different verdicts -> {:?}", one.as_ref().err(), differ.as_ref().err());
    assert_eq!(one, Err(Ok(Error::QuorumNotReached)));
    assert_eq!(differ, Err(Ok(Error::QuorumNotReached)));
}

#[test]
fn c04_the_same_verdict_counts_together_with_or_without_zero_shares() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    env.ledger().set_timestamp(AFTER_EVIDENCE);
    let mut only = Map::new(env);
    only.set(w.freelancer.clone(), 10_000u32);
    w.laudo.vote(&w.esc, &0, &w.panel[0], &only, &s(env, ""));
    w.laudo.vote(&w.esc, &0, &w.panel[1], &split(env, &w.freelancer, 10_000, &w.client, 0), &s(env, ""));
    let r = w.laudo.try_execute(&w.esc, &0);
    println!("C04 {{F:100%}} and {{F:100%, C:0%}} reach quorum together -> {}", r.is_ok());
    assert!(r.is_ok());
}

#[test]
fn c05_silent_panel_default_unlocks_funds() {
    for kind in ALL {
        let w = open_world(kind);
        w.env.ledger().set_timestamp(AFTER_VOTING);
        w.env.set_auths(&[]);
        w.laudo.execute(&w.esc, &0);
        let c = w.laudo.get_case(&w.esc, &0);
        println!("C05 {:?}: nobody voted for 7 days -> {:?}, client refunded {} USDC", kind, c.outcome, usd(w.usdc.balance(&w.client)));
        assert_eq!(c.outcome, Outcome::DefaultApplied);
        // 0.3% Trustless Work fee, plus the 1% platform fee in the v1 world.
        assert!(w.usdc.balance(&w.client) >= disputed_amount(kind) * 98 / 100);
    }
}

#[test]
fn c06_windows_are_enforced() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    let v = split(env, &w.freelancer, 5_000, &w.client, 5_000);
    let early_vote = w.laudo.try_vote(&w.esc, &0, &w.panel[0], &v, &s(env, ""));
    let early_default = w.laudo.try_execute(&w.esc, &0);
    env.ledger().set_timestamp(AFTER_EVIDENCE);
    let late_evidence = w.laudo.try_file_evidence(&w.esc, &0, &w.client, &s(env, "x"), &h(env, 9));
    env.ledger().set_timestamp(AFTER_VOTING);
    let late_vote = w.laudo.try_vote(&w.esc, &0, &w.panel[1], &v, &s(env, ""));
    println!(
        "C06 vote during evidence {:?}; default before deadline {:?}; evidence after deadline {:?}; vote after deadline {:?}",
        early_vote.as_ref().err(),
        early_default.as_ref().err(),
        late_evidence.as_ref().err(),
        late_vote.as_ref().err()
    );
    assert_eq!(early_vote, Err(Ok(Error::VotingNotOpen)));
    assert_eq!(early_default, Err(Ok(Error::QuorumNotReached)));
    assert_eq!(late_evidence, Err(Ok(Error::EvidenceWindowClosed)));
    assert_eq!(late_vote, Err(Ok(Error::VotingClosed)));
}

#[test]
fn c07_outsiders_self_dealing_bad_splits_and_double_votes_rejected() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    env.ledger().set_timestamp(AFTER_EVIDENCE);
    let fair = split(env, &w.freelancer, 5_000, &w.client, 5_000);
    let outsider = w.laudo.try_vote(&w.esc, &0, &Address::generate(env), &fair, &s(env, ""));
    let self_deal = w.laudo.try_vote(&w.esc, &0, &w.panel[0], &split(env, &w.panel[0], 10_000, &w.client, 0), &s(env, ""));
    let bad_sum = w.laudo.try_vote(&w.esc, &0, &w.panel[1], &split(env, &w.freelancer, 9_000, &w.client, 500), &s(env, ""));
    w.laudo.vote(&w.esc, &0, &w.panel[2], &fair, &s(env, ""));
    let twice = w.laudo.try_vote(&w.esc, &0, &w.panel[2], &fair, &s(env, ""));
    env.ledger().set_timestamp(T0);
    let stranger_evidence = w.laudo.try_file_evidence(&w.esc, &0, &Address::generate(env), &s(env, "x"), &h(env, 3));
    println!(
        "C07 outsider vote {:?}; pay a panel member {:?}; split not 100% {:?}; vote twice {:?}; outsider evidence {:?}",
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
fn c08_cannot_execute_twice_and_nobody_can_pose_as_laudo() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    env.set_auths(&[]);
    let mut d: Map<Address, i128> = Map::new(env);
    d.set(Address::generate(env), AMOUNT);
    let impostor = escrow::Client::new(env, &w.esc).try_resolve_dispute(&w.laudo.address, &d);
    env.ledger().set_timestamp(AFTER_VOTING);
    w.laudo.execute(&w.esc, &0);
    let again = w.laudo.try_execute(&w.esc, &0);
    println!("C08 outside call naming Laudo as resolver -> rejected {}; second execute {:?}", impostor.is_err(), again.as_ref().err());
    assert!(impostor.is_err());
    assert_eq!(again, Err(Ok(Error::AlreadyExecuted)));
}

#[test]
fn c09_votes_and_evidence_need_their_own_signature() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    env.set_auths(&[]);
    let ev = w.laudo.try_file_evidence(&w.esc, &0, &w.client, &s(env, "x"), &h(env, 4));
    env.ledger().set_timestamp(AFTER_EVIDENCE);
    let v = w.laudo.try_vote(&w.esc, &0, &w.panel[0], &split(env, &w.freelancer, 5_000, &w.client, 5_000), &s(env, ""));
    println!("C09 evidence without the party's signature -> rejected {}; vote without the member's -> rejected {}", ev.is_err(), v.is_err());
    assert!(ev.is_err() && v.is_err());
}

// ================= D. settle first, with sealed offers =================

fn seal_and_reveal(w: &W, give: u32, take: u32, round: u32) -> Outcome {
    let env = &w.env;
    let (cs, ps) = (h(env, 10 + round as u8), h(env, 50 + round as u8));
    w.laudo.seal_offer(&w.esc, &0, &w.client, &w.laudo.offer_seal(&round, &give, &cs));
    w.laudo.seal_offer(&w.esc, &0, &w.freelancer, &w.laudo.offer_seal(&round, &take, &ps));
    w.laudo.reveal_offer(&w.esc, &0, &w.client, &give, &cs);
    w.laudo.reveal_offer(&w.esc, &0, &w.freelancer, &take, &ps)
}

#[test]
fn d01_overlapping_sealed_offers_settle_at_the_midpoint_on_every_build() {
    for kind in ALL {
        let w = open_world(kind);
        // Client will give the provider up to 70%; provider will take 60%.
        let out = seal_and_reveal(&w, 7_000, 6_000, 0);
        let c = w.laudo.get_case(&w.esc, &0);
        let (f, cl) = (w.usdc.balance(&w.freelancer), w.usdc.balance(&w.client));
        println!("D01 {:?}: offers 70% / 60% -> {:?} at 65%: freelancer {} USDC, client {} USDC, no panel", kind, out, usd(f), usd(cl));
        assert_eq!(out, Outcome::Settled);
        assert_eq!(c.outcome, Outcome::Settled);
        assert_eq!(c.paid.get(w.freelancer.clone()).unwrap(), disputed_amount(kind) * 65 / 100);
    }
}

#[test]
fn d02_no_overlap_starts_a_new_round_and_settling_closes_the_case() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    let first = seal_and_reveal(&w, 4_000, 8_000, 0);
    let o = w.laudo.get_offers(&w.esc, &0);
    let second = seal_and_reveal(&w, 6_000, 6_000, 1);
    env.ledger().set_timestamp(AFTER_EVIDENCE);
    let v = w.laudo.try_vote(&w.esc, &0, &w.panel[0], &split(env, &w.freelancer, 5_000, &w.client, 5_000), &s(env, ""));
    let ex = w.laudo.try_execute(&w.esc, &0);
    println!(
        "D02 offers 40% / 80% -> {:?}, now round {}; round 1 offers 60% / 60% -> {:?}; vote afterwards {:?}; execute afterwards {:?}",
        first,
        o.round,
        second,
        v.as_ref().err(),
        ex.as_ref().err()
    );
    assert_eq!(first, Outcome::Open);
    assert_eq!(o.round, 1);
    assert_eq!(second, Outcome::Settled);
    assert_eq!(v, Err(Ok(Error::VotingClosed)));
    assert_eq!(ex, Err(Ok(Error::AlreadyExecuted)));
}

#[test]
fn d03_seals_are_binding_and_only_for_the_two_sides() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    let salt = h(env, 7);
    let outsider = w.laudo.try_seal_offer(&w.esc, &0, &w.panel[0], &h(env, 1));
    w.laudo.seal_offer(&w.esc, &0, &w.client, &w.laudo.offer_seal(&0, &7_000, &salt));
    let early = w.laudo.try_reveal_offer(&w.esc, &0, &w.client, &7_000, &salt);
    let reseal = w.laudo.try_seal_offer(&w.esc, &0, &w.client, &h(env, 2));
    w.laudo.seal_offer(&w.esc, &0, &w.freelancer, &w.laudo.offer_seal(&0, &6_000, &h(env, 8)));
    let changed_mind = w.laudo.try_reveal_offer(&w.esc, &0, &w.client, &5_000, &salt);
    let wrong_salt = w.laudo.try_reveal_offer(&w.esc, &0, &w.client, &7_000, &h(env, 9));
    env.set_auths(&[]);
    let unsigned = w.laudo.try_reveal_offer(&w.esc, &0, &w.client, &7_000, &salt);
    println!(
        "D03 outsider seals {:?}; reveal before both sealed {:?}; reseal {:?}; reveal a different number {:?}; wrong salt {:?}; reveal without signature rejected {}",
        outsider.as_ref().err(),
        early.as_ref().err(),
        reseal.as_ref().err(),
        changed_mind.as_ref().err(),
        wrong_salt.as_ref().err(),
        unsigned.is_err()
    );
    // Refused before anything else: an outsider never signed the terms.
    assert_eq!(outsider, Err(Ok(Error::NotParty)));
    assert_eq!(early, Err(Ok(Error::OffersNotSealed)));
    assert_eq!(reseal, Err(Ok(Error::OfferAlreadySealed)));
    assert_eq!(changed_mind, Err(Ok(Error::OfferDoesNotMatchSeal)));
    assert_eq!(wrong_salt, Err(Ok(Error::OfferDoesNotMatchSeal)));
    assert!(unsigned.is_err());
}

// ================= E. hardening =================

#[test]
fn e01_long_text_and_evidence_flooding_are_refused() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    let long = String::from_str(env, &"x".repeat(201));
    let too_long = w.laudo.try_file_evidence(&w.esc, &0, &w.client, &long, &h(env, 1));
    for i in 0..5u8 {
        w.laudo.file_evidence(&w.esc, &0, &w.client, &s(env, "ipfs://c"), &h(env, i));
    }
    let sixth = w.laudo.try_file_evidence(&w.esc, &0, &w.client, &s(env, "ipfs://c"), &h(env, 6));
    let other_side = w.laudo.try_file_evidence(&w.esc, &0, &w.freelancer, &s(env, "ipfs://f"), &h(env, 7));
    env.ledger().set_timestamp(AFTER_EVIDENCE);
    let long_reason = w.laudo.try_vote(&w.esc, &0, &w.panel[0], &split(env, &w.freelancer, 5_000, &w.client, 5_000), &long);
    println!(
        "E01 201-byte URI {:?}; 6th file from one party {:?}; other party can still file {}; 201-byte reason {:?}",
        too_long.as_ref().err(),
        sixth.as_ref().err(),
        other_side.is_ok(),
        long_reason.as_ref().err()
    );
    assert_eq!(too_long, Err(Ok(Error::TextTooLong)));
    assert_eq!(sixth, Err(Ok(Error::TooMuchEvidence)));
    assert!(other_side.is_ok());
    assert_eq!(long_reason, Err(Ok(Error::TextTooLong)));
}

#[test]
fn e02_develop_builds_always_pay_the_fee_to_the_pinned_account() {
    let w = open_world(EscrowKind::SingleDevelop);
    w.env.ledger().set_timestamp(AFTER_VOTING);
    w.laudo.execute(&w.esc, &0);
    let fee = w.usdc.balance(&w.tw_dev_fee);
    println!("E02 develop build: Trustless Work's {} USDC fee went to the account pinned at deploy ({})", usd(fee), w.laudo.tw_fee() == w.tw_dev_fee);
    assert_eq!(fee, AMOUNT * 3 / 1000);
}

// ================= F. payouts that cannot be blocked =================

#[test]
fn f01_a_recipient_without_a_trustline_cannot_block_the_award() {
    for kind in ALL {
        let w = world(kind);
        let env = &w.env;
        // The receiver is a classic account that never opened (or removed) its USDC trustline.
        let receiver = new_account(env, 7);
        init_with(&w, vec![env, w.laudo.address.clone()], receiver.clone());
        let mut t = terms(&w);
        t.default_split = split(env, &w.client, 4_000, &receiver, 6_000);
        w.laudo.register(&w.esc, &t);
        fund_and_dispute(&w);
        w.laudo.open_case(&w.esc, &0);
        env.ledger().set_timestamp(AFTER_VOTING);
        env.set_auths(&[]);
        let r = w.laudo.try_execute(&w.esc, &0);
        let c = w.laudo.get_case(&w.esc, &0);
        let held = c.held.get(receiver.clone()).unwrap_or(0);
        let early = w.laudo.try_claim(&w.esc, &0, &receiver);
        w.usdc_admin.mock_all_auths().trust(&receiver);
        let claimed = w.laudo.claim(&w.esc, &0, &receiver);
        let again = w.laudo.try_claim(&w.esc, &0, &receiver);
        println!(
            "F01 {:?}: receiver has no trustline -> award paid anyway ({}), client got {} USDC, Laudo holds {} USDC; claim before trustline {:?}; after -> {} USDC; twice {:?}",
            kind,
            r.is_ok(),
            usd(w.usdc.balance(&w.client)),
            usd(held),
            early.as_ref().err(),
            usd(claimed),
            again.as_ref().err()
        );
        assert!(r.is_ok());
        assert!(held > 0 && w.usdc.balance(&w.client) > 0);
        assert_eq!(early, Err(Ok(Error::CannotReceiveYet)));
        assert_eq!(claimed, held);
        assert_eq!(w.usdc.balance(&receiver), held);
        assert_eq!(again, Err(Ok(Error::NothingHeld)));
        assert_eq!(w.usdc.balance(&w.laudo.address), 0);
    }
}

#[test]
fn f02_every_split_pays_exactly_the_disputed_amount() {
    // Deterministic pseudo-random splits and amounts.
    let mut x: u64 = 0x9E3779B97F4A7C15;
    let mut next = || {
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        x
    };
    let mut cases = 0;
    for _ in 0..60 {
        let w = world(EscrowKind::SingleMain);
        let env = &w.env;
        init(&w, vec![env, w.laudo.address.clone()]);
        let a = (next() % 10_001) as u32;
        let mut t = terms(&w);
        t.default_split = split(env, &w.client, a, &w.freelancer, 10_000 - a);
        w.laudo.register(&w.esc, &t);
        let amount = 1 + (next() % 5_000_000_000) as i128;
        w.usdc_admin.mint(&w.client, &amount);
        let c = escrow::Client::new(env, &w.esc);
        c.fund_escrow(&w.client, &c.get_escrow(), &amount);
        c.dispute_escrow(&w.client, &s(env, "x"));
        w.laudo.open_case(&w.esc, &0);
        env.ledger().set_timestamp(AFTER_VOTING);
        let paid = w.laudo.execute(&w.esc, &0);
        let total: i128 = paid.values().iter().sum();
        assert_eq!(total, amount, "split {} bps of {} units", a, amount);
        assert_eq!(w.usdc.balance(&w.esc), 0);
        let fee = w.usdc.balance(&Address::from_str(env, TW_MAIN_FEE));
        assert_eq!(w.usdc.balance(&w.client) + w.usdc.balance(&w.freelancer) + fee, amount);
        cases += 1;
    }
    println!("F02 {} random splits and amounts: every payout summed to exactly the escrow balance, nothing left behind", cases);
}

// ================= G. one Laudo, many escrows =================

#[test]
fn g01_one_laudo_serves_many_escrows_of_different_builds() {
    let w = open_world(EscrowKind::SingleMain);
    let env = &w.env;
    let zero = BytesN::from_array(env, &[0u8; 32]);
    let w2 = W { esc: env.register(escrow_multi::WASM, (&w.admin, &zero)), kind: EscrowKind::MultiMain, ..share(&w) };
    init(&w2, vec![env, w.laudo.address.clone()]);
    w.laudo.register(&w2.esc, &terms(&w2));
    fund_and_dispute(&w2);
    w.laudo.open_case(&w2.esc, &0);
    env.ledger().set_timestamp(AFTER_VOTING);
    w.laudo.execute(&w2.esc, &0);
    let first = w.laudo.get_case(&w.esc, &0).outcome;
    println!("G01 a multi-release escrow settled by the same Laudo; the single-release case is still {:?}", first);
    assert_eq!(first, Outcome::Open);
    assert_eq!(w.laudo.get_case(&w2.esc, &0).outcome, Outcome::DefaultApplied);
}

fn share<'a>(w: &W<'a>) -> W<'a> {
    let env = &w.env;
    W {
        env: env.clone(),
        usdc: token::Client::new(env, &w.usdc.address),
        usdc_admin: token::StellarAssetClient::new(env, &w.usdc.address),
        laudo: LaudoClient::new(env, &w.laudo.address),
        tw_dev_fee: w.tw_dev_fee.clone(),
        esc: w.esc.clone(),
        kind: w.kind,
        admin: w.admin.clone(),
        platform: w.platform.clone(),
        client: Address::generate(env),
        freelancer: Address::generate(env),
        panel: w.panel.clone(),
    }
}

#[test]
fn b08_receiver_swapped_after_terms_gets_nothing_and_cannot_offer() {
    for kind in [EscrowKind::SingleMain, EscrowKind::SingleV1] {
        let w = world(kind);
        let env = &w.env;
        init(&w, vec![env, w.laudo.address.clone()]);
        w.laudo.register(&w.esc, &terms(&w));
        // Before funding, the platform points the escrow at an address that never signed.
        let x = Address::generate(env);
        if kind == EscrowKind::SingleV1 {
            let c = escrow_v1::Client::new(env, &w.esc);
            let mut p = c.get_escrow();
            p.roles.receiver = x.clone();
            p.roles.service_provider = x.clone();
            c.update_escrow(&w.platform, &p);
        } else {
            let c = escrow::Client::new(env, &w.esc);
            let mut p = c.get_escrow();
            p.roles.receiver = x.clone();
            p.roles.service_providers = vec![env, x.clone()];
            c.update_escrow(&w.admin, &p);
        }
        fund_and_dispute(&w);
        w.laudo.open_case(&w.esc, &0);
        let salt = BytesN::from_array(env, &[7; 32]);
        let seal = w.laudo.offer_seal(&0, &10_000, &salt);
        let r = w.laudo.try_seal_offer(&w.esc, &0, &x, &seal);
        env.ledger().set_timestamp(AFTER_VOTING);
        w.laudo.execute(&w.esc, &0);
        println!("B08 {:?}: unsigned receiver tries to offer -> {:?}; after default it holds {}", kind, r.as_ref().err(), w.usdc.balance(&x));
        assert_eq!(r, Err(Ok(Error::NotParty)));
        assert_eq!(w.usdc.balance(&x), 0);
    }
}
