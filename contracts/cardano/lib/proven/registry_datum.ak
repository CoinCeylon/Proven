use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/primitive/bytearray

/// The advisor registry. One UTxO at the registry script holds it, together
/// with the registry token.
pub type RegistryDatum {
  /// Keys that may change the registry.
  admins: List<VerificationKeyHash>,
  /// How many admins must sign a change.
  threshold: Int,
  /// The team relayer every new campaign must name.
  relayer: VerificationKeyHash,
  /// Staff advisors who may co-sign a new campaign.
  advisors: List<VerificationKeyHash>,
}

/// Name of the registry token. The policy is the registry script.
pub const registry_token: ByteArray = "registry"

pub fn valid_registry(datum: RegistryDatum) -> Bool {
  and {
    datum.threshold >= 1,
    datum.threshold <= list.length(datum.admins),
    bytearray.length(datum.relayer) == 28,
    list.all(datum.admins, fn(key) { bytearray.length(key) == 28 }),
    list.all(datum.advisors, fn(key) { bytearray.length(key) == 28 }),
    no_duplicates(datum.admins),
    no_duplicates(datum.advisors),
  }
}

fn no_duplicates(keys: List<ByteArray>) -> Bool {
  list.length(list.unique(keys)) == list.length(keys)
}
