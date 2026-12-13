use aiken/cbor
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Address, Script}
use cardano/assets.{PolicyId, Value}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, find_input,
  placeholder,
}
use proven/registry_datum.{RegistryDatum, registry_token, valid_registry}

/// Holds the list of staff advisors (and the team relayer) that the escrow
/// accepts for a new campaign. Admins change it by signing an update.
validator registry(seed: OutputReference) {
  /// Mints the registry token once, by spending `seed`.
  mint(_redeemer: Data, policy_id: PolicyId, self: Transaction) {
    expect [Pair(name, quantity)] = dict.to_pairs(
      assets.tokens(self.mint, policy_id),
    )
    expect [output] = list.filter(
      self.outputs,
      fn(output) {
        assets.quantity_of(output.value, policy_id, registry_token) > 0
      },
    )
    expect InlineDatum(raw_datum) = output.datum
    expect datum: RegistryDatum = raw_datum

    and {
      (name == registry_token)?,
      (quantity == 1)?,
      list.any(self.inputs, fn(input) { input.output_reference == seed })?,
      (output.address.payment_credential == Script(policy_id))?,
      (assets.without_lovelace(output.value) == assets.from_asset(
        policy_id,
        registry_token,
        1,
      ))?,
      valid_registry(datum)?,
    }
  }

  /// Update: enough admins sign, and the registry stays at the script with
  /// its token and a valid list.
  spend(
    datum_opt: Option<RegistryDatum>,
    _redeemer: Data,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(datum) = datum_opt
    expect Some(own_input) = find_input(self.inputs, own_ref)
    let own_address = own_input.output.address
    let own_credential = own_address.payment_credential
    expect Script(own_hash) = own_credential
    expect [output] = list.filter(
      self.outputs,
      fn(output) { output.address.payment_credential == own_credential },
    )
    expect InlineDatum(raw_datum) = output.datum
    expect next: RegistryDatum = raw_datum

    and {
      (assets.quantity_of(own_input.output.value, own_hash, registry_token) == 1)?,
      (list.count(
        self.inputs,
        fn(input) { input.output.address.payment_credential == own_credential },
      ) == 1)?,
      (list.count(
        datum.admins,
        fn(admin) { list.has(self.extra_signatories, admin) },
      ) >= datum.threshold)?,
      (output.address == own_address)?,
      (assets.without_lovelace(output.value) == assets.from_asset(
        own_hash,
        registry_token,
        1,
      ))?,
      valid_registry(next)?,
      dict.is_empty(assets.tokens(self.mint, own_hash))?,
    }
  }

  else(_) {
    fail
  }
}

// Tests

const admin_a: VerificationKeyHash =
  #"a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1"

const admin_b: VerificationKeyHash =
  #"b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2"

const admin_c: VerificationKeyHash =
  #"c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3"

const relayer_pkh: VerificationKeyHash =
  #"33333333333333333333333333333333333333333333333333333333"

const advisor_pkh: VerificationKeyHash =
  #"22222222222222222222222222222222222222222222222222222222"

const new_advisor: VerificationKeyHash =
  #"66666666666666666666666666666666666666666666666666666666"

const policy: ByteArray =
  #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"

fn test_seed() -> OutputReference {
  OutputReference {
    transaction_id: #"8888888888888888888888888888888888888888888888888888888888888888",
    output_index: 0,
  }
}

fn ref(index: Int) -> OutputReference {
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: index,
  }
}

/// Two of three admins must sign.
fn two_of_three(advisors: List<VerificationKeyHash>) -> RegistryDatum {
  RegistryDatum {
    admins: [admin_a, admin_b, admin_c],
    threshold: 2,
    relayer: relayer_pkh,
    advisors,
  }
}

fn registry_address() -> Address {
  address.from_script(policy)
}

