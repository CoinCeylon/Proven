use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, find_input,
  placeholder,
}

/// Lifecycle state of an escrow campaign.
pub type CampaignStatus {
  Funding
  Active
  Refunding
  Done
}

/// On-chain datum attached to the escrow UTxO.
pub type EscrowDatum {
  campaign_id: ByteArray,
  club_pkh: VerificationKeyHash,
  advisor_pkh: VerificationKeyHash,
  relayer_pkh: VerificationKeyHash,
  goal: Int,
  tranches: List<Int>,
  deadlines: List<Int>,
  current_tranche: Int,
  backers: List<(VerificationKeyHash, Int)>,
  status: CampaignStatus,
}

/// Actions supported by the escrow validator.
pub type EscrowRedeemer {
  Contribute
  ReleaseTranche { midnight_tx_id: ByteArray }
  Refund
  Expire
}

/// Minimal signature-gated escrow validator.
validator escrow {
  spend(
    datum_opt: Option<EscrowDatum>,
    redeemer: EscrowRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(datum) = datum_opt
    expect Some(own_input) = find_input(self.inputs, own_ref)
    let script_address = own_input.output.address

    when redeemer is {
      Contribute -> validate_contribute(datum, own_input, script_address, self)
      ReleaseTranche { midnight_tx_id } ->
        validate_release_tranche(
          datum,
          midnight_tx_id,
          own_input,
          script_address,
          self,
        )
      Refund -> validate_refund(datum, self)
      Expire -> validate_expire(datum, self)
    }
  }

  else(_) {
    fail
  }
}

fn validate_contribute(
  datum: EscrowDatum,
  own_input: Input,
  script_address: Address,
  tx: Transaction,
) -> Bool {
  let is_funding = (datum.status == Funding)?
  let input_lovelace = assets.lovelace_of(own_input.output.value)

  // Require a continuing output at the same script address with strictly more lovelace
  // and a valid inline EscrowDatum.
  let has_continuing_output =
    list.any(
      tx.outputs,
      fn(output: Output) {
        if output.address == script_address {
          let output_lovelace = assets.lovelace_of(output.value)
          when output.datum is {
            InlineDatum(raw_datum) -> {
              expect next_datum: EscrowDatum = raw_datum
              and {
                (output_lovelace > input_lovelace)?,
                (next_datum.campaign_id == datum.campaign_id)?,
                (next_datum.club_pkh == datum.club_pkh)?,
                (next_datum.advisor_pkh == datum.advisor_pkh)?,
                (next_datum.relayer_pkh == datum.relayer_pkh)?,
                (next_datum.goal == datum.goal)?,
                (next_datum.tranches == datum.tranches)?,
                (next_datum.deadlines == datum.deadlines)?,
              }
            }
            _ -> False
          }
        } else {
          False
        }
      },
    )

  and {
    is_funding,
    has_continuing_output?,
  }
}

fn validate_release_tranche(
  datum: EscrowDatum,
  midnight_tx_id: ByteArray,
  own_input: Input,
  script_address: Address,
  tx: Transaction,
) -> Bool {
  let valid_status =
    or {
      datum.status == Active,
      datum.status == Funding,
    }
  let has_midnight_ref = (midnight_tx_id != "")?
  let signed_by_relayer = list.has(tx.extra_signatories, datum.relayer_pkh)?
  let signed_by_authority =
    or {
      list.has(tx.extra_signatories, datum.advisor_pkh),
      list.has(tx.extra_signatories, datum.club_pkh),
    }

  let total_tranches = list.length(datum.tranches)
  let valid_tranche_index =
    and {
      datum.current_tranche >= 0,
      datum.current_tranche < total_tranches,
    }

  let is_final_tranche = datum.current_tranche + 1 >= total_tranches
  let paid_to_club =
    outputs_to_pkh_at_least(tx.outputs, datum.club_pkh, 1)

  if is_final_tranche {
    and {
      valid_status?,
      has_midnight_ref,
      signed_by_relayer,
      signed_by_authority?,
      valid_tranche_index?,
      paid_to_club?,
    }
  } else {
    // Non-final tranche: require a continuing UTxO at the script address
    // advancing `current_tranche` by 1.
    let input_lovelace = assets.lovelace_of(own_input.output.value)
    let has_continuing =
      list.any(
        tx.outputs,
        fn(output: Output) {
          if output.address == script_address {
            when output.datum is {
              InlineDatum(raw_datum) -> {
                expect next_datum: EscrowDatum = raw_datum
                and {
                  (assets.lovelace_of(output.value) > 0)?,
                  (assets.lovelace_of(output.value) <= input_lovelace)?,
                  (next_datum.campaign_id == datum.campaign_id)?,
                  (next_datum.club_pkh == datum.club_pkh)?,
                  (next_datum.advisor_pkh == datum.advisor_pkh)?,
                  (next_datum.relayer_pkh == datum.relayer_pkh)?,
                  (next_datum.current_tranche == datum.current_tranche + 1)?,
                  (next_datum.status == Active)?,
                }
              }
              _ -> False
            }
          } else {
            False
          }
        },
      )

    and {
      valid_status?,
      has_midnight_ref,
      signed_by_relayer,
      signed_by_authority?,
      valid_tranche_index?,
      paid_to_club?,
      has_continuing?,
    }
  }
}

