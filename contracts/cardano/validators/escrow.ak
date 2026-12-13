use aiken/cbor
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash, blake2b_256}
use aiken/interval
use aiken/primitive/bytearray
use cardano/address.{Address, Credential, Script, VerificationKey}
use cardano/assets.{AssetName, PolicyId, Value}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, find_input,
  placeholder,
}
use proven/registry_datum.{RegistryDatum, registry_token}

/// 10 tADA.
const min_contribution: Int = 10_000_000

/// A refund pays every backer in one transaction. 40 uses about half of the
/// transaction's memory and step limits.
const max_backers: Int = 40

/// Each campaign is one escrow UTxO that holds its campaign token.
pub type EscrowDatum {
  campaign_id: ByteArray,
  club_pkh: VerificationKeyHash,
  advisor_pkh: VerificationKeyHash,
  relayer_pkh: VerificationKeyHash,
  /// Lovelace. Contributions stop once it is reached.
  goal: Int,
  /// Contributions close at this time (POSIX ms) if the goal is not reached first.
  funding_deadline: Int,
  /// Percent per milestone, sums to 100.
  tranches: List<Int>,
  /// One deadline per milestone (POSIX ms).
  deadlines: List<Int>,
  /// Lovelace the club locked at creation.
  deposit: Int,
  /// Next milestone to release, 0-based.
  current_tranche: Int,
  /// Refund address and lovelace given per backer.
  backers: List<(Address, Int)>,
}

pub type EscrowRedeemer {
  /// Backer signs.
  Contribute { backer: Address, amount: Int }
  /// Vote passed: pay the club. Relayer and advisor sign.
  ReleaseTranche { midnight_ref: ByteArray }
  /// Vote failed (relayer signs) or deadline missed (anyone): pay every backer
  /// back and close.
  Refund { midnight_ref: ByteArray }
}

pub type MintAction {
  /// Mints the campaign token. Spending `seed` makes it unique.
  CreateCampaign { seed: OutputReference }
  /// Burns the token when the escrow closes.
  BurnToken
}

/// Escrow input being spent.
type Escrow {
  address: Address,
  policy: PolicyId,
  token: AssetName,
  lovelace: Int,
}

/// `registry_policy` is the advisor registry (validators/registry.ak). A new
/// campaign must name an advisor and the relayer from it.
validator escrow(registry_policy: PolicyId) {
  mint(redeemer: MintAction, policy_id: PolicyId, self: Transaction) {
    when redeemer is {
      CreateCampaign { seed } ->
        validate_create(seed, policy_id, registry_policy, self)
      BurnToken ->
        list.all(
          dict.values(assets.tokens(self.mint, policy_id)),
          fn(quantity) { quantity < 0 },
        )
    }
  }

  spend(
    datum_opt: Option<EscrowDatum>,
    redeemer: EscrowRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(datum) = datum_opt
    expect Some(own_input) = find_input(self.inputs, own_ref)
    let own_address = own_input.output.address
    expect Script(own_hash) = own_address.payment_credential
    // Only a UTxO with a campaign token is a campaign.
    expect [Pair(token, quantity)] = dict.to_pairs(
      assets.tokens(own_input.output.value, own_hash),
    )
    let own = Escrow {
      address: own_address,
      policy: own_hash,
      token,
      lovelace: assets.lovelace_of(own_input.output.value),
    }

    let action_is_valid = when redeemer is {
      Contribute { backer, amount } ->
        validate_contribute(datum, backer, amount, own, self)
      ReleaseTranche { midnight_ref } ->
        validate_release(datum, midnight_ref, own, self)
      Refund { .. } -> validate_refund(datum, own, self)
    }

    and {
      (quantity == 1)?,
      // One escrow input per tx.
      single_script_input(self.inputs, own_address.payment_credential)?,
      action_is_valid,
    }
  }

  else(_) {
    fail
  }
}

fn validate_create(
  seed: OutputReference,
  policy_id: PolicyId,
  registry_policy: PolicyId,
  tx: Transaction,
) -> Bool {
  let token = token_name(seed)
  // The registry is read, not spent.
  expect [registry_input] = list.filter(
    tx.reference_inputs,
    fn(input) {
      assets.quantity_of(input.output.value, registry_policy, registry_token) == 1
    },
  )
  expect InlineDatum(raw_registry) = registry_input.output.datum
  expect registry: RegistryDatum = raw_registry
  expect [Pair(minted_name, minted_quantity)] = dict.to_pairs(
    assets.tokens(tx.mint, policy_id),
  )
  expect [output] = list.filter(
    tx.outputs,
    fn(output) { assets.quantity_of(output.value, policy_id, token) > 0 },
  )
  expect InlineDatum(raw_datum) = output.datum
  expect datum: EscrowDatum = raw_datum

  and {
    (minted_name == token)?,
    (minted_quantity == 1)?,
    list.any(tx.inputs, fn(input) { input.output_reference == seed })?,
    (output.address.payment_credential == Script(policy_id))?,
    (assets.lovelace_of(output.value) == datum.deposit)?,
    (assets.without_lovelace(output.value) == assets.from_asset(
      policy_id,
      token,
      1,
    ))?,
    is_fresh(datum)?,
    signed_by(tx, datum.club_pkh)?,
    signed_by(tx, datum.advisor_pkh)?,
    interval.is_entirely_before(tx.validity_range, datum.funding_deadline)?,
    (registry_input.output.address.payment_credential == Script(registry_policy))?,
    list.has(registry.advisors, datum.advisor_pkh)?,
    (datum.relayer_pkh == registry.relayer)?,
  }
}