fn registry_output(datum: RegistryDatum) -> Output {
  Output {
    address: registry_address(),
    value: assets.from_lovelace(2_000_000)
      |> assets.add(policy, registry_token, 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn wallet_input(reference: OutputReference) -> Input {
  Input {
    output_reference: reference,
    output: Output {
      address: address.from_verification_key(admin_a),
      value: assets.from_lovelace(20_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }
}

fn mint_case(inputs: List<Input>, outputs: List<Output>, mint: Value) -> Bool {
  let tx = Transaction { ..placeholder, inputs, outputs, mint }
  registry.mint(test_seed(), Void, policy, tx)
}

fn update_case(
  inputs: List<Input>,
  outputs: List<Output>,
  signers: List<VerificationKeyHash>,
) -> Bool {
  let tx = Transaction {
    ..placeholder,
    inputs,
    outputs,
    extra_signatories: signers,
  }
  registry.spend(
    test_seed(),
    Some(two_of_three([advisor_pkh])),
    Void,
    ref(0),
    tx,
  )
}

fn registry_input() -> Input {
  Input {
    output_reference: ref(0),
    output: registry_output(two_of_three([advisor_pkh])),
  }
}

fn one_token() -> Value {
  assets.from_asset(policy, registry_token, 1)
}

test deploy_succeeds() {
  mint_case(
    [wallet_input(test_seed())],
    [registry_output(two_of_three([advisor_pkh]))],
    one_token(),
  )
}

test deploy_fails_without_spending_the_seed() fail {
  mint_case(
    [wallet_input(ref(5))],
    [registry_output(two_of_three([advisor_pkh]))],
    one_token(),
  )
}

test deploy_fails_with_two_tokens() fail {
  mint_case(
    [wallet_input(test_seed())],
    [
      Output {
        ..registry_output(two_of_three([advisor_pkh])),
        value: assets.from_lovelace(2_000_000)
          |> assets.add(policy, registry_token, 2),
      },
    ],
    assets.from_asset(policy, registry_token, 2),
  )
}

test deploy_fails_when_the_token_goes_to_a_wallet() fail {
  mint_case(
    [wallet_input(test_seed())],
    [
      Output {
        ..registry_output(two_of_three([advisor_pkh])),
        address: address.from_verification_key(admin_a),
      },
    ],
    one_token(),
  )
}

test deploy_fails_when_threshold_is_above_the_admins() fail {
  mint_case(
    [wallet_input(test_seed())],
    [registry_output(RegistryDatum { ..two_of_three([]), threshold: 4 })],
    one_token(),
  )
}

test deploy_fails_with_a_duplicate_advisor() fail {
  mint_case(
    [wallet_input(test_seed())],
    [registry_output(two_of_three([advisor_pkh, advisor_pkh]))],
    one_token(),
  )
}

test burning_the_token_fails() fail {
  mint_case(
    [wallet_input(test_seed())],
    [],
    assets.from_asset(policy, registry_token, -1),
  )
}

test adding_an_advisor_with_two_admins_succeeds() {
  update_case(
    [registry_input()],
    [registry_output(two_of_three([advisor_pkh, new_advisor]))],
    [admin_a, admin_c],
  )
}

test removing_an_advisor_with_two_admins_succeeds() {
  update_case(
    [registry_input()],
    [registry_output(two_of_three([]))],
    [admin_b, admin_c],
  )
}

test update_fails_with_one_admin() fail {
  update_case(
    [registry_input()],
    [registry_output(two_of_three([advisor_pkh, new_advisor]))],
    [admin_a],
  )
}

test update_fails_when_others_sign() fail {
  update_case(
    [registry_input()],
    [registry_output(two_of_three([advisor_pkh, new_advisor]))],
    [admin_a, new_advisor, relayer_pkh],
  )
}

test update_fails_when_the_token_leaves() fail {
  update_case(
    [registry_input()],
    [
      Output {
        ..registry_output(two_of_three([advisor_pkh])),
        value: assets.from_lovelace(2_000_000),
      },
      Output {
        address: address.from_verification_key(admin_a),
        value: assets.from_lovelace(2_000_000)
          |> assets.add(policy, registry_token, 1),
        datum: NoDatum,
        reference_script: None,
      },
    ],
    [admin_a, admin_b],
  )
}

test update_fails_with_an_invalid_list() fail {
  update_case(
    [registry_input()],
    [
      registry_output(
        RegistryDatum { ..two_of_three([advisor_pkh]), threshold: 0 },
      ),
    ],
    [admin_a, admin_b],
  )
}

test update_fails_with_two_registry_inputs() fail {
  update_case(
    [registry_input(), Input { ..registry_input(), output_reference: ref(1) }],
    [registry_output(two_of_three([advisor_pkh]))],
    [admin_a, admin_b],
  )
}

test update_fails_when_admins_change_the_relayer_to_a_bad_key() fail {
  update_case(
    [registry_input()],
    [
      registry_output(
        RegistryDatum { ..two_of_three([advisor_pkh]), relayer: #"01" },
      ),
    ],
    [admin_a, admin_b],
  )
}

/// Same bytes as the fixture in test/registry.test.ts.
test fixture_registry_cbor() {
  let datum: Data = two_of_three([advisor_pkh])
  cbor.serialise(datum) == #"d8799f9f581ca1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1581cb2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2581cc3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3ff02581c333333333333333333333333333333333333333333333333333333339f581c22222222222222222222222222222222222222222222222222222222ffff"
}