fn validate_refund(datum: EscrowDatum, tx: Transaction) -> Bool {
  let valid_status =
    or {
      datum.status == Refunding,
      datum.status == Funding,
    }

  let signed_by_authorized =
    or {
      list.has(tx.extra_signatories, datum.advisor_pkh),
      list.has(tx.extra_signatories, datum.club_pkh),
      any_backer_signed(datum.backers, tx.extra_signatories),
    }

  and {
    valid_status?,
    signed_by_authorized?,
  }
}

fn validate_expire(datum: EscrowDatum, tx: Transaction) -> Bool {
  // Explicit safety valve: once the final deadline has passed (or if no deadlines
  // were set), an authorized party (advisor, relayer, club, or any backer) can
  // recover funds so they can never get permanently stuck.
  let past_deadline =
    when list.last(datum.deadlines) is {
      Some(final_deadline) ->
        interval.is_entirely_after(tx.validity_range, final_deadline)
      None -> True
    }

  let signed_by_participant =
    or {
      list.has(tx.extra_signatories, datum.advisor_pkh),
      list.has(tx.extra_signatories, datum.relayer_pkh),
      list.has(tx.extra_signatories, datum.club_pkh),
      any_backer_signed(datum.backers, tx.extra_signatories),
    }

  and {
    past_deadline?,
    signed_by_participant?,
  }
}

fn any_backer_signed(
  backers: List<(VerificationKeyHash, Int)>,
  signatories: List<VerificationKeyHash>,
) -> Bool {
  list.any(
    backers,
    fn(backer) {
      let (pkh, _amount) = backer
      list.has(signatories, pkh)
    },
  )
}

fn outputs_to_pkh_at_least(
  outputs: List<Output>,
  pkh: VerificationKeyHash,
  min_lovelace: Int,
) -> Bool {
  let total =
    list.foldl(
      outputs,
      0,
      fn(output, acc) {
        when output.address.payment_credential is {
          VerificationKey(out_pkh) ->
            if out_pkh == pkh {
              acc + assets.lovelace_of(output.value)
            } else {
              acc
            }
          _ -> acc
        }
      },
    )
  total >= min_lovelace
}

// Unit Tests

const test_club_pkh: VerificationKeyHash = #"11111111111111111111111111111111111111111111111111111111"

const test_advisor_pkh: VerificationKeyHash = #"22222222222222222222222222222222222222222222222222222222"

const test_relayer_pkh: VerificationKeyHash = #"33333333333333333333333333333333333333333333333333333333"

const test_backer_pkh: VerificationKeyHash = #"44444444444444444444444444444444444444444444444444444444"

const test_script_hash: ByteArray = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

fn test_script_address() -> Address {
  Address {
    payment_credential: Script(test_script_hash),
    stake_credential: None,
  }
}

fn test_pkh_address(pkh: VerificationKeyHash) -> Address {
  Address {
    payment_credential: VerificationKey(pkh),
    stake_credential: None,
  }
}

fn test_own_ref() -> OutputReference {
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: 0,
  }
}