fn validate_contribute(
  datum: EscrowDatum,
  backer: Address,
  amount: Int,
  own: Escrow,
  tx: Transaction,
) -> Bool {
  let signed_by_backer = when backer.payment_credential is {
    VerificationKey(pkh) -> signed_by(tx, pkh)
    Script(_) -> False
  }
  let left = datum.goal - total_raised(datum.backers)
  let (output, next_datum) = continuing_output(tx.outputs, own)
  let expected_datum = EscrowDatum {
    ..datum,
    backers: add_backer(datum.backers, backer, amount),
  }

  and {
    (amount > 0)?,
    // Never past the goal. The last backer may give less than the minimum to fill it.
    (amount <= left)?,
    or {
      amount >= min_contribution,
      amount == left,
    }?,
    // A new backer needs a free place. A repeat backer is merged.
    (list.length(expected_datum.backers) <= max_backers)?,
    signed_by_backer?,
    interval.is_entirely_before(tx.validity_range, datum.funding_deadline)?,
    (assets.lovelace_of(output.value) >= own.lovelace + amount)?,
    (next_datum == expected_datum)?,
    nothing_minted(tx, own.policy)?,
  }
}

fn validate_release(
  datum: EscrowDatum,
  midnight_ref: ByteArray,
  own: Escrow,
  tx: Transaction,
) -> Bool {
  expect Some(percent) = list.at(datum.tranches, datum.current_tranche)
  let raised = total_raised(datum.backers)
  let is_final = datum.current_tranche + 1 == list.length(datum.tranches)
  let payout = if is_final {
    own.lovelace
  } else {
    raised * percent / 100
  }

  let rest_is_handled = if is_final {
    (minted(tx, own) == -1)?
  } else {
    let (output, next_datum) = continuing_output(tx.outputs, own)
    let expected_datum = EscrowDatum {
      ..datum,
      current_tranche: datum.current_tranche + 1,
    }
    and {
      (assets.lovelace_of(output.value) >= own.lovelace - payout)?,
      (next_datum == expected_datum)?,
      nothing_minted(tx, own.policy)?,
    }
  }

  // Funding is closed once the goal is reached or the deadline has passed.
  let funding_closed = or {
    raised >= datum.goal,
    interval.is_entirely_after(tx.validity_range, datum.funding_deadline),
  }

  and {
    (midnight_ref != "")?,
    (raised > 0)?,
    funding_closed?,
    signed_by(tx, datum.relayer_pkh)?,
    signed_by(tx, datum.advisor_pkh)?,
    (lovelace_paid_to_pkh(tx.outputs, datum.club_pkh) >= payout)?,
    rest_is_handled,
  }
}

fn validate_refund(datum: EscrowDatum, own: Escrow, tx: Transaction) -> Bool {
  let token_burned = (minted(tx, own) == -1)?
  let raised = total_raised(datum.backers)

  if raised == 0 {
    // No backers: the club closes the escrow and takes the rest.
    and {
      token_burned,
      signed_by(tx, datum.club_pkh)?,
    }
  } else {
    // The relayer carries a failed vote on its own. The money can only go back
    // to the backers.
    let vote_failed = signed_by(tx, datum.relayer_pkh)
    let milestone_missed = when
      list.at(datum.deadlines, datum.current_tranche)
    is {
      Some(deadline) -> interval.is_entirely_after(tx.validity_range, deadline)
      None -> False
    }
    // Paying more than their part is allowed, so tiny refunds can be topped up
    // to the ledger's minimum output.
    let every_backer_paid = list.all(
      datum.backers,
      fn(backer) {
        let (address, amount) = backer
        lovelace_paid_to_address(tx.outputs, address) >= amount * own.lovelace / raised
      },
    )

    and {
      token_burned,
      or {
        vote_failed,
        milestone_missed,
      }?,
      every_backer_paid?,
    }
  }
}

/// blake2b_256 of the seed's CBOR.
pub fn token_name(seed: OutputReference) -> AssetName {
  blake2b_256(cbor.serialise(seed))
}

fn is_fresh(datum: EscrowDatum) -> Bool {
  and {
    datum.current_tranche == 0,
    datum.backers == [],
    datum.deposit > 0,
    datum.goal >= min_contribution,
    datum.tranches != [],
    list.all(datum.tranches, fn(percent) { percent > 0 }),
    sum(datum.tranches) == 100,
    list.length(datum.deadlines) == list.length(datum.tranches),
    // Funding closes before the first milestone deadline.
    increasing([datum.funding_deadline, ..datum.deadlines]),
  }
}

/// Exactly one output back to the escrow, with its token and datum.
fn continuing_output(
  outputs: List<Output>,
  own: Escrow,
) -> (Output, EscrowDatum) {
  expect [output] = list.filter(
    outputs,
    fn(output) {
      output.address.payment_credential == own.address.payment_credential
    },
  )
  expect output.address == own.address
  expect
    assets.without_lovelace(output.value) == assets.from_asset(
      own.policy,
      own.token,
      1,
    )
  expect InlineDatum(raw_datum) = output.datum
  expect next_datum: EscrowDatum = raw_datum
  (output, next_datum)
}

/// Merge into the backer's entry or append.
fn add_backer(
  backers: List<(Address, Int)>,
  backer: Address,
  amount: Int,
) -> List<(Address, Int)> {
  when backers is {
    [] -> [(backer, amount)]
    [(address, total), ..rest] ->
      if address == backer {
        [(address, total + amount), ..rest]
      } else {
        [(address, total), ..add_backer(rest, backer, amount)]
      }
  }
}

fn total_raised(backers: List<(Address, Int)>) -> Int {
  list.foldl(
    backers,
    0,
    fn(backer, total) {
      let (_, amount) = backer
      total + amount
    },
  )
}

fn minted(tx: Transaction, own: Escrow) -> Int {
  assets.quantity_of(tx.mint, own.policy, own.token)
}

fn nothing_minted(tx: Transaction, policy: PolicyId) -> Bool {
  dict.is_empty(assets.tokens(tx.mint, policy))
}

fn sum(xs: List<Int>) -> Int {
  list.foldl(xs, 0, fn(x, total) { total + x })
}

fn increasing(xs: List<Int>) -> Bool {
  when xs is {
    [a, b, ..rest] -> a < b && increasing([b, ..rest])
    _ -> True
  }
}

fn single_script_input(inputs: List<Input>, own_credential: Credential) -> Bool {
  list.count(
    inputs,
    fn(input) { input.output.address.payment_credential == own_credential },
  ) == 1
}

fn signed_by(tx: Transaction, pkh: VerificationKeyHash) -> Bool {
  list.has(tx.extra_signatories, pkh)
}

fn lovelace_paid_to_pkh(outputs: List<Output>, pkh: VerificationKeyHash) -> Int {
  list.foldl(
    outputs,
    0,
    fn(output, total) {
      if output.address.payment_credential == VerificationKey(pkh) {
        total + assets.lovelace_of(output.value)
      } else {
        total
      }
    },
  )
}

fn lovelace_paid_to_address(outputs: List<Output>, address: Address) -> Int {
  list.foldl(
    outputs,
    0,
    fn(output, total) {
      if output.address == address {
        total + assets.lovelace_of(output.value)
      } else {
        total
      }
    },
  )
}

// Tests

const club_pkh: VerificationKeyHash =
  #"11111111111111111111111111111111111111111111111111111111"

const advisor_pkh: VerificationKeyHash =
  #"22222222222222222222222222222222222222222222222222222222"

const relayer_pkh: VerificationKeyHash =
  #"33333333333333333333333333333333333333333333333333333333"

const backer_a_pkh: VerificationKeyHash =
  #"44444444444444444444444444444444444444444444444444444444"

const backer_b_pkh: VerificationKeyHash =
  #"55555555555555555555555555555555555555555555555555555555"

const script_hash: ByteArray =
  #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

const registry_policy: ByteArray =
  #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"

const other_advisor_pkh: VerificationKeyHash =
  #"66666666666666666666666666666666666666666666666666666666"

/// Lists the test advisor and relayer.
fn test_registry() -> RegistryDatum {
  RegistryDatum {
    admins: [#"a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1"],
    threshold: 1,
    relayer: relayer_pkh,
    advisors: [other_advisor_pkh, advisor_pkh],
  }
}

fn registry_reference(policy: PolicyId, registry: RegistryDatum) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"7777777777777777777777777777777777777777777777777777777777777777",
      output_index: 0,
    },
    output: Output {
      address: address.from_script(policy),
      value: assets.from_lovelace(2_000_000)
        |> assets.add(policy, registry_token, 1),
      datum: InlineDatum(registry),
      reference_script: None,
    },
  }
}

/// Creation deposit.
const deposit: Int = 2_000_000

const funding_deadline: Int = 1_500_000

/// Ranges inside and after the funding period.
fn while_funding() -> interval.Interval {
  interval.before(funding_deadline - 1)
}

fn after_funding() -> interval.Interval {
  interval.after(funding_deadline + 1)
}

fn seed() -> OutputReference {
  OutputReference {
    transaction_id: #"9999999999999999999999999999999999999999999999999999999999999999",
    output_index: 1,
  }
}

fn token() -> AssetName {
  token_name(seed())
}

fn script_address() -> Address {
  address.from_script(script_hash)
}

fn wallet(pkh: VerificationKeyHash) -> Address {
  address.from_verification_key(pkh)
}

fn ref(index: Int) -> OutputReference {
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: index,
  }
}

/// Goal 100 tADA, milestones 30 / 40 / 30.
fn campaign(current_tranche: Int, backers: List<(Address, Int)>) -> EscrowDatum {
  EscrowDatum {
    campaign_id: "compsoc-hackathon-2027",
    club_pkh,
    advisor_pkh,
    relayer_pkh,
    goal: 100_000_000,
    funding_deadline,
    tranches: [30, 40, 30],
    deadlines: [2_000_000, 3_000_000, 4_000_000],
    deposit,
    current_tranche,
    backers,
  }
}

/// A gave 60 tADA and B 40.
fn fully_backed() -> List<(Address, Int)> {
  [(wallet(backer_a_pkh), 60_000_000), (wallet(backer_b_pkh), 40_000_000)]
}

fn escrow_value(lovelace: Int) -> Value {
  assets.from_lovelace(lovelace) |> assets.add(script_hash, token(), 1)
}

fn script_input(index: Int, datum: EscrowDatum, lovelace: Int) -> Input {
  Input { output_reference: ref(index), output: script_output(datum, lovelace) }
}