fn base_datum(status: CampaignStatus) -> EscrowDatum {
  EscrowDatum {
    campaign_id: "camp-001",
    club_pkh: test_club_pkh,
    advisor_pkh: test_advisor_pkh,
    relayer_pkh: test_relayer_pkh,
    goal: 10_000_000,
    tranches: [30, 40, 30],
    deadlines: [1_700_000_000_000, 1_710_000_000_000],
    current_tranche: 0,
    backers: [(test_backer_pkh, 5_000_000)],
    status,
  }
}

test contribute_succeeds() {
  let datum = base_datum(Funding)
  let next_datum =
    EscrowDatum {
      ..datum,
      backers: [(test_backer_pkh, 10_000_000)],
      status: Active,
    }
  let own_ref = test_own_ref()
  let script_addr = test_script_address()
  let own_input =
    Input {
      output_reference: own_ref,
      output: Output {
        address: script_addr,
        value: assets.from_lovelace(5_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let cont_output =
    Output {
      address: script_addr,
      value: assets.from_lovelace(10_000_000),
      datum: InlineDatum(next_datum),
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_input],
      outputs: [cont_output],
    }

  escrow.spend(Some(datum), Contribute, own_ref, tx)
}

test release_final_tranche_succeeds() {
  let datum =
    EscrowDatum {
      ..base_datum(Active),
      tranches: [100],
      current_tranche: 0,
    }
  let own_ref = test_own_ref()
  let own_input =
    Input {
      output_reference: own_ref,
      output: Output {
        address: test_script_address(),
        value: assets.from_lovelace(10_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let club_output =
    Output {
      address: test_pkh_address(test_club_pkh),
      value: assets.from_lovelace(9_500_000),
      datum: NoDatum,
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_input],
      outputs: [club_output],
      extra_signatories: [test_relayer_pkh, test_advisor_pkh],
    }

  escrow.spend(
    Some(datum),
    ReleaseTranche { midnight_tx_id: "midnight-tx-123" },
    own_ref,
    tx,
  )
}

test release_tranche_fails_without_relayer_sig() fail {
  let datum =
    EscrowDatum {
      ..base_datum(Active),
      tranches: [100],
      current_tranche: 0,
    }
  let own_ref = test_own_ref()
  let own_input =
    Input {
      output_reference: own_ref,
      output: Output {
        address: test_script_address(),
        value: assets.from_lovelace(10_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let club_output =
    Output {
      address: test_pkh_address(test_club_pkh),
      value: assets.from_lovelace(9_500_000),
      datum: NoDatum,
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_input],
      outputs: [club_output],
      extra_signatories: [test_advisor_pkh],
    }

  escrow.spend(
    Some(datum),
    ReleaseTranche { midnight_tx_id: "midnight-tx-123" },
    own_ref,
    tx,
  )
}

test refund_succeeds_for_backer() {
  let datum = base_datum(Refunding)
  let own_ref = test_own_ref()
  let own_input =
    Input {
      output_reference: own_ref,
      output: Output {
        address: test_script_address(),
        value: assets.from_lovelace(5_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_input],
      extra_signatories: [test_backer_pkh],
    }

  escrow.spend(Some(datum), Refund, own_ref, tx)
}

test expire_succeeds_after_final_deadline() {
  let datum = base_datum(Active)
  let own_ref = test_own_ref()
  let own_input =
    Input {
      output_reference: own_ref,
      output: Output {
        address: test_script_address(),
        value: assets.from_lovelace(5_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_input],
      extra_signatories: [test_backer_pkh],
      validity_range: interval.after(1_710_000_000_001),
    }

  escrow.spend(Some(datum), Expire, own_ref, tx)
}

test expire_fails_before_final_deadline() fail {
  let datum = base_datum(Active)
  let own_ref = test_own_ref()
  let own_input =
    Input {
      output_reference: own_ref,
      output: Output {
        address: test_script_address(),
        value: assets.from_lovelace(5_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_input],
      extra_signatories: [test_backer_pkh],
      validity_range: interval.entirely_between(
        1_700_000_000_000,
        1_705_000_000_000,
      ),
    }

  escrow.spend(Some(datum), Expire, own_ref, tx)
}