fn script_output(datum: EscrowDatum, lovelace: Int) -> Output {
  Output {
    address: script_address(),
    value: escrow_value(lovelace),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn pay(to: Address, lovelace: Int) -> Output {
  Output {
    address: to,
    value: assets.from_lovelace(lovelace),
    datum: NoDatum,
    reference_script: None,
  }
}

fn burn() -> Value {
  assets.from_asset(script_hash, token(), -1)
}

/// Runs the spend handler on ref(0).
fn run(
  datum: EscrowDatum,
  redeemer: EscrowRedeemer,
  inputs: List<Input>,
  outputs: List<Output>,
  signers: List<VerificationKeyHash>,
  validity_range: interval.Interval,
  mint: Value,
) -> Bool {
  let tx = Transaction {
    ..placeholder,
    inputs,
    outputs,
    mint,
    extra_signatories: signers,
    validity_range,
  }
  escrow.spend(registry_policy, Some(datum), redeemer, ref(0), tx)
}

// Create

/// The club spends `seed()` and locks the deposit with the new token.
fn create_case(
  inputs: List<Input>,
  output: Output,
  mint: Value,
  signers: List<VerificationKeyHash>,
) -> Bool {
  create_with_registry(
    inputs,
    output,
    mint,
    signers,
    [registry_reference(registry_policy, test_registry())],
  )
}

fn create_with_registry(
  inputs: List<Input>,
  output: Output,
  mint: Value,
  signers: List<VerificationKeyHash>,
  reference_inputs: List<Input>,
) -> Bool {
  let tx = Transaction {
    ..placeholder,
    inputs,
    reference_inputs,
    outputs: [output],
    mint,
    extra_signatories: signers,
    validity_range: while_funding(),
  }
  escrow.mint(registry_policy, CreateCampaign { seed: seed() }, script_hash, tx)
}

fn seed_input() -> List<Input> {
  [
    Input {
      output_reference: seed(),
      output: pay(wallet(club_pkh), 50_000_000),
    },
  ]
}

fn new_token() -> Value {
  assets.from_asset(script_hash, token(), 1)
}

test create_succeeds() {
  let datum = campaign(0, [])
  create_case(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_without_spending_the_seed() fail {
  let datum = campaign(0, [])
  create_case(
    [
      Input {
        output_reference: ref(7),
        output: pay(wallet(club_pkh), 50_000_000),
      },
    ],
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_without_advisor_signature() fail {
  let datum = campaign(0, [])
  create_case(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh],
  )
}

test create_fails_without_club_signature() fail {
  let datum = campaign(0, [])
  create_case(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [advisor_pkh],
  )
}

test create_fails_with_backers_already_listed() fail {
  let datum = campaign(0, [(wallet(backer_a_pkh), 50_000_000)])
  create_case(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_when_tranches_miss_100() fail {
  let datum = EscrowDatum { ..campaign(0, []), tranches: [30, 40, 20] }
  create_case(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_when_deadlines_go_backwards() fail {
  let datum = EscrowDatum {
    ..campaign(0, []),
    deadlines: [2_000_000, 4_000_000, 3_000_000],
  }
  create_case(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_when_funding_ends_after_first_milestone() fail {
  let datum = EscrowDatum { ..campaign(0, []), funding_deadline: 2_500_000 }
  create_case(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_when_locked_value_is_not_the_deposit() fail {
  let datum = campaign(0, [])
  create_case(
    seed_input(),
    script_output(datum, deposit + 50_000_000),
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_when_token_goes_to_a_wallet() fail {
  let datum = campaign(0, [])
  create_case(
    seed_input(),
    Output {
      address: wallet(club_pkh),
      value: escrow_value(deposit),
      datum: InlineDatum(datum),
      reference_script: None,
    },
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_when_two_tokens_are_minted() fail {
  let datum = campaign(0, [])
  create_case(
    seed_input(),
    Output {
      ..script_output(datum, deposit),
      value: assets.from_lovelace(deposit)
        |> assets.add(script_hash, token(), 2),
    },
    assets.from_asset(script_hash, token(), 2),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_when_the_advisor_is_not_registered() fail {
  let datum = campaign(0, [])
  create_with_registry(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
    [
      registry_reference(
        registry_policy,
        RegistryDatum { ..test_registry(), advisors: [other_advisor_pkh] },
      ),
    ],
  )
}

test create_fails_when_the_relayer_is_not_the_registry_relayer() fail {
  let datum = EscrowDatum { ..campaign(0, []), relayer_pkh: backer_a_pkh }
  create_case(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
  )
}

test create_fails_without_the_registry() fail {
  let datum = campaign(0, [])
  create_with_registry(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
    [],
  )
}

test create_fails_with_a_registry_from_another_policy() fail {
  let datum = campaign(0, [])
  create_with_registry(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
    [
      registry_reference(
        #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
        test_registry(),
      ),
    ],
  )
}

test create_fails_when_the_registry_token_is_not_at_the_registry() fail {
  let datum = campaign(0, [])
  let elsewhere = registry_reference(registry_policy, test_registry())
  create_with_registry(
    seed_input(),
    script_output(datum, deposit),
    new_token(),
    [club_pkh, advisor_pkh],
    [
      Input {
        ..elsewhere,
        output: Output { ..elsewhere.output, address: wallet(club_pkh) },
      },
    ],
  )
}

test burn_succeeds() {
  let tx = Transaction { ..placeholder, mint: burn() }
  escrow.mint(registry_policy, BurnToken, script_hash, tx)
}

test burn_fails_when_it_mints() fail {
  let tx = Transaction { ..placeholder, mint: new_token() }
  escrow.mint(registry_policy, BurnToken, script_hash, tx)
}

// Contribute

/// A gave 20 tADA. B adds `amount`.
fn contribute_case(
  amount: Int,
  next_datum: EscrowDatum,
  output_lovelace: Int,
  signers: List<VerificationKeyHash>,
  validity_range: interval.Interval,
) -> Bool {
  let datum = campaign(0, [(wallet(backer_a_pkh), 20_000_000)])
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount },
    [script_input(0, datum, deposit + 20_000_000)],
    [script_output(next_datum, output_lovelace)],
    signers,
    validity_range,
    assets.zero,
  )
}

fn after_b_adds_15() -> EscrowDatum {
  campaign(
    0,
    [(wallet(backer_a_pkh), 20_000_000), (wallet(backer_b_pkh), 15_000_000)],
  )
}

test contribute_succeeds() {
  contribute_case(
    15_000_000,
    after_b_adds_15(),
    deposit + 35_000_000,
    [backer_b_pkh],
    while_funding(),
  )
}

test first_contribution_succeeds() {
  let datum = campaign(0, [])
  run(
    datum,
    Contribute { backer: wallet(backer_a_pkh), amount: 10_000_000 },
    [script_input(0, datum, deposit)],
    [
      script_output(
        campaign(0, [(wallet(backer_a_pkh), 10_000_000)]),
        deposit + 10_000_000,
      ),
    ],
    [backer_a_pkh],
    while_funding(),
    assets.zero,
  )
}

test repeat_backer_is_merged() {
  let datum = campaign(0, [(wallet(backer_a_pkh), 20_000_000)])
  run(
    datum,
    Contribute { backer: wallet(backer_a_pkh), amount: 15_000_000 },
    [script_input(0, datum, deposit + 20_000_000)],
    [
      script_output(
        campaign(0, [(wallet(backer_a_pkh), 35_000_000)]),
        deposit + 35_000_000,
      ),
    ],
    [backer_a_pkh],
    while_funding(),
    assets.zero,
  )
}

/// `count` backers of 2 tADA each.
fn many_backers(count: Int) -> List<(Address, Int)> {
  list.map(
    list.range(1, count),
    fn(i) { (wallet(bytearray.from_int_big_endian(i, 28)), 2_000_000) },
  )
}

test fortieth_backer_succeeds() {
  let datum = campaign(0, many_backers(max_backers - 1))
  let raised = 2_000_000 * ( max_backers - 1 )
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount: 10_000_000 },
    [script_input(0, datum, deposit + raised)],
    [
      script_output(
        campaign(
          0,
          list.concat(
            many_backers(max_backers - 1),
            [(wallet(backer_b_pkh), 10_000_000)],
          ),
        ),
        deposit + raised + 10_000_000,
      ),
    ],
    [backer_b_pkh],
    while_funding(),
    assets.zero,
  )
}

test contribute_fails_when_backer_list_is_full() fail {
  let datum = campaign(0, many_backers(max_backers))
  let raised = 2_000_000 * max_backers
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount: 10_000_000 },
    [script_input(0, datum, deposit + raised)],
    [
      script_output(
        campaign(
          0,
          list.concat(
            many_backers(max_backers),
            [(wallet(backer_b_pkh), 10_000_000)],
          ),
        ),
        deposit + raised + 10_000_000,
      ),
    ],
    [backer_b_pkh],
    while_funding(),
    assets.zero,
  )
}

test repeat_backer_may_add_when_backer_list_is_full() {
  let datum = campaign(0, many_backers(max_backers))
  let raised = 2_000_000 * max_backers
  let first = bytearray.from_int_big_endian(1, 28)
  let merged = when many_backers(max_backers) is {
    [(address, given), ..rest] -> [(address, given + 10_000_000), ..rest]
    [] -> []
  }
  run(
    datum,
    Contribute { backer: wallet(first), amount: 10_000_000 },
    [script_input(0, datum, deposit + raised)],
    [script_output(campaign(0, merged), deposit + raised + 10_000_000)],
    [first],
    while_funding(),
    assets.zero,
  )
}

test contribute_fails_when_it_goes_past_the_goal() fail {
  // 95 of 100 tADA raised. 10 more would pass the goal.
  let datum = campaign(0, [(wallet(backer_a_pkh), 95_000_000)])
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount: 10_000_000 },
    [script_input(0, datum, deposit + 95_000_000)],
    [
      script_output(
        campaign(
          0,
          [
            (wallet(backer_a_pkh), 95_000_000),
            (wallet(backer_b_pkh), 10_000_000),
          ],
        ),
        deposit + 105_000_000,
      ),
    ],
    [backer_b_pkh],
    while_funding(),
    assets.zero,
  )
}

test last_contribution_may_fill_the_goal_below_minimum() {
  // 95 of 100 tADA raised. B gives the last 5.
  let datum = campaign(0, [(wallet(backer_a_pkh), 95_000_000)])
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount: 5_000_000 },
    [script_input(0, datum, deposit + 95_000_000)],
    [
      script_output(
        campaign(
          0,
          [
            (wallet(backer_a_pkh), 95_000_000),
            (wallet(backer_b_pkh), 5_000_000),
          ],
        ),
        deposit + 100_000_000,
      ),
    ],
    [backer_b_pkh],
    while_funding(),
    assets.zero,
  )
}

test contribute_fails_with_zero() fail {
  contribute_case(
    0,
    campaign(0, [(wallet(backer_a_pkh), 20_000_000), (wallet(backer_b_pkh), 0)]),
    deposit + 20_000_000,
    [backer_b_pkh],
    while_funding(),
  )
}

test contribute_fails_once_goal_is_met() fail {
  let datum = campaign(0, fully_backed())
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount: 10_000_000 },
    [script_input(0, datum, deposit + 100_000_000)],
    [
      script_output(
        campaign(
          0,
          [
            (wallet(backer_a_pkh), 60_000_000),
            (wallet(backer_b_pkh), 50_000_000),
          ],
        ),
        deposit + 110_000_000,
      ),
    ],
    [backer_b_pkh],
    while_funding(),
    assets.zero,
  )
}

test contribute_fails_after_funding_deadline() fail {
  contribute_case(
    15_000_000,
    after_b_adds_15(),
    deposit + 35_000_000,
    [backer_b_pkh],
    interval.before(funding_deadline + 1),
  )
}

test contribute_fails_below_minimum() fail {
  contribute_case(
    5_000_000,
    campaign(
      0,
      [(wallet(backer_a_pkh), 20_000_000), (wallet(backer_b_pkh), 5_000_000)],
    ),
    deposit + 25_000_000,
    [backer_b_pkh],
    while_funding(),
  )
}

test contribute_fails_without_backer_signature() fail {
  contribute_case(
    15_000_000,
    after_b_adds_15(),
    deposit + 35_000_000,
    [backer_a_pkh],
    while_funding(),
  )
}

test contribute_fails_when_amount_is_inflated() fail {
  contribute_case(
    15_000_000,
    campaign(
      0,
      [(wallet(backer_a_pkh), 20_000_000), (wallet(backer_b_pkh), 90_000_000)],
    ),
    deposit + 35_000_000,
    [backer_b_pkh],
    while_funding(),
  )
}

test contribute_fails_when_value_is_too_low() fail {
  contribute_case(
    15_000_000,
    after_b_adds_15(),
    deposit + 34_000_000,
    [backer_b_pkh],
    while_funding(),
  )
}

test contribute_fails_when_another_backer_is_removed() fail {
  contribute_case(
    15_000_000,
    campaign(0, [(wallet(backer_b_pkh), 15_000_000)]),
    deposit + 35_000_000,
    [backer_b_pkh],
    while_funding(),
  )
}

test contribute_fails_when_token_leaves_the_escrow() fail {
  let datum = campaign(0, [(wallet(backer_a_pkh), 20_000_000)])
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount: 15_000_000 },
    [script_input(0, datum, deposit + 20_000_000)],
    [
      Output {
        ..script_output(after_b_adds_15(), deposit + 35_000_000),
        value: assets.from_lovelace(deposit + 35_000_000),
      },
      Output {
        ..pay(wallet(backer_b_pkh), 2_000_000),
        value: escrow_value(2_000_000),
      },
    ],
    [backer_b_pkh],
    while_funding(),
    assets.zero,
  )
}

test contribute_fails_on_a_utxo_without_token() fail {
  // A look-alike with a copied datum but no campaign token.
  let datum = campaign(0, [(wallet(backer_a_pkh), 20_000_000)])
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount: 15_000_000 },
    [
      Input {
        output_reference: ref(0),
        output: Output {
          ..script_output(datum, deposit + 20_000_000),
          value: assets.from_lovelace(deposit + 20_000_000),
        },
      },
    ],
    [script_output(after_b_adds_15(), deposit + 35_000_000)],
    [backer_b_pkh],
    while_funding(),
    assets.zero,
  )
}

test contribute_fails_with_two_escrow_inputs() fail {
  let datum = campaign(0, [(wallet(backer_a_pkh), 20_000_000)])
  run(
    datum,
    Contribute { backer: wallet(backer_b_pkh), amount: 15_000_000 },
    [
      script_input(0, datum, deposit + 20_000_000),
      script_input(1, datum, deposit + 20_000_000),
    ],
    [script_output(after_b_adds_15(), deposit + 35_000_000)],
    [backer_b_pkh],
    while_funding(),
    assets.zero,
  )
}

// ReleaseTranche

/// Milestone 1 of a fully backed campaign: 30 tADA to the club.
fn release_case(
  club_gets: Int,
  locked_after: Int,
  next_datum: EscrowDatum,
  signers: List<VerificationKeyHash>,
  midnight_ref: ByteArray,
) -> Bool {
  let datum = campaign(0, fully_backed())
  run(
    datum,
    ReleaseTranche { midnight_ref },
    [script_input(0, datum, deposit + 100_000_000)],
    [pay(wallet(club_pkh), club_gets), script_output(next_datum, locked_after)],
    signers,
    after_funding(),
    assets.zero,
  )
}

test release_first_tranche_succeeds() {
  release_case(
    30_000_000,
    deposit + 70_000_000,
    campaign(1, fully_backed()),
    [relayer_pkh, advisor_pkh],
    "midnight-close-tx",
  )
}

test release_below_goal_pays_percent_of_what_was_raised() {
  // Funding closed at 50 of 100 tADA. Milestone 1 pays 30% of 50.
  let backers = [(wallet(backer_a_pkh), 50_000_000)]
  let datum = campaign(0, backers)
  run(
    datum,
    ReleaseTranche { midnight_ref: "midnight-close-tx" },
    [script_input(0, datum, deposit + 50_000_000)],
    [
      pay(wallet(club_pkh), 15_000_000),
      script_output(campaign(1, backers), deposit + 35_000_000),
    ],
    [relayer_pkh, advisor_pkh],
    after_funding(),
    assets.zero,
  )
}

test release_succeeds_before_funding_deadline_once_goal_is_met() {
  let datum = campaign(0, fully_backed())
  run(
    datum,
    ReleaseTranche { midnight_ref: "midnight-close-tx" },
    [script_input(0, datum, deposit + 100_000_000)],
    [
      pay(wallet(club_pkh), 30_000_000),
      script_output(campaign(1, fully_backed()), deposit + 70_000_000),
    ],
    [relayer_pkh, advisor_pkh],
    while_funding(),
    assets.zero,
  )
}

test release_fails_while_funding_is_open() fail {
  // 50 of 100 tADA raised and the deadline has not passed.
  let backers = [(wallet(backer_a_pkh), 50_000_000)]
  let datum = campaign(0, backers)
  run(
    datum,
    ReleaseTranche { midnight_ref: "midnight-close-tx" },
    [script_input(0, datum, deposit + 50_000_000)],
    [
      pay(wallet(club_pkh), 15_000_000),
      script_output(campaign(1, backers), deposit + 35_000_000),
    ],
    [relayer_pkh, advisor_pkh],
    while_funding(),
    assets.zero,
  )
}

test release_fails_without_backers() fail {
  let datum = campaign(0, [])
  run(
    datum,
    ReleaseTranche { midnight_ref: "midnight-close-tx" },
    [script_input(0, datum, deposit)],
    [pay(wallet(club_pkh), 0), script_output(campaign(1, []), deposit)],
    [relayer_pkh, advisor_pkh],
    after_funding(),
    assets.zero,
  )
}

test release_final_tranche_pays_everything_and_burns() {
  let datum = campaign(2, fully_backed())
  run(
    datum,
    ReleaseTranche { midnight_ref: "midnight-close-tx" },
    [script_input(0, datum, deposit + 30_000_000)],
    [pay(wallet(club_pkh), deposit + 30_000_000)],
    [relayer_pkh, advisor_pkh],
    after_funding(),
    burn(),
  )
}

test release_final_fails_without_burning() fail {
  let datum = campaign(2, fully_backed())
  run(
    datum,
    ReleaseTranche { midnight_ref: "midnight-close-tx" },
    [script_input(0, datum, deposit + 30_000_000)],
    [pay(wallet(club_pkh), deposit + 30_000_000)],
    [relayer_pkh, advisor_pkh],
    after_funding(),
    assets.zero,
  )
}

test release_fails_without_advisor_signature() fail {
  release_case(
    30_000_000,
    deposit + 70_000_000,
    campaign(1, fully_backed()),
    [relayer_pkh],
    "midnight-close-tx",
  )
}

test release_fails_when_club_signs_instead_of_advisor() fail {
  release_case(
    30_000_000,
    deposit + 70_000_000,
    campaign(1, fully_backed()),
    [relayer_pkh, club_pkh],
    "midnight-close-tx",
  )
}

test release_fails_without_relayer_signature() fail {
  release_case(
    30_000_000,
    deposit + 70_000_000,
    campaign(1, fully_backed()),
    [advisor_pkh],
    "midnight-close-tx",
  )
}

test release_fails_without_midnight_ref() fail {
  release_case(
    30_000_000,
    deposit + 70_000_000,
    campaign(1, fully_backed()),
    [relayer_pkh, advisor_pkh],
    "",
  )
}

test release_fails_when_club_is_underpaid() fail {
  release_case(
    29_000_000,
    deposit + 71_000_000,
    campaign(1, fully_backed()),
    [relayer_pkh, advisor_pkh],
    "midnight-close-tx",
  )
}

test release_fails_when_locked_value_is_too_low() fail {
  release_case(
    30_000_000,
    deposit + 60_000_000,
    campaign(1, fully_backed()),
    [relayer_pkh, advisor_pkh],
    "midnight-close-tx",
  )
}

test release_fails_when_tranche_does_not_advance() fail {
  release_case(
    30_000_000,
    deposit + 70_000_000,
    campaign(0, fully_backed()),
    [relayer_pkh, advisor_pkh],
    "midnight-close-tx",
  )
}

test release_fails_when_backers_are_tampered() fail {
  release_case(
    30_000_000,
    deposit + 70_000_000,
    campaign(1, [(wallet(backer_a_pkh), 100_000_000)]),
    [relayer_pkh, advisor_pkh],
    "midnight-close-tx",
  )
}

test release_fails_with_two_escrow_inputs() fail {
  let datum = campaign(0, fully_backed())
  run(
    datum,
    ReleaseTranche { midnight_ref: "midnight-close-tx" },
    [
      script_input(0, datum, deposit + 100_000_000),
      script_input(1, datum, deposit + 100_000_000),
    ],
    [
      pay(wallet(club_pkh), 30_000_000),
      script_output(campaign(1, fully_backed()), deposit + 70_000_000),
    ],
    [relayer_pkh, advisor_pkh],
    after_funding(),
    assets.zero,
  )
}

// Refund

/// Milestone 2, 72 tADA locked. A gave 60 of 100 tADA, B 40.
fn refund_case(
  to_a: Int,
  to_b: Int,
  signers: List<VerificationKeyHash>,
  validity_range: interval.Interval,
  mint: Value,
) -> Bool {
  let datum = campaign(1, fully_backed())
  run(
    datum,
    Refund { midnight_ref: "midnight-close-tx" },
    [script_input(0, datum, deposit + 70_000_000)],
    [pay(wallet(backer_a_pkh), to_a), pay(wallet(backer_b_pkh), to_b)],
    signers,
    validity_range,
    mint,
  )
}

test refund_after_failed_vote_needs_only_the_relayer() {
  refund_case(
    43_200_000,
    28_800_000,
    [relayer_pkh],
    interval.everything,
    burn(),
  )
}

test refund_after_missed_deadline_needs_no_signature() {
  // deadlines[1] is 3_000_000
  refund_case(43_200_000, 28_800_000, [], interval.after(3_000_001), burn())
}

test refund_may_pay_a_backer_more_than_their_part() {
  // The tx builder tops up tiny refunds to the ledger minimum.
  refund_case(
    43_200_000,
    29_800_000,
    [relayer_pkh],
    interval.everything,
    burn(),
  )
}

test refund_without_backers_returns_deposit_to_club() {
  let datum = campaign(0, [])
  run(
    datum,
    Refund { midnight_ref: "" },
    [script_input(0, datum, deposit)],
    [pay(wallet(club_pkh), deposit)],
    [club_pkh],
    interval.everything,
    burn(),
  )
}

test refund_fails_when_goal_is_missed_without_a_reason() fail {
  // Funding closed below the goal. That alone does not refund.
  let datum = campaign(0, [(wallet(backer_a_pkh), 50_000_000)])
  run(
    datum,
    Refund { midnight_ref: "" },
    [script_input(0, datum, deposit + 50_000_000)],
    [pay(wallet(backer_a_pkh), deposit + 50_000_000)],
    [],
    interval.between(funding_deadline + 1, 1_900_000),
    burn(),
  )
}

test refund_fails_without_burning() fail {
  refund_case(
    43_200_000,
    28_800_000,
    [relayer_pkh],
    interval.everything,
    assets.zero,
  )
}

test refund_fails_before_deadline_without_signatures() fail {
  refund_case(
    43_200_000,
    28_800_000,
    [],
    interval.between(2_500_000, 2_900_000),
    burn(),
  )
}

test refund_fails_with_only_club_signature() fail {
  refund_case(43_200_000, 28_800_000, [club_pkh], interval.everything, burn())
}

test refund_fails_with_only_advisor_signature() fail {
  refund_case(
    43_200_000,
    28_800_000,
    [advisor_pkh],
    interval.everything,
    burn(),
  )
}

test refund_fails_when_one_backer_is_underpaid() fail {
  refund_case(
    50_000_000,
    22_000_000,
    [relayer_pkh],
    interval.everything,
    burn(),
  )
}

test refund_fails_with_two_escrow_inputs() fail {
  let datum = campaign(1, fully_backed())
  run(
    datum,
    Refund { midnight_ref: "midnight-close-tx" },
    [
      script_input(0, datum, deposit + 70_000_000),
      script_input(1, datum, deposit + 70_000_000),
    ],
    [
      pay(wallet(backer_a_pkh), 43_200_000),
      pay(wallet(backer_b_pkh), 28_800_000),
    ],
    [relayer_pkh],
    interval.everything,
    burn(),
  )
}

// Encoding fixtures. test/datum.test.ts checks the same hex.

const stake_pkh: VerificationKeyHash =
  #"66666666666666666666666666666666666666666666666666666666"

fn staked_wallet(pkh: VerificationKeyHash) -> Address {
  address.with_delegation_key(wallet(pkh), stake_pkh)
}

test fixture_datum_cbor() {
  let datum: Data = campaign(
    1,
    [
      (wallet(backer_a_pkh), 60_000_000),
      (staked_wallet(backer_b_pkh), 40_000_000),
    ],
  )
  cbor.serialise(datum) == #"d8799f56636f6d70736f632d6861636b6174686f6e2d32303237581c11111111111111111111111111111111111111111111111111111111581c22222222222222222222222222222222222222222222222222222222581c333333333333333333333333333333333333333333333333333333331a05f5e1001a0016e3609f181e1828181eff9f1a001e84801a002dc6c01a003d0900ff1a001e8480019f9fd8799fd8799f581c44444444444444444444444444444444444444444444444444444444ffd87a80ff1a03938700ff9fd8799fd8799f581c55555555555555555555555555555555555555555555555555555555ffd8799fd8799fd8799f581c66666666666666666666666666666666666666666666666666666666ffffffff1a02625a00ffffff"
}

test fixture_redeemer_cbor() {
  let contribute: Data = Contribute {
    backer: staked_wallet(backer_b_pkh),
    amount: 15_000_000,
  }
  let release: Data = ReleaseTranche { midnight_ref: "midnight-close-tx" }
  let refund: Data = Refund { midnight_ref: "" }
  and {
    cbor.serialise(contribute) == #"d8799fd8799fd8799f581c55555555555555555555555555555555555555555555555555555555ffd8799fd8799fd8799f581c66666666666666666666666666666666666666666666666666666666ffffffff1a00e4e1c0ff",
    cbor.serialise(release) == #"d87a9f516d69646e696768742d636c6f73652d7478ff",
    cbor.serialise(refund) == #"d87b9f40ff",
  }
}

test fixture_mint_cbor() {
  let create: Data = CreateCampaign { seed: seed() }
  let burn_token: Data = BurnToken
  and {
    cbor.serialise(create) == #"d8799fd8799f5820999999999999999999999999999999999999999999999999999999999999999901ffff",
    cbor.serialise(burn_token) == #"d87a80",
    token() == #"79a38c6f8c143b632f0d43e00f09bd545d08ff3463f0541531b141df902b67c8",
  }
}
